/**
 * EchoLink - Voice Session Coordinator
 *
 * Tracks Discord voice credentials (`VOICE_STATE_UPDATE` and `VOICE_SERVER_UPDATE`),
 * synchronizes voice state with NodeLink/Lavalink servers (including NodeLink `channelId`),
 * detects channel moves cleanly, and hosts optional Voice Receive streams.
 */

import { VoiceReceiver, type VoiceReceiverOptions } from "../modules/VoiceReceiver.ts";
import type { IPlayer, IVoiceState } from "../typings/contracts.ts";

export type VoiceConnectionStatus = "DISCONNECTED" | "CONNECTING" | "CONNECTED" | "DESTROYED";

export class Voice implements IVoiceState {
  public status: VoiceConnectionStatus = "DISCONNECTED";
  public sessionId: string | null = null;
  public token: string | null = null;
  public endpoint: string | null = null;
  public channelId: string | null = null;
  public lastMoveAt = 0;

  private readonly player: IPlayer;
  private pendingUpdateTimeout: NodeJS.Timeout | null = null;
  private activeReceiver: VoiceReceiver | null = null;
  private lastDispatchedSignature: string | null = null;

  constructor(player: IPlayer) {
    this.player = player;
  }

  /** Whether the bot moved voice channels within the recent grace window. */
  public wasRecentlyMoved(windowMs = 8000): boolean {
    return this.lastMoveAt > 0 && Date.now() - this.lastMoveAt <= windowMs;
  }

  /** Active NodeLink VoiceReceiver attached to this voice session, if created. */
  public get receiver(): VoiceReceiver | null {
    return this.activeReceiver;
  }

  /**
   * Creates (or replaces) a NodeLink VoiceReceiver bound to this player's guild and node.
   */
  public createReceiver(options?: VoiceReceiverOptions): VoiceReceiver {
    if (this.activeReceiver) {
      return this.activeReceiver;
    }
    const receiver = new VoiceReceiver(this.player.node, this.player.guildId, options);
    this.activeReceiver = receiver;
    return receiver;
  }

  /** Handles incoming `VOICE_STATE_UPDATE` credentials for the bot user. */
  public handleVoiceStateUpdate(data: {
    session_id?: string;
    channel_id?: string | null;
    user_id?: string;
  }): void {
    if (this.status === "DESTROYED") return;

    if (data.session_id) {
      this.sessionId = data.session_id;
    }

    if (data.channel_id !== undefined) {
      if (this.channelId && data.channel_id && this.channelId !== data.channel_id) {
        this.lastMoveAt = Date.now();
        this.lastDispatchedSignature = null;
      }
      this.channelId = data.channel_id;
      this.player.voiceChannelId = data.channel_id;

      if (data.channel_id === null) {
        this.status = "DISCONNECTED";
        this.lastDispatchedSignature = null;
        return;
      }
    }

    this.scheduleDispatch();
  }

  /** Handles incoming `VOICE_SERVER_UPDATE` credentials from Discord gateway. */
  public handleVoiceServerUpdate(data: {
    token?: string;
    endpoint?: string | null;
  }): void {
    if (this.status === "DESTROYED") return;

    if (data.token) {
      this.token = data.token;
    }

    if (data.endpoint !== undefined) {
      this.endpoint = data.endpoint;
    }

    this.scheduleDispatch();
  }

  /** Dispatches combined voice credentials to the audio node when complete. */
  public async dispatch(force = false): Promise<boolean> {
    if (!this.token || !this.endpoint || !this.sessionId) {
      return false;
    }

    if (!this.player.node.sessionId) {
      return false;
    }

    const signature = `${this.sessionId}|${this.token}|${this.endpoint}|${this.channelId ?? ""}`;
    if (!force && signature === this.lastDispatchedSignature && this.status === "CONNECTED") {
      return true;
    }

    const payload: Record<string, unknown> = {
      token: this.token,
      endpoint: this.endpoint,
      sessionId: this.sessionId,
    };

    if (this.player.node.isNodeLink && this.channelId) {
      payload.channelId = this.channelId;
    }

    const rest = (
      this.player.node as unknown as {
        rest: { updatePlayer: (s: string, g: string, data: unknown) => Promise<unknown> };
      }
    ).rest;

    this.status = "CONNECTING";
    await rest.updatePlayer(this.player.node.sessionId, this.player.guildId, {
      voice: payload,
    });

    this.lastDispatchedSignature = signature;
    this.status = "CONNECTED";
    this.player.connected = true;
    return true;
  }

  /** Resets voice credentials and closes any attached VoiceReceiver. */
  public reset(destroyed = false): void {
    this.sessionId = null;
    this.token = null;
    this.endpoint = null;
    this.channelId = null;
    this.lastDispatchedSignature = null;
    this.status = destroyed ? "DESTROYED" : "DISCONNECTED";

    if (this.pendingUpdateTimeout) {
      clearTimeout(this.pendingUpdateTimeout);
      this.pendingUpdateTimeout = null;
    }

    if (this.activeReceiver) {
      this.activeReceiver.close(1000, destroyed ? "Player destroyed" : "Voice disconnected");
      this.activeReceiver = null;
    }
  }

  private scheduleDispatch(): void {
    if (this.pendingUpdateTimeout) {
      clearTimeout(this.pendingUpdateTimeout);
    }

    // Brief 25ms coalesce window so paired VOICE_STATE_UPDATE & VOICE_SERVER_UPDATE dispatch once
    this.pendingUpdateTimeout = setTimeout(() => {
      this.pendingUpdateTimeout = null;
      this.dispatch().catch(() => {});
    }, 25);
    if (typeof this.pendingUpdateTimeout.unref === "function") {
      this.pendingUpdateTimeout.unref();
    }
  }
}
