/**
 * EchoLink - Voice Receiver (NodeLink Native)
 *
 * Connects to NodeLink's `/v4/websocket/voice/:guildId` relay WebSocket to receive
 * real-time incoming Discord voice frames (`opus`, `ogg`, or `pcm_s16le`) and demultiplexes
 * them into typed frame events and per-user Node.js Readable audio streams.
 */

import { PassThrough, type Readable } from "node:stream";
import { WebSocket as WsClient } from "ws";
import { DEFAULT_PROTOCOL_VERSION, DEFAULT_USER_AGENT } from "../constants.ts";
import type { INode } from "../typings/contracts.ts";
import { TypedEmitter } from "../utils/TypedEmitter.ts";

export type VoiceFrameFormat = "opus" | "ogg" | "pcm_s16le" | "unknown";

export type VoiceFrameOp = 1 | 2 | 3;

export interface VoiceFrame {
  op: VoiceFrameOp;
  formatCode: number;
  format: VoiceFrameFormat;
  guildId: string;
  userId: string;
  ssrc: number;
  timestamp: number;
  payload: Buffer;
}

export interface VoiceReceiverOptions {
  autoReconnect?: boolean;
  reconnectDelay?: number;
  maxReconnectAttempts?: number;
}

export interface VoiceReceiverEvents {
  open: () => void;
  close: (code: number, reason: string) => void;
  error: (error: Error) => void;
  start: (frame: VoiceFrame) => void;
  stop: (frame: VoiceFrame) => void;
  data: (frame: VoiceFrame) => void;
  userStream: (userId: string, stream: Readable) => void;
}

const FORMAT_CODE_MAP: Record<number, VoiceFrameFormat> = {
  0: "opus",
  1: "ogg",
  2: "pcm_s16le",
};

/**
 * Parses a binary frame sent by NodeLink's VoiceRelay (`voiceFrames.ts`).
 * Throws a descriptive RangeError when the buffer is malformed or truncated.
 */
export function parseVoiceFrame(buffer: Buffer): VoiceFrame {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    throw new RangeError(
      `EchoLink VoiceReceiver: Voice frame too short (${buffer?.length ?? 0} bytes).`,
    );
  }

  let offset = 0;
  const rawOp = buffer.readUInt8(offset++);
  if (rawOp !== 1 && rawOp !== 2 && rawOp !== 3) {
    throw new RangeError(`EchoLink VoiceReceiver: Unknown voice frame op code ${rawOp}.`);
  }

  const formatCode = buffer.readUInt8(offset++);
  const guildLen = buffer.readUInt8(offset++);
  if (offset + guildLen + 1 > buffer.length) {
    throw new RangeError("EchoLink VoiceReceiver: Truncated guildId in voice frame header.");
  }
  const guildId = buffer.toString("utf8", offset, offset + guildLen);
  offset += guildLen;

  const userLen = buffer.readUInt8(offset++);
  if (offset + userLen + 8 > buffer.length) {
    throw new RangeError(
      "EchoLink VoiceReceiver: Truncated userId or timing header in voice frame.",
    );
  }
  const userId = buffer.toString("utf8", offset, offset + userLen);
  offset += userLen;

  const ssrc = buffer.readUInt32BE(offset);
  offset += 4;
  const timestamp = buffer.readUInt32BE(offset);
  offset += 4;

  const payload = buffer.subarray(offset);

  return {
    op: rawOp,
    formatCode,
    format: FORMAT_CODE_MAP[formatCode] ?? "unknown",
    guildId,
    userId,
    ssrc,
    timestamp,
    payload,
  };
}

export class VoiceReceiver extends TypedEmitter<VoiceReceiverEvents> {
  public readonly node: INode;
  public readonly guildId: string;

  private socket: WsClient | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;
  private closedByUser = false;

  private readonly autoReconnect: boolean;
  private readonly reconnectDelay: number;
  private readonly maxReconnectAttempts: number;
  private readonly userStreams = new Map<string, PassThrough>();

  constructor(node: INode, guildId: string, options: VoiceReceiverOptions = {}) {
    super();

    if (!node.isNodeLink) {
      throw new Error(
        `EchoLink VoiceReceiver [${guildId}]: Voice receive is a NodeLink-native feature unsupported by vanilla Lavalink.`,
      );
    }

    this.node = node;
    this.guildId = guildId;
    this.autoReconnect = options.autoReconnect ?? true;
    this.reconnectDelay = options.reconnectDelay ?? 5000;
    this.maxReconnectAttempts = options.maxReconnectAttempts ?? 5;
  }

  public get connected(): boolean {
    return this.socket !== null && this.socket.readyState === WsClient.OPEN;
  }

  /**
   * Opens the binary WebSocket connection to NodeLink's voice relay endpoint.
   */
  public connect(): this {
    if (this.connected) return this;

    const userId = this.node.manager?.clientId;
    if (!userId) {
      throw new Error(
        "EchoLink VoiceReceiver: Cannot connect without a valid manager.clientId (required by NodeLink User-Id header).",
      );
    }

    this.closedByUser = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const protocol = this.node.secure ? "wss" : "ws";
    const url = `${protocol}://${this.node.host}:${this.node.port}/${DEFAULT_PROTOCOL_VERSION}/websocket/voice/${this.guildId}`;

    const socket = new WsClient(url, {
      headers: {
        Authorization: this.node.options?.password ?? "youshallnotpass",
        "User-Id": userId,
        "Client-Name": DEFAULT_USER_AGENT,
        "User-Agent": DEFAULT_USER_AGENT,
      },
    });

    this.socket = socket;
    this.bindSocket(socket);
    return this;
  }

  /**
   * Returns a per-user Readable stream yielding raw audio payloads (`opus`, `ogg`, or `pcm_s16le`).
   * The stream ends automatically when the receiver closes or the speaker stops (if `endOnStop` is true).
   */
  public getUserStream(userId: string): Readable {
    let stream = this.userStreams.get(userId);
    if (!stream || stream.destroyed) {
      stream = new PassThrough();
      this.userStreams.set(userId, stream);
    }
    return stream;
  }

  /**
   * Closes the voice receive WebSocket and ends all active per-user streams.
   */
  public close(code = 1000, reason = "VoiceReceiver closed"): void {
    this.closedByUser = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      this.socket.close(code, reason);
      this.socket = null;
    }
    this.closeAllUserStreams();
  }

  /** Handles an incoming binary frame buffer (also directly testable without live sockets). */
  public ingestFrame(raw: Buffer): VoiceFrame | null {
    try {
      const frame = parseVoiceFrame(raw);

      if (frame.op === 1) {
        const isNew = !this.userStreams.has(frame.userId);
        const stream = this.getUserStream(frame.userId);
        if (isNew) {
          this.emit("userStream", frame.userId, stream);
        }
        this.emit("start", frame);
      } else if (frame.op === 2) {
        this.emit("stop", frame);
      } else {
        const existing = this.userStreams.get(frame.userId);
        if (existing && !existing.destroyed) {
          existing.write(frame.payload);
        }
        this.emit("data", frame);
      }

      return frame;
    } catch (error) {
      this.emit("error", error instanceof Error ? error : new Error(String(error)));
      return null;
    }
  }

  private bindSocket(socket: WsClient): void {
    socket.on("open", () => {
      this.reconnectAttempts = 0;
      this.emit("open");
    });

    socket.on("message", (data: Buffer | ArrayBuffer | Buffer[] | string) => {
      if (Buffer.isBuffer(data)) {
        this.ingestFrame(data);
      } else if (Array.isArray(data)) {
        this.ingestFrame(Buffer.concat(data));
      } else if (data instanceof ArrayBuffer) {
        this.ingestFrame(Buffer.from(data));
      }
    });

    socket.on("error", (err: Error) => {
      this.emit("error", err);
    });

    socket.on("close", (code: number, reason: Buffer) => {
      if (this.socket === socket) {
        this.socket = null;
      }
      this.emit("close", code, reason.toString("utf8"));
      if (!this.closedByUser && this.autoReconnect) {
        this.scheduleReconnect();
      } else {
        this.closeAllUserStreams();
      }
    });
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.emit("error", new Error("EchoLink VoiceReceiver: Max reconnect attempts reached."));
      this.closeAllUserStreams();
      return;
    }

    this.reconnectAttempts++;
    const delay = Math.min(30000, this.reconnectDelay * 2 ** (this.reconnectAttempts - 1));
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.closedByUser) {
        try {
          this.connect();
        } catch (err) {
          this.emit("error", err instanceof Error ? err : new Error(String(err)));
        }
      }
    }, delay);
    if (typeof this.reconnectTimer.unref === "function") {
      this.reconnectTimer.unref();
    }
  }

  private closeAllUserStreams(): void {
    for (const stream of this.userStreams.values()) {
      if (!stream.destroyed) {
        stream.end();
      }
    }
    this.userStreams.clear();
  }
}
