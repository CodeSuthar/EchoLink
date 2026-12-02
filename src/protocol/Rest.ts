/**
 * EchoLink - REST Client
 *
 * High-performance REST communication with NodeLink and Lavalink nodes.
 * Features built-in timeout handling, error normalization, and header inspection.
 */

import { DEFAULT_PROTOCOL_VERSION, DEFAULT_USER_AGENT } from "../constants.ts";
import type { NodeOptions } from "../typings/options.ts";
import type { NodeInfo, NodeStats, SearchResultPayload } from "../typings/protocol.ts";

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
  private readonly baseUrl: string;
  private readonly password: string;
  private readonly timeoutMs: number;

  constructor(options: NodeOptions) {
    const protocol = options.secure ? "https" : "http";
    this.baseUrl = `${protocol}://${options.host}:${options.port}/${DEFAULT_PROTOCOL_VERSION}`;
    this.password = options.password ?? "youshallnotpass";
    this.timeoutMs = options.requestTimeout ?? 15000;
  }

  /** Performs a typed HTTP request against the node */
  public async request<T = unknown>(
    endpoint: string,
    init: RequestInit = {},
  ): Promise<RestResponse<T>> {
    const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
    const url = `${this.baseUrl}${cleanEndpoint}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    const headers = new Headers(init.headers);
    headers.set("Authorization", this.password);
    headers.set("User-Agent", DEFAULT_USER_AGENT);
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
            path?: string;
          };
          errMessage = errorJson.message || errMessage;
          errType = errorJson.error || errType;
        } catch {
          // Response body was not JSON
        }

        throw new RestError(response.status, errMessage, cleanEndpoint, errType);
      }

      // Check if 204 No Content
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
      if ((error as { name?: string }).name === "AbortError") {
        throw new RestError(
          408,
          `Request timed out after ${this.timeoutMs}ms`,
          cleanEndpoint,
          "TIMEOUT",
        );
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  /** Retrieves node information and HTTP response headers (crucial for auto-detecting NodeLink) */
  public async getInfo(): Promise<RestResponse<NodeInfo>> {
    return this.request<NodeInfo>("/info", { method: "GET" });
  }

  /** Retrieves real-time node operational statistics */
  public async getStats(): Promise<RestResponse<NodeStats>> {
    return this.request<NodeStats>("/stats", { method: "GET" });
  }

  /** Searches or resolves tracks by identifier or query */
  public async loadTracks(identifier: string): Promise<RestResponse<SearchResultPayload>> {
    return this.request<SearchResultPayload>(
      `/loadtracks?identifier=${encodeURIComponent(identifier)}`,
      { method: "GET" },
    );
  }

  /** Decodes an encoded base64 track via node REST */
  public async decodeTrack(encodedTrack: string): Promise<RestResponse<unknown>> {
    return this.request(`/decodetrack?encodedTrack=${encodeURIComponent(encodedTrack)}`, {
      method: "GET",
    });
  }

  /** Updates or creates player state on the server */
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

  /** Destroys a player instance on the node */
  public async destroyPlayer(sessionId: string, guildId: string): Promise<RestResponse<unknown>> {
    return this.request(`/sessions/${sessionId}/players/${guildId}`, {
      method: "DELETE",
    });
  }

  /** Updates session configuration (resuming and timeout) */
  public async updateSession(
    sessionId: string,
    resuming: boolean,
    timeout: number,
  ): Promise<RestResponse<unknown>> {
    return this.request(`/sessions/${sessionId}`, {
      method: "PATCH",
      body: JSON.stringify({ resuming, timeout }),
    });
  }
}
