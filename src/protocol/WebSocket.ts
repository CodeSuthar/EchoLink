/**
 * EchoLink - WebSocket Client
 *
 * Manages the persistent WebSocket connection to the audio server (NodeLink / Lavalink).
 * Handles heartbeats, latency metrics, session resumption, and automatic reconnection.
 */

import { WebSocket as WsClient } from "ws";
import { DEFAULT_PROTOCOL_VERSION, DEFAULT_USER_AGENT } from "../constants.ts";
import type { NodeOptions } from "../typings/options.ts";
import { TypedEmitter } from "../utils/TypedEmitter.ts";

export interface WebSocketEvents {
  open: () => void;
  close: (code: number, reason: string) => void;
  error: (error: Error) => void;
  message: (data: Record<string, unknown>) => void;
  ready: (sessionId: string, resumed: boolean) => void;
  debug: (message: string) => void;
}

export class WebSocket extends TypedEmitter<WebSocketEvents> {
  private socket: WsClient | null = null;
  private readonly options: NodeOptions;
  private readonly url: string;
  private reconnectAttempts = 0;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private pingInterval: NodeJS.Timeout | null = null;
  private pingStartTime = 0;
  private _latency = -1;
  private _sessionId: string | null = null;
  private _resumed = false;
  private isDestroyed = false;

  constructor(options: NodeOptions) {
    super();
    this.options = options;
    const protocol = options.secure ? "wss" : "ws";
    this.url = `${protocol}://${options.host}:${options.port}/${DEFAULT_PROTOCOL_VERSION}/websocket`;
  }

  public get latency(): number {
    return this._latency;
  }

  public get connected(): boolean {
    return this.socket !== null && this.socket.readyState === WsClient.OPEN;
  }

  public get sessionId(): string | null {
    return this._sessionId;
  }

  public get resumed(): boolean {
    return this._resumed;
  }

  /** Initiates WebSocket connection to the node */
  public connect(userId?: string): void {
    if (this.connected || this.isDestroyed) return;

    this.emit("debug", `[WebSocket] Connecting to ${this.url}`);

    const headers: Record<string, string> = {
      Authorization: this.options.password ?? "youshallnotpass",
      "User-Agent": DEFAULT_USER_AGENT,
      "Client-Name": DEFAULT_USER_AGENT,
    };

    if (userId) {
      headers["User-Id"] = userId;
    }

    if (this._sessionId) {
      headers["Session-Id"] = this._sessionId;
    }

    try {
      this.socket = new WsClient(this.url, { headers });

      this.socket.on("open", () => this.handleOpen());
      this.socket.on("message", (raw: Buffer | string) => this.handleMessage(raw));
      this.socket.on("close", (code: number, reason: Buffer) =>
        this.handleClose(code, reason.toString("utf8")),
      );
      this.socket.on("error", (err: Error) => this.handleError(err));
      this.socket.on("pong", () => this.handlePong());
    } catch (err) {
      this.handleError(err as Error);
    }
  }

  /** Sends a JSON payload to the audio node */
  public send(payload: unknown): boolean {
    if (!this.connected || !this.socket) {
      return false;
    }
    this.socket.send(JSON.stringify(payload));
    return true;
  }

  /** Disconnects and destroys the connection */
  public disconnect(code = 1000, reason = "EchoLink Destroyed"): void {
    this.isDestroyed = true;
    this.cleanup();
    if (this.socket) {
      this.socket.close(code, reason);
      this.socket = null;
    }
  }

  private handleOpen(): void {
    this.reconnectAttempts = 0;
    this.startHeartbeat();
    this.emit("debug", "[WebSocket] Connection opened successfully");
    this.emit("open");
  }

  private handleMessage(raw: Buffer | string): void {
    try {
      const parsed = JSON.parse(raw.toString("utf8")) as Record<string, unknown>;

      if (parsed.op === "ready") {
        this._sessionId = (parsed.sessionId as string) || null;
        this._resumed = Boolean(parsed.resumed);
        this.emit(
          "debug",
          `[WebSocket] Ready with sessionId: ${this._sessionId}, resumed: ${this._resumed}`,
        );
        if (this._sessionId) {
          this.emit("ready", this._sessionId, this._resumed);
        }
      }

      this.emit("message", parsed);
    } catch (err) {
      this.emit("debug", `[WebSocket] Error parsing incoming message: ${(err as Error).message}`);
    }
  }

  private handleClose(code: number, reason: string): void {
    this.cleanup();
    this.emit("debug", `[WebSocket] Closed (Code: ${code}, Reason: ${reason})`);
    this.emit("close", code, reason);

    if (!this.isDestroyed) {
      this.scheduleReconnect();
    }
  }

  private handleError(error: Error): void {
    this.emit("debug", `[WebSocket] Error: ${error.message}`);
    this.emit("error", error);
  }

  private handlePong(): void {
    if (this.pingStartTime > 0) {
      this._latency = Date.now() - this.pingStartTime;
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.pingInterval = setInterval(() => {
      if (this.connected && this.socket) {
        this.pingStartTime = Date.now();
        this.socket.ping();
      }
    }, 15000);
  }

  private stopHeartbeat(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  private scheduleReconnect(): void {
    const maxRetries = this.options.retryAmount ?? 5;
    const baseDelay = this.options.retryDelay ?? 5000;

    if (this.reconnectAttempts >= maxRetries) {
      this.emit("debug", `[WebSocket] Max reconnection attempts (${maxRetries}) reached.`);
      return;
    }

    this.reconnectAttempts++;
    const delay = Math.min(30000, baseDelay * 2 ** (this.reconnectAttempts - 1));
    this.emit(
      "debug",
      `[WebSocket] Scheduling reconnect attempt #${this.reconnectAttempts} in ${delay}ms`,
    );

    this.reconnectTimeout = setTimeout(() => {
      this.connect();
    }, delay);
  }

  private cleanup(): void {
    this.stopHeartbeat();
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
  }
}
