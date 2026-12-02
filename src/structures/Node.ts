/**
 * EchoLink - Node
 *
 * Represents an audio node instance (NodeLink or Lavalink).
 * Manages REST and WebSocket connections, auto-detection, and statistics.
 */

import { CapabilityRegistry } from "../protocol/Capabilities.ts";
import { Rest } from "../protocol/Rest.ts";
import { WebSocket } from "../protocol/WebSocket.ts";
import type { IManager, INode, ITrack } from "../typings/contracts.ts";
import type { NodeOptions } from "../typings/options.ts";
import type { NodeInfo, NodeStats } from "../typings/protocol.ts";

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

  /** Calculates weighted penalty score for least-load balancing */
  public getPenalties(): number {
    if (!this.stats) return 0;
    const players = this.stats.playingPlayers ?? this.stats.players ?? 0;
    const systemLoad = this.stats.cpu?.systemLoad ?? 0;
    const cpu = systemLoad * 100 + (systemLoad > 0.7 ? 1.05 ** (systemLoad * 100) - 1 : 0);
    const deficit = this.stats.frameStats?.deficit ?? 0;
    const nulled = this.stats.frameStats?.nulled ?? 0;
    return players + cpu + deficit * 0.1 + nulled * 0.05;
  }

  /** Connects the node via WebSocket */
  public async connect(): Promise<void> {
    const mgr = this.manager as unknown as {
      clientUserId?: string | null;
      client?: any;
    };
    const rawId =
      mgr.clientUserId ??
      mgr.client?.user?.id ??
      mgr.client?.botId ??
      mgr.client?.me?.id ??
      (mgr.client?.id !== undefined && mgr.client?.id !== null ? String(mgr.client.id) : null);
    this.socket.connect(rawId ? String(rawId) : undefined);
  }

  /** Disconnects the node */
  public disconnect(code?: number, reason?: string): void {
    this.connected = false;
    this.sessionId = null;
    this.socket.disconnect(code, reason);
  }

  /** Native NodeLink lyrics lookup */
  public async loadLyrics(
    track: ITrack | string,
    lang?: string,
    source?: string,
  ): Promise<unknown> {
    const encoded = typeof track === "string" ? track : track.encoded;
    let path = `/loadlyrics?encodedTrack=${encodeURIComponent(encoded)}`;
    if (lang) path += `&lang=${encodeURIComponent(lang)}`;
    if (source) path += `&source=${encodeURIComponent(source)}`;

    const res = await this.rest.request(path, { method: "GET" });
    return res.data;
  }

  /** Native NodeLink chapters lookup */
  public async loadChapters(track: ITrack | string): Promise<unknown> {
    const encoded = typeof track === "string" ? track : track.encoded;
    const res = await this.rest.request(
      `/loadchapters?encodedTrack=${encodeURIComponent(encoded)}`,
      {
        method: "GET",
      },
    );
    return res.data;
  }

  private setupSocketListeners(): void {
    this.socket.on("ready", async (sessionId: string) => {
      this.sessionId = sessionId;
      this.connected = true;

      // Automatically probe node info & headers to discover NodeLink vs Lavalink
      try {
        const infoRes = await this.rest.getInfo();
        if (infoRes) {
          this.info = infoRes.data;
          this.capabilities.registerFromInfo(infoRes.data, infoRes.headers);

          if (this.isNodeLink) {
            (this.manager as unknown as { emit: Function }).emit(
              "debug",
              `[EchoLink] NodeLink detected for node ${this.identifier}`,
            );
          }
        }
      } catch (err) {
        (this.manager as unknown as { emit: Function }).emit(
          "debug",
          `[EchoLink] Failed to fetch node info for ${this.identifier}: ${(err as Error).message}`,
        );
      }

      (this.manager as unknown as { emit: Function }).emit("nodeConnect", this);
      (this.manager as unknown as { emit: Function }).emit("nodeConnected", this);
      (this.manager as unknown as { emit: Function }).emit("nodeReady", this);
    });

    this.socket.on("message", (payload: Record<string, unknown>) => {
      if (payload.op === "stats") {
        this.stats = payload as unknown as NodeStats;
      }
      (this.manager as unknown as { emit: Function }).emit("nodeRaw", this, payload);
      if (payload.op === "ready") {
        (this.manager as unknown as { emit: Function }).emit("nodeReady", this, payload);
      }
    });

    this.socket.on("close", (code: number, reason: string) => {
      this.connected = false;
      this.sessionId = null;
      (this.manager as unknown as { emit: Function }).emit("nodeDisconnect", this, code, reason);
      (this.manager as unknown as { emit: Function }).emit("nodeDisconnected", this, code, reason);
    });

    this.socket.on("error", (error: Error) => {
      (this.manager as unknown as { emit: Function }).emit("nodeError", this, error);
      (this.manager as unknown as { emit: Function }).emit("error", this, error);
    });

    this.socket.on("debug", (msg: string) => {
      (this.manager as unknown as { emit: Function }).emit("debug", `[${this.identifier}] ${msg}`);
    });
  }
}
