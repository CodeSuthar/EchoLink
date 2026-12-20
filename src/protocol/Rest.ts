/**
 * EchoLink - REST Client
 *
 * High-performance HTTP transport for NodeLink and Lavalink v4 APIs.
 * Uses Node.js native fetch with request timeouts, error normalization,
 * NodeLink header detection, and safe idempotent GET retries.
 */

import { DEFAULT_PROTOCOL_VERSION, DEFAULT_USER_AGENT } from "../constants.ts";
import type { ITrackInfo } from "../typings/contracts.ts";
import type { NodeOptions } from "../typings/options.ts";
import type {
  ChapterItem,
  MixLayer,
  NodeInfo,
  NodeStats,
  SearchResultPayload,
  SponsorBlockConfig,
  SponsorBlockSegment,
  SponsorBlockState,
} from "../typings/protocol.ts";

export class RestError extends Error {
  public readonly status: number;
  public readonly path: string;
  public readonly errorType: string;

  constructor(status: number, message: string, path: string, errorType: string) {
    super(`EchoLink REST [${status}] on ${path}: ${message}`);
    this.name = "RestError";
    this.status = status;
    this.path = path;
    this.errorType = errorType;
  }
}

export interface RestResponse<T> {
  data: T;
  headers: Headers;
  status: number;
}

export class Rest {
  public readonly baseUrl: string;
  public readonly rootUrl: string;
  private readonly password: string;
  private readonly timeoutMs: number;

  constructor(options: NodeOptions) {
    const protocol = options.secure ? "https" : "http";
    this.rootUrl = `${protocol}://${options.host}:${options.port}`;
    this.baseUrl = `${this.rootUrl}/${DEFAULT_PROTOCOL_VERSION}`;
    this.password = options.password ?? "youshallnotpass";
    this.timeoutMs = options.requestTimeout ?? 15000;
  }

  /** Performs a typed HTTP request against the versioned node API. */
  public async request<T = unknown>(
    endpoint: string,
    init: RequestInit = {},
    retries = 0,
  ): Promise<RestResponse<T>> {
    const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
    const url = `${this.baseUrl}${cleanEndpoint}`;
    return this.executeRequest<T>(url, cleanEndpoint, init, retries);
  }

  /** Performs a typed HTTP request against the root URL (e.g. `/version`). */
  public async rootRequest<T = unknown>(
    endpoint: string,
    init: RequestInit = {},
  ): Promise<RestResponse<T>> {
    const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
    return this.executeRequest<T>(`${this.rootUrl}${cleanEndpoint}`, cleanEndpoint, init, 0);
  }

  private async executeRequest<T>(
    url: string,
    labelPath: string,
    init: RequestInit,
    retries: number,
  ): Promise<RestResponse<T>> {
    let lastError: unknown;

    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

      const headers = new Headers(init.headers);
      headers.set("Authorization", this.password);
      if (!headers.has("User-Agent")) {
        headers.set("User-Agent", DEFAULT_USER_AGENT);
      }
      if (!headers.has("Content-Type") && init.body) {
        headers.set("Content-Type", "application/json");
      }

      try {
        const response = await fetch(url, {
          ...init,
          headers,
          signal: controller.signal,
        });

        if (!response.ok) {
          let errMessage = response.statusText;
          let errType = "UNKNOWN";

          try {
            const errorJson = (await response.json()) as {
              message?: string;
              error?: string;
            };
            errMessage = errorJson.message || errMessage;
            errType = errorJson.error || errType;
          } catch {
            // Response body was not JSON
          }

          throw new RestError(response.status, errMessage, labelPath, errType);
        }

        if (response.status === 204) {
          return {
            data: null as unknown as T,
            headers: response.headers,
            status: response.status,
          };
        }

        const text = await response.text();
        let data: T;
        try {
          data = text.length > 0 ? (JSON.parse(text) as T) : (null as unknown as T);
        } catch {
          data = text as unknown as T;
        }

        return {
          data,
          headers: response.headers,
          status: response.status,
        };
      } catch (error) {
        lastError =
          (error as { name?: string }).name === "AbortError"
            ? new RestError(
                408,
                `Request timed out after ${this.timeoutMs}ms`,
                labelPath,
                "TIMEOUT",
              )
            : error;

        const status = (lastError as { status?: number })?.status;
        const canRetry =
          attempt < retries &&
          (!init.method || init.method.toUpperCase() === "GET") &&
          (!status || status >= 500 || status === 408 || status === 429);

        if (!canRetry) {
          throw lastError;
        }

        await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
      } finally {
        clearTimeout(timeout);
      }
    }

    throw lastError;
  }

  /** Retrieves node info and HTTP headers (for `IamNodelink` auto-detection). */
  public async getInfo(): Promise<RestResponse<NodeInfo>> {
    return this.request<NodeInfo>("/info", { method: "GET" }, 1);
  }

  /** Retrieves raw server version string (`GET /version`). */
  public async getVersion(): Promise<RestResponse<string>> {
    return this.rootRequest<string>("/version", { method: "GET" });
  }

  /** Retrieves real-time node operational statistics. */
  public async getStats(): Promise<RestResponse<NodeStats>> {
    return this.request<NodeStats>("/stats", { method: "GET" });
  }

  /** Searches or resolves tracks by identifier or query. */
  public async loadTracks(identifier: string): Promise<RestResponse<SearchResultPayload>> {
    return this.request<SearchResultPayload>(
      `/loadtracks?identifier=${encodeURIComponent(identifier)}`,
      { method: "GET" },
      1,
    );
  }

  /** Decodes an encoded base64 track via node REST. */
  public async decodeTrack(encodedTrack: string): Promise<RestResponse<unknown>> {
    return this.request(`/decodetrack?encodedTrack=${encodeURIComponent(encodedTrack)}`, {
      method: "GET",
    });
  }

  /** Batch-decodes encoded base64 tracks via node REST. */
  public async decodeTracks(encodedTracks: string[]): Promise<RestResponse<unknown[]>> {
    return this.request<unknown[]>("/decodetracks", {
      method: "POST",
      body: JSON.stringify(encodedTracks),
    });
  }

  /** NodeLink helper: Encodes a single track remotely (`GET /v4/encodetrack`). */
  public async encodeTrackRemote(track: string): Promise<RestResponse<string>> {
    return this.request<string>(`/encodetrack?track=${encodeURIComponent(track)}`, {
      method: "GET",
    });
  }

  /** NodeLink helper: Batch-encodes track payloads (`POST /v4/encodedtracks`). */
  public async encodeTracksRemote(
    tracks: Array<{ encoded?: string; info: Partial<ITrackInfo> }>,
  ): Promise<RestResponse<string[]>> {
    return this.request<string[]>("/encodedtracks", {
      method: "POST",
      body: JSON.stringify(tracks),
    });
  }

  /** Lists all players in a session (`GET /v4/sessions/:sessionId/players`). */
  public async getPlayers(sessionId: string): Promise<RestResponse<unknown[]>> {
    return this.request<unknown[]>(`/sessions/${sessionId}/players`, { method: "GET" });
  }

  /** Fetches a single player's remote state (`GET /v4/sessions/:sessionId/players/:guildId`). */
  public async getPlayer(sessionId: string, guildId: string): Promise<RestResponse<unknown>> {
    return this.request(`/sessions/${sessionId}/players/${guildId}`, { method: "GET" });
  }

  /** Updates or creates player state on the server. */
  public async updatePlayer(
    sessionId: string,
    guildId: string,
    data: unknown,
    noReplace = false,
  ): Promise<RestResponse<unknown>> {
    return this.request(`/sessions/${sessionId}/players/${guildId}?noReplace=${noReplace}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  /** Destroys a player instance on the node. */
  public async destroyPlayer(sessionId: string, guildId: string): Promise<RestResponse<unknown>> {
    return this.request(`/sessions/${sessionId}/players/${guildId}`, {
      method: "DELETE",
    });
  }

  /** Updates session configuration (resuming and timeout in seconds). */
  public async updateSession(
    sessionId: string,
    resuming: boolean,
    timeoutSeconds: number,
  ): Promise<RestResponse<unknown>> {
    return this.request(`/sessions/${sessionId}`, {
      method: "PATCH",
      body: JSON.stringify({ resuming, timeout: timeoutSeconds }),
    });
  }

  // ==========================================
  // NODELINK AUDIO MIXER ENDPOINTS
  // ==========================================

  /** Adds a mix layer (`POST /v4/sessions/:sessionId/players/:guildId/mix`). */
  public async createMix(
    sessionId: string,
    guildId: string,
    payload: { track: { encoded: string; userData?: Record<string, unknown> }; volume?: number },
  ): Promise<RestResponse<MixLayer>> {
    return this.request<MixLayer>(`/sessions/${sessionId}/players/${guildId}/mix`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  /** Lists active mix layers (`GET /v4/sessions/:sessionId/players/:guildId/mix`). */
  public async getMixes(
    sessionId: string,
    guildId: string,
  ): Promise<RestResponse<{ mixes: MixLayer[] }>> {
    return this.request<{ mixes: MixLayer[] }>(`/sessions/${sessionId}/players/${guildId}/mix`, {
      method: "GET",
    });
  }

  /** Updates mix layer volume (`PATCH /v4/sessions/:sessionId/players/:guildId/mix/:mixId`). */
  public async updateMixVolume(
    sessionId: string,
    guildId: string,
    mixId: string,
    volume: number,
  ): Promise<RestResponse<unknown>> {
    return this.request(
      `/sessions/${sessionId}/players/${guildId}/mix/${encodeURIComponent(mixId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ volume }),
      },
    );
  }

  /** Removes a mix layer (`DELETE /v4/sessions/:sessionId/players/:guildId/mix/:mixId`). */
  public async removeMix(
    sessionId: string,
    guildId: string,
    mixId: string,
  ): Promise<RestResponse<unknown>> {
    return this.request(
      `/sessions/${sessionId}/players/${guildId}/mix/${encodeURIComponent(mixId)}`,
      {
        method: "DELETE",
      },
    );
  }

  // ==========================================
  // NODELINK SPONSORBLOCK ENDPOINTS
  // ==========================================

  /** Fetches SponsorBlock state (`GET /v4/sessions/:sessionId/players/:guildId/sponsorblock`). */
  public async getSponsorBlock(
    sessionId: string,
    guildId: string,
  ): Promise<RestResponse<SponsorBlockState>> {
    return this.request<SponsorBlockState>(
      `/sessions/${sessionId}/players/${guildId}/sponsorblock`,
      { method: "GET" },
    );
  }

  /** Updates SponsorBlock config (`PATCH /v4/sessions/:sessionId/players/:guildId/sponsorblock`). */
  public async updateSponsorBlock(
    sessionId: string,
    guildId: string,
    config: SponsorBlockConfig,
  ): Promise<RestResponse<SponsorBlockState>> {
    return this.request<SponsorBlockState>(
      `/sessions/${sessionId}/players/${guildId}/sponsorblock`,
      {
        method: "PATCH",
        body: JSON.stringify(config),
      },
    );
  }

  /** Overrides SponsorBlock segments (`POST /v4/sessions/:sessionId/players/:guildId/sponsorblock`). */
  public async setSponsorBlockSegments(
    sessionId: string,
    guildId: string,
    segments: SponsorBlockSegment[],
  ): Promise<RestResponse<SponsorBlockState>> {
    return this.request<SponsorBlockState>(
      `/sessions/${sessionId}/players/${guildId}/sponsorblock`,
      {
        method: "POST",
        body: JSON.stringify({ segments }),
      },
    );
  }

  /** Clears SponsorBlock segments (`DELETE /v4/sessions/:sessionId/players/:guildId/sponsorblock`). */
  public async clearSponsorBlock(
    sessionId: string,
    guildId: string,
  ): Promise<RestResponse<unknown>> {
    return this.request(`/sessions/${sessionId}/players/${guildId}/sponsorblock`, {
      method: "DELETE",
    });
  }

  // ==========================================
  // NODELINK LYRICS, CHAPTERS, MEANING & STREAMS
  // ==========================================

  /** Loads track lyrics via NodeLink (`GET /v4/loadlyrics`). */
  public async loadLyrics(
    encodedTrack: string,
    lang?: string,
    source?: string,
  ): Promise<RestResponse<unknown>> {
    const params = new URLSearchParams({ encodedTrack });
    if (lang) params.set("lang", lang);
    if (source) params.set("source", source);
    return this.request(`/loadlyrics?${params.toString()}`, { method: "GET" });
  }

  /** Subscribes to live lyrics updates (`POST /v4/sessions/:id/players/:guildId/lyrics/subscribe`). */
  public async subscribeLyrics(
    sessionId: string,
    guildId: string,
    skipTrackSource = false,
  ): Promise<RestResponse<unknown>> {
    const query = skipTrackSource ? "?skipTrackSource=true" : "";
    return this.request(`/sessions/${sessionId}/players/${guildId}/lyrics/subscribe${query}`, {
      method: "POST",
    });
  }

  /** Unsubscribes from live lyrics updates (`DELETE .../lyrics/subscribe`). */
  public async unsubscribeLyrics(
    sessionId: string,
    guildId: string,
  ): Promise<RestResponse<unknown>> {
    return this.request(`/sessions/${sessionId}/players/${guildId}/lyrics/subscribe`, {
      method: "DELETE",
    });
  }

  /** Loads video chapters via NodeLink (`GET /v4/loadchapters`). */
  public async loadChapters(encodedTrack: string): Promise<RestResponse<ChapterItem[]>> {
    return this.request<ChapterItem[]>(
      `/loadchapters?encodedTrack=${encodeURIComponent(encodedTrack)}`,
      { method: "GET" },
    );
  }

  /** Loads track meaning/annotations via NodeLink (`GET /v4/meaning`). */
  public async loadMeaning(encodedTrack: string, lang?: string): Promise<RestResponse<unknown>> {
    const params = new URLSearchParams({ encodedTrack });
    if (lang) params.set("lang", lang);
    return this.request(`/meaning?${params.toString()}`, { method: "GET" });
  }

  /** Fetches NodeLink connection benchmark status (`GET /v4/connection`). */
  public async getConnectionStatus(): Promise<RestResponse<unknown>> {
    return this.request("/connection", { method: "GET" });
  }

  /** Fetches Prometheus/text node metrics (`GET /v4/metrics`). */
  public async getMetrics(): Promise<RestResponse<string>> {
    return this.request<string>("/metrics", { method: "GET" });
  }

  /** Resolves direct media stream metadata (`GET /v4/trackstream`). */
  public async trackStream(encodedTrack: string, itag?: number): Promise<RestResponse<unknown>> {
    const params = new URLSearchParams({ encodedTrack });
    if (typeof itag === "number") params.set("itag", String(itag));
    return this.request(`/trackstream?${params.toString()}`, { method: "GET" });
  }

  /** Fetches a raw NodeLink direct audio stream (`POST /v4/loadstream`). */
  public async loadStream(payload: {
    encodedTrack: string;
    volume?: number;
    position?: number;
    filters?: Record<string, unknown>;
  }): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await fetch(`${this.baseUrl}/loadstream`, {
        method: "POST",
        headers: {
          Authorization: this.password,
          "User-Agent": DEFAULT_USER_AGENT,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new RestError(response.status, response.statusText, "/loadstream", "STREAM_ERROR");
      }
      return response;
    } finally {
      clearTimeout(timeout);
    }
  }

  /** RoutePlanner status (`GET /v4/routeplanner/status`). */
  public async getRoutePlannerStatus(): Promise<RestResponse<unknown>> {
    return this.request("/routeplanner/status", { method: "GET" });
  }

  /** Frees a failed IP address (`POST /v4/routeplanner/free/address`). */
  public async freeFailedAddress(address: string): Promise<RestResponse<unknown>> {
    return this.request("/routeplanner/free/address", {
      method: "POST",
      body: JSON.stringify({ address }),
    });
  }

  /** Frees all failed IP addresses (`POST /v4/routeplanner/free/all`). */
  public async freeAllFailedAddresses(): Promise<RestResponse<unknown>> {
    return this.request("/routeplanner/free/all", { method: "POST" });
  }
}
