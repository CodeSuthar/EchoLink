/**
 * EchoLink - Audio Node
 *
 * Represents a NodeLink or Lavalink v4 server connection.
 * Manages REST and WebSocket transports, capability probing, session resuming,
 * and native NodeLink metadata/stream lookups without any Discord client dependency.
 */

import { CapabilityRegistry } from "../protocol/Capabilities.ts";
import { Rest } from "../protocol/Rest.ts";
import { WebSocket } from "../protocol/WebSocket.ts";
import type { IManager, INode, ITrack } from "../typings/contracts.ts";
import type { NodeOptions } from "../typings/options.ts";
import type { ChapterItem, NodeInfo, NodeStats } from "../typings/protocol.ts";

export class Node<TManager extends IManager = IManager> implements INode {
  public readonly manager: TManager;
  public readonly options: NodeOptions;
  public readonly identifier: string;
  public readonly host: string;
  public readonly port: number;
  public readonly secure: boolean;

  public readonly rest: Rest;
  public readonly socket: WebSocket;
  public readonly capabilities = new CapabilityRegistry();

  public sessionId: string | null = null;
  public stats: NodeStats | null = null;
  public info: NodeInfo | null = null;
  public connected = false;
  public resumed = false;

  constructor(manager: IManager, options: NodeOptions) {
    this.manager = manager as TManager;
    this.options = options;
    this.identifier = options.identifier || `${options.host}:${options.port}`;
    this.host = options.host;
    this.port = options.port;
    this.secure = Boolean(options.secure);

    this.rest = new Rest(options);
    this.socket = new WebSocket(options);

    this.setupSocketListeners();
  }

  public get isNodeLink(): boolean {
    return this.capabilities.isNodeLink;
  }

  public get latency(): number {
    return this.socket.latency;
  }

  public get priority(): number {
    return this.options.priority ?? 0;
  }

  public get regions(): string[] {
    return this.options.regions ?? [];
  }

  /** Calculates weighted penalty score for least-load balancing. */
  public getPenalties(): number {
    if (!this.stats) return 0;
    const players = this.stats.playingPlayers ?? this.stats.players ?? 0;
    const systemLoad = this.stats.cpu?.systemLoad ?? 0;
    const cpu = systemLoad * 100 + (systemLoad > 0.7 ? 1.05 ** (systemLoad * 100) - 1 : 0);
    const deficit = this.stats.frameStats?.deficit ?? 0;
    const nulled = this.stats.frameStats?.nulled ?? 0;
    return players + cpu + deficit * 0.1 + nulled * 0.05;
  }

  /** Connects the node WebSocket using the configured `manager.clientId` (or explicit `clientId`). */
  public async connect(explicitClientId?: string): Promise<void> {
    const userId = explicitClientId ?? this.manager.clientId;
    if (!userId) {
      throw new Error(
        `EchoLink Node [${this.identifier}]: Cannot connect without a Discord bot clientId. Pass \`clientId\` in EchoLink options or call \`manager.init(clientId)\`.`,
      );
    }
    this.socket.connect(userId);
  }

  /** Disconnects and tears down the node WebSocket connection. */
  public disconnect(code?: number, reason?: string): void {
    this.connected = false;
    this.sessionId = null;
    this.socket.disconnect(code, reason);
  }

  /** NodeLink native lyrics lookup (`GET /v4/loadlyrics`). */
  public async loadLyrics(
    track: ITrack | string,
    lang?: string,
    source?: string,
  ): Promise<unknown> {
    const encoded = typeof track === "string" ? track : track.encoded;
    const res = await this.rest.loadLyrics(encoded, lang, source);
    return res.data;
  }

  /** NodeLink native chapter lookup (`GET /v4/loadchapters`). */
  public async loadChapters(track: ITrack | string): Promise<ChapterItem[]> {
    const encoded = typeof track === "string" ? track : track.encoded;
    const res = await this.rest.loadChapters(encoded);
    return Array.isArray(res.data) ? res.data : [];
  }

  /** NodeLink native track meaning lookup (`GET /v4/meaning`). */
  public async loadMeaning(track: ITrack | string, lang?: string): Promise<unknown> {
    const encoded = typeof track === "string" ? track : track.encoded;
    const res = await this.rest.loadMeaning(encoded, lang);
    return res.data;
  }

  /** NodeLink connection metrics (`GET /v4/connection`). */
  public async getConnectionStatus(): Promise<unknown> {
    const res = await this.rest.getConnectionStatus();
    return res.data;
  }

  /** NodeLink Prometheus metrics (`GET /v4/metrics`). */
  public async getMetrics(): Promise<string> {
    const res = await this.rest.getMetrics();
    return res.data;
  }

  /** NodeLink direct stream metadata (`GET /v4/trackstream`). */
  public async getDirectStream(track: ITrack | string, itag?: number): Promise<unknown> {
    const encoded = typeof track === "string" ? track : track.encoded;
    const res = await this.rest.trackStream(encoded, itag);
    return res.data;
  }

  /** NodeLink direct audio stream (`POST /v4/loadstream`). */
  public async loadDirectStream(
    track: ITrack | string,
    options?: { volume?: number; position?: number; filters?: Record<string, unknown> },
  ): Promise<Response> {
    const encodedTrack = typeof track === "string" ? track : track.encoded;
    return this.rest.loadStream({
      encodedTrack,
      volume: options?.volume,
      position: options?.position,
      filters: options?.filters,
    });
  }

  private setupSocketListeners(): void {
    const emit = (event: string, ...args: unknown[]) => {
      (this.manager as unknown as { emit?: Function }).emit?.(event, ...args);
    };

    this.socket.on("ready", async (sessionId: string, resumed: boolean) => {
      this.sessionId = sessionId;
      this.resumed = resumed;
      this.connected = true;

      try {
        const infoRes = await this.rest.getInfo();
        if (infoRes) {
          this.info = infoRes.data;
          this.capabilities.registerFromInfo(infoRes.data, infoRes.headers);
          if (this.isNodeLink) {
            emit("debug", `[EchoLink] NodeLink detected for node ${this.identifier}`);
          }
        }
      } catch (err) {
        emit(
          "debug",
          `[EchoLink] Failed to fetch node info for ${this.identifier}: ${(err as Error).message}`,
        );
      }

      const mgrOpts = (
        this.manager as unknown as { options?: { autoResume?: boolean; resumeTimeout?: number } }
      ).options;
      if (mgrOpts?.autoResume) {
        const timeoutSeconds = Math.max(1, Math.round((mgrOpts.resumeTimeout ?? 60000) / 1000));
        await this.rest.updateSession(sessionId, true, timeoutSeconds).catch((err) => {
          emit(
            "debug",
            `[EchoLink] Failed to enable session resuming on ${this.identifier}: ${(err as Error).message}`,
          );
        });
      }

      emit("nodeConnect", this);
      emit("nodeReady", this, { resumed, sessionId });
      if (resumed) {
        emit("nodeResume", this);
      }
    });

    this.socket.on("reconnecting", (attempt: number) => {
      emit("nodeReconnect", this, attempt);
    });

    this.socket.on("message", (payload: Record<string, unknown>) => {
      if (payload.op === "stats") {
        this.stats = payload as unknown as NodeStats;
        emit("nodeStats", this, this.stats);
      }
      emit("nodeRaw", this, payload);
    });

    this.socket.on("close", (code: number, reason: string) => {
      this.connected = false;
      this.sessionId = null;
      emit("nodeDisconnect", this, code, reason);
    });

    this.socket.on("error", (error: Error) => {
      emit("nodeError", this, error);
      emit("error", this, error);
    });

    this.socket.on("debug", (msg: string) => {
      emit("debug", `[${this.identifier}] ${msg}`);
    });
  }
}
