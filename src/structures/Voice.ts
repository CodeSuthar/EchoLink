/**
 * EchoLink - Voice State Coordinator
 *
 * Tracks Discord voice channel updates (VOICE_STATE_UPDATE and VOICE_SERVER_UPDATE)
 * and synchronizes credentials with the audio server.
 */

import type { IPlayer, IVoiceState } from "../typings/contracts.ts";

export class Voice implements IVoiceState {
  public sessionId: string | null = null;
  public token: string | null = null;
  public endpoint: string | null = null;
  public channelId: string | null = null;

  private readonly player: IPlayer;
  private pendingUpdateTimeout: NodeJS.Timeout | null = null;

  constructor(player: IPlayer) {
    this.player = player;
  }

  /** Handles incoming VOICE_STATE_UPDATE packets from Discord gateway */
  public handleVoiceStateUpdate(data: {
    session_id?: string;
    channel_id?: string | null;
    user_id?: string;
  }): void {
    if (data.session_id) {
      this.sessionId = data.session_id;
    }

    if (data.channel_id !== undefined) {
      this.channelId = data.channel_id;
      this.player.voiceChannelId = data.channel_id;
    }

    this.checkAndDispatch();
  }

  /** Handles incoming VOICE_SERVER_UPDATE packets from Discord gateway */
  public handleVoiceServerUpdate(data: {
    token?: string;
    endpoint?: string | null;
  }): void {
    if (data.token) {
      this.token = data.token;
    }

    if (data.endpoint) {
      this.endpoint = data.endpoint;
    }

    this.checkAndDispatch();
  }

  /** Dispatches combined voice credentials to the audio node if ready */
  public async dispatch(): Promise<boolean> {
    if (!this.token || !this.endpoint || !this.sessionId) {
      return false;
    }

    if (!this.player.node.sessionId) {
      return false;
    }

    const payload: Record<string, unknown> = {
      token: this.token,
      endpoint: this.endpoint,
      sessionId: this.sessionId,
    };

    if (this.player.node.isNodeLink && this.channelId) {
      payload.channelId = this.channelId;
    }

    const rest = (this.player.node as unknown as { rest: { updatePlayer: Function } }).rest;

    await rest.updatePlayer(this.player.node.sessionId, this.player.guildId, {
      voice: payload,
    });

    this.player.connected = true;
    return true;
  }

  /** Resets stored voice state */
  public reset(): void {
    this.sessionId = null;
    this.token = null;
    this.endpoint = null;
    this.channelId = null;
    if (this.pendingUpdateTimeout) {
      clearTimeout(this.pendingUpdateTimeout);
      this.pendingUpdateTimeout = null;
    }
  }

  private checkAndDispatch(): void {
    if (this.pendingUpdateTimeout) {
      clearTimeout(this.pendingUpdateTimeout);
    }

    // Debounce 25ms to let state and server updates sync
    this.pendingUpdateTimeout = setTimeout(() => {
      this.dispatch().catch(() => {});
    }, 25);
  }
}
