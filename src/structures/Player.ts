/**
 * EchoLink - Player
 *
 * Primary audio controller for a Discord guild.
 * Coordinates audio playback, queue progression, voice updates, DSP audio filters,
 * failover migration, and bidirectional feature extensions (Lyrics, SponsorBlock, Mix).
 */

import type { LyricsResult } from "../providers/LyricsProvider.ts";
import type { IManager, INode, IPlayer, IQueue, ITrack } from "../typings/contracts.ts";
import type {
  PlayerActivePayload,
  PlayerContextPayload,
  PlayerDestroyPayload,
  PlayerDestroyReason,
  PlayerDisconnectPayload,
  PlayerDisconnectReason,
  PlayerEmptyPayload,
  PlayerIdlePayload,
  PlayerMovePayload,
  PlayerNotEmptyPayload,
  PlayerPausePayload,
  PlayerPauseReason,
  PlayerReconnectPayload,
  PlayerResumePayload,
  PlayerResumeReason,
  PlayerTimeoutPayload,
} from "../typings/events.ts";
import {
  DEFAULT_PLAYER_LIFECYCLE_OPTIONS,
  type FairPlayOptions,
  type PlayerCreateOptions,
  type PlayerLifecycleOptions,
} from "../typings/options.ts";
import {
  type FairPlayContext,
  defaultGetRequesterId,
  distributeFairPlay,
} from "../utils/FairPlay.ts";
import { Structure } from "../utils/Structure.ts";
import { buildEventMessage } from "../utils/Time.ts";
import { Filters } from "./Filters.ts";
import { Queue, type RepeatMode } from "./Queue.ts";
import { Voice } from "./Voice.ts";

export type PlayerState = "CONNECTED" | "CONNECTING" | "DISCONNECTED" | "DESTROYED";

export interface PlayOptions {
  startTime?: number;
  endTime?: number;
  volume?: number;
  paused?: boolean;
  noReplace?: boolean;
}

export class Player<
  TManager extends IManager = IManager,
  TQueue extends IQueue = IQueue,
  TFilters extends Filters = Filters,
  TNode extends INode = INode,
> implements IPlayer
{
  public readonly manager: TManager;
  public node: TNode;
  public readonly queue: TQueue;
  public readonly guildId: string;
  public client?: any;
  private _guild: any = null;
  private _textChannel: any = null;
  private _voiceChannel: any = null;

  public get current(): ITrack | null {
    return this.queue.current;
  }

  public get previous(): ITrack[] {
    return this.queue.previous;
  }

  public get loop(): RepeatMode {
    return this.queue.repeatMode;
  }

  public get data(): Record<string, unknown> {
    return this.customData;
  }

  /**
   * Discord Guild instance (resolved automatically from client cache or via resolveChannels()).
   */
  public get guild(): any {
    if (this._guild && (!this._guild.id || this._guild.id === this.guildId)) {
      return this._guild;
    }
    this._guild = null;
    const client = this.client ?? (this.manager as any).client;
    if (client?.guilds?.cache) {
      return client.guilds.cache.get(this.guildId) ?? null;
    }
    return null;
  }

  public set guild(val: any) {
    this._guild = val;
  }

  /**
   * Discord TextChannel instance (resolved automatically from client cache or via resolveChannels()).
   */
  public get textChannel(): any {
    if (
      this._textChannel &&
      (!this._textChannel.id || this._textChannel.id === this.textChannelId)
    ) {
      return this._textChannel;
    }
    this._textChannel = null;
    if (!this.textChannelId) return null;
    const client = this.client ?? (this.manager as any).client;
    if (client?.channels?.cache) {
      const ch = client.channels.cache.get(this.textChannelId);
      if (ch) return ch;
    }
    const g = this.guild;
    if (g?.channels?.cache) {
      return g.channels.cache.get(this.textChannelId) ?? null;
    }
    return null;
  }

  public set textChannel(val: any) {
    this._textChannel = val;
  }

  /**
   * Discord VoiceChannel instance (resolved automatically from client cache or via resolveChannels()).
   */
  public get voiceChannel(): any {
    if (
      this._voiceChannel &&
      (!this._voiceChannel.id || this._voiceChannel.id === this.voiceChannelId)
    ) {
      return this._voiceChannel;
    }
    this._voiceChannel = null;
    if (!this.voiceChannelId) return null;
    const client = this.client ?? (this.manager as any).client;
    if (client?.channels?.cache) {
      const ch = client.channels.cache.get(this.voiceChannelId);
      if (ch) return ch;
    }
    const g = this.guild;
    if (g?.channels?.cache) {
      return g.channels.cache.get(this.voiceChannelId) ?? null;
    }
    return null;
  }

  public set voiceChannel(val: any) {
    this._voiceChannel = val;
  }

  public voiceChannelId: string | null = null;
  public lastVoiceChannelId: string | null = null;
  public textChannelId: string | null = null;
  public playing = false;
  public paused = false;
  public volume = 100;
  public position = 0;
  public ping = -1;
  public connected = false;
  public autoPlay = false;
  public fairPlay = false;
  public fairPlayOptions: FairPlayOptions = {
    fallbackRequesterId: "anonymous",
  };
  public requesterRotation: string[] = [];
  public sponsorBlockCategories: string[] = [];
  private isReorganizingFairPlay = false;
  public state: PlayerState = "DISCONNECTED";
  public customData: Record<string, unknown> = {};

  /**
   * Internal member tracking cache used when running headless or without a Discord library client.
   * Maps member userId -> { isBot: boolean }
   */
  public readonly voiceChannelMembers = new Map<string, { isBot: boolean }>();

  // Lifecycle configuration and internal timer states
  private _options: Partial<PlayerLifecycleOptions> = {};
  private _idleTimer: NodeJS.Timeout | null = null;
  private _idleTimerStartedAt: number | null = null;
  private _emptyTimer: NodeJS.Timeout | null = null;
  private _emptyTimerStartedAt: number | null = null;
  private _lastDisconnectReason: PlayerDisconnectReason = "unknown";

  public isIdle = false;
  public isEmpty = false;
  public pausedByEmpty = false;
  public manuallyPaused = false;

  public get lastDisconnectReason(): PlayerDisconnectReason {
    return this._lastDisconnectReason;
  }

  /**
   * Resolves configuration property with priority:
   * Player options -> Manager options (playerOptions or root) -> EchoLink internal defaults
   */
  private resolveOption<K extends keyof Required<PlayerLifecycleOptions>>(
    key: K,
  ): Required<PlayerLifecycleOptions>[K] {
    if (this._options[key] !== undefined) {
      return this._options[key] as Required<PlayerLifecycleOptions>[K];
    }
    const mgrOpts = (this.manager as any)?.options;
    if (mgrOpts?.playerOptions?.[key] !== undefined) {
      return mgrOpts.playerOptions[key] as Required<PlayerLifecycleOptions>[K];
    }
    if (mgrOpts?.[key] !== undefined) {
      return mgrOpts[key] as Required<PlayerLifecycleOptions>[K];
    }
    return DEFAULT_PLAYER_LIFECYCLE_OPTIONS[key];
  }

  public get autoDestroyOnIdle(): boolean {
    return this.resolveOption("autoDestroyOnIdle");
  }

  public set autoDestroyOnIdle(val: boolean) {
    this._options.autoDestroyOnIdle = Boolean(val);
    if (!val) {
      this.cancelIdleTimer();
    } else if (this.isIdle && !this._idleTimer) {
      this.startIdleTimer();
    }
  }

  public get idleTimeout(): number {
    return this.resolveOption("idleTimeout");
  }

  public set idleTimeout(val: number) {
    this._options.idleTimeout = val;
    if (this.isIdle && this.autoDestroyOnIdle) {
      this.startIdleTimer();
    }
  }

  public get autoDestroyOnEmpty(): boolean {
    return this.resolveOption("autoDestroyOnEmpty");
  }

  public set autoDestroyOnEmpty(val: boolean) {
    this._options.autoDestroyOnEmpty = Boolean(val);
    if (!val) {
      this.cancelEmptyTimer();
    } else if (this.isEmpty && !this._emptyTimer) {
      this.startEmptyTimer();
    }
  }

  public get emptyTimeout(): number {
    return this.resolveOption("emptyTimeout");
  }

  public set emptyTimeout(val: number) {
    this._options.emptyTimeout = val;
    if (this.isEmpty && this.autoDestroyOnEmpty) {
      this.startEmptyTimer();
    }
  }

  public get pauseOnEmpty(): boolean {
    return this.resolveOption("pauseOnEmpty");
  }

  public set pauseOnEmpty(val: boolean) {
    this._options.pauseOnEmpty = Boolean(val);
  }

  public get resumeOnJoin(): boolean {
    return this.resolveOption("resumeOnJoin");
  }

  public set resumeOnJoin(val: boolean) {
    this._options.resumeOnJoin = Boolean(val);
  }

  public get includeBots(): boolean {
    return this.resolveOption("includeBots");
  }

  public set includeBots(val: boolean) {
    const normalized = Boolean(val);
    const prev = this.includeBots;
    this._options.includeBots = normalized;
    if (prev !== normalized && this.connected && this.voiceChannelId) {
      this.updateVoiceChannelOccupancy().catch(() => {});
    }
  }

  public get selfMute(): boolean {
    return this.resolveOption("selfMute");
  }

  public set selfMute(val: boolean) {
    this._options.selfMute = Boolean(val);
  }

  public get selfDeaf(): boolean {
    return this.resolveOption("selfDeaf");
  }

  public set selfDeaf(val: boolean) {
    this._options.selfDeaf = Boolean(val);
  }

  /**
   * Backwards-compatible alias for autoDestroyOnIdle.
   */
  public get autoLeave(): boolean {
    return this.autoDestroyOnIdle;
  }

  public set autoLeave(val: boolean) {
    this.autoDestroyOnIdle = Boolean(val);
  }

  /**
   * Remaining milliseconds before idle destruction timer expires, or null if inactive.
   */
  public get idleTimerRemaining(): number | null {
    if (!this._idleTimer || !this._idleTimerStartedAt) return null;
    const elapsed = Date.now() - this._idleTimerStartedAt;
    return Math.max(0, this.idleTimeout - elapsed);
  }

  /**
   * Remaining milliseconds before empty channel destruction timer expires, or null if inactive.
   */
  public get emptyTimerRemaining(): number | null {
    if (!this._emptyTimer || !this._emptyTimerStartedAt) return null;
    const elapsed = Date.now() - this._emptyTimerStartedAt;
    return Math.max(0, this.emptyTimeout - elapsed);
  }

  /**
   * Remaining milliseconds of whichever destruction timer will fire first, or null if none are active.
   */
  public get earliestDestructionDeadline(): number | null {
    const idle = this.idleTimerRemaining;
    const empty = this.emptyTimerRemaining;
    if (idle === null && empty === null) return null;
    if (idle === null) return empty;
    if (empty === null) return idle;
    return Math.min(idle, empty);
  }

  /**
   * Returns a snapshot of effective lifecycle options.
   */
  public getLifecycleOptionsSnapshot(): Required<PlayerLifecycleOptions> {
    return {
      autoDestroyOnIdle: this.autoDestroyOnIdle,
      idleTimeout: this.idleTimeout,
      autoDestroyOnEmpty: this.autoDestroyOnEmpty,
      emptyTimeout: this.emptyTimeout,
      pauseOnEmpty: this.pauseOnEmpty,
      resumeOnJoin: this.resumeOnJoin,
      includeBots: this.includeBots,
      selfMute: this.selfMute,
      selfDeaf: this.selfDeaf,
    };
  }

  /**
   * Builds standardized contextual metadata for player lifecycle event payloads.
   */
  public buildContextPayload(automatic = false): PlayerContextPayload {
    return {
      guildId: this.guildId,
      voiceChannelId: this.voiceChannelId,
      textChannelId: this.textChannelId,
      automatic,
      playing: this.playing,
      paused: this.paused,
      position: this.position,
      currentTrack: this.current,
      idleTimerRemaining: this.idleTimerRemaining,
      emptyTimerRemaining: this.emptyTimerRemaining,
      options: this.getLifecycleOptionsSnapshot(),
    };
  }

  /**
   * Updates player lifecycle options at runtime without requiring player recreation.
   */
  public setOptions(options: Partial<PlayerLifecycleOptions>): this {
    if (!options || typeof options !== "object") return this;
    if (options.autoDestroyOnIdle !== undefined) this.autoDestroyOnIdle = options.autoDestroyOnIdle;
    if (options.idleTimeout !== undefined) this.idleTimeout = options.idleTimeout;
    if (options.autoDestroyOnEmpty !== undefined)
      this.autoDestroyOnEmpty = options.autoDestroyOnEmpty;
    if (options.emptyTimeout !== undefined) this.emptyTimeout = options.emptyTimeout;
    if (options.pauseOnEmpty !== undefined) this.pauseOnEmpty = options.pauseOnEmpty;
    if (options.resumeOnJoin !== undefined) this.resumeOnJoin = options.resumeOnJoin;
    if (options.includeBots !== undefined) this.includeBots = options.includeBots;
    if (options.selfMute !== undefined) this.selfMute = options.selfMute;
    if (options.selfDeaf !== undefined) this.selfDeaf = options.selfDeaf;
    return this;
  }

  /**
   * Starts or restarts the idle destruction timer.
   */
  public startIdleTimer(): void {
    this.cancelIdleTimer();
    const timeout = this.idleTimeout;
    if (timeout <= 0) {
      this.triggerIdleTimeout();
      return;
    }
    this._idleTimerStartedAt = Date.now();
    this._idleTimer = setTimeout(() => {
      this.triggerIdleTimeout();
    }, timeout);
    if (typeof (this._idleTimer as any)?.unref === "function") {
      (this._idleTimer as any).unref();
    }
  }

  /**
   * Cancels the active idle destruction timer.
   */
  public cancelIdleTimer(): void {
    if (this._idleTimer) {
      clearTimeout(this._idleTimer);
      this._idleTimer = null;
    }
    this._idleTimerStartedAt = null;
  }

  private triggerIdleTimeout(): void {
    this.cancelIdleTimer();
    const payload: PlayerTimeoutPayload = {
      ...this.buildContextPayload(true),
      reason: "idleTimeout",
      message: buildEventMessage("playerIdleTimeout", { timeoutDuration: this.idleTimeout }),
      timeoutDuration: this.idleTimeout,
    };
    (this.manager as any).emit?.("playerIdleTimeout", this, payload);
    this.destroy("idleTimeout").catch(() => {});
  }

  /**
   * Starts or restarts the empty channel destruction timer.
   */
  public startEmptyTimer(): void {
    this.cancelEmptyTimer();
    const timeout = this.emptyTimeout;
    if (timeout <= 0) {
      this.triggerEmptyTimeout();
      return;
    }
    this._emptyTimerStartedAt = Date.now();
    this._emptyTimer = setTimeout(() => {
      this.triggerEmptyTimeout();
    }, timeout);
    if (typeof (this._emptyTimer as any)?.unref === "function") {
      (this._emptyTimer as any).unref();
    }
  }

  /**
   * Cancels the active empty channel destruction timer.
   */
  public cancelEmptyTimer(): void {
    if (this._emptyTimer) {
      clearTimeout(this._emptyTimer);
      this._emptyTimer = null;
    }
    this._emptyTimerStartedAt = null;
  }

  private triggerEmptyTimeout(): void {
    this.cancelEmptyTimer();
    const payload: PlayerTimeoutPayload = {
      ...this.buildContextPayload(true),
      reason: "emptyTimeout",
      message: buildEventMessage("playerEmptyTimeout", { timeoutDuration: this.emptyTimeout }),
      timeoutDuration: this.emptyTimeout,
    };
    (this.manager as any).emit?.("playerEmptyTimeout", this, payload);
    this.destroy("emptyTimeout").catch(() => {});
  }

  /**
   * Re-evaluates idle state. Emits playerIdle / playerActive and initiates or cancels timers.
   */
  public checkIdleState(): boolean {
    const nowIdle = !this.playing && this.queue.isEmpty && !this.queue.current;
    if (nowIdle) {
      if (!this.isIdle) {
        this.isIdle = true;
        const payload: PlayerIdlePayload = {
          ...this.buildContextPayload(true),
          reason: "idle",
          message: buildEventMessage("playerIdle", {
            timeoutDuration: this.autoDestroyOnIdle ? this.idleTimeout : 0,
          }),
          timeout: this.idleTimeout,
        };
        (this.manager as any).emit?.("playerIdle", this, payload);
        if (this.autoDestroyOnIdle) {
          this.startIdleTimer();
        }
      }
    } else {
      if (this.isIdle) {
        this.isIdle = false;
        this.cancelIdleTimer();
        const payload: PlayerActivePayload = {
          ...this.buildContextPayload(false),
          reason: "playbackResumed",
          message: buildEventMessage("playerActive"),
        };
        (this.manager as any).emit?.("playerActive", this, payload);
      }
    }
    return this.isIdle;
  }

  /**
   * Evaluates voice channel occupancy and triggers pauseOnEmpty / resumeOnJoin automation.
   * Can be invoked with explicit listener count, per-call options (`{ includeBots }`),
   * or resolves occupancy automatically from Discord voiceChannel cache using `player.includeBots`.
   */
  public async updateVoiceChannelOccupancy(
    humanCountOrOptions?: number | { includeBots?: boolean },
    options?: { includeBots?: boolean },
  ): Promise<void> {
    let explicitCount: number | undefined;
    let includeBotsOverride: boolean | undefined;

    if (typeof humanCountOrOptions === "number") {
      explicitCount = humanCountOrOptions;
      includeBotsOverride = options?.includeBots;
    } else if (typeof humanCountOrOptions === "object" && humanCountOrOptions !== null) {
      includeBotsOverride = humanCountOrOptions.includeBots;
    }

    const includeBots =
      typeof includeBotsOverride === "boolean" ? includeBotsOverride : this.includeBots;

    let count: number | null = null;
    if (typeof explicitCount === "number") {
      count = explicitCount;
    } else {
      const botId = (this.manager as any).clientUserId || this.client?.user?.id;
      const ch = this.voiceChannel;

      // 1. Try channel.members (Discord.js collection/map) or channel.voiceMembers (Eris / Oceanic)
      const members = ch?.members ?? ch?.voiceMembers;
      if (members) {
        let occupantTotal = 0;
        const memberList =
          typeof members.values === "function"
            ? Array.from(members.values())
            : Array.isArray(members)
              ? members
              : [];

        if (memberList.length > 0 || members.size === 0) {
          for (const m of memberList as any[]) {
            const memberId = m.id ?? m.user?.id;
            const isSelf = Boolean(botId && memberId && memberId === botId);
            if (isSelf) continue;
            const isBot = Boolean(m.user?.bot ?? m.bot ?? false);
            if (includeBots || !isBot) {
              occupantTotal++;
            }
          }
          count = occupantTotal;
        }
      }

      // 2. Fallback to guild.voiceStates.cache if channel member list is empty or unavailable (Discord.js)
      if (count === null && this.voiceChannelId) {
        const guild = this.guild;
        const voiceStates = guild?.voiceStates?.cache;
        if (voiceStates && typeof voiceStates.values === "function") {
          let occupantTotal = 0;
          for (const vs of voiceStates.values()) {
            if (vs.channelId === this.voiceChannelId) {
              const memberId = vs.id ?? vs.userId ?? vs.member?.id;
              const isSelf = Boolean(botId && memberId && memberId === botId);
              if (isSelf) continue;
              const isBot = Boolean(vs.member?.user?.bot ?? vs.member?.bot ?? false);
              if (includeBots || !isBot) {
                occupantTotal++;
              }
            }
          }
          count = occupantTotal;
        }
      }

      // 3. Fallback to internal voiceChannelMembers cache (for headless or custom gateway setups without client cache)
      if (count === null && this.voiceChannelId) {
        let occupantTotal = 0;
        for (const [id, info] of this.voiceChannelMembers.entries()) {
          if (botId && id === botId) continue;
          if (includeBots || !info.isBot) {
            occupantTotal++;
          }
        }
        count = occupantTotal;
      }
    }

    if (count === null) return;

    if (count === 0) {
      if (!this.isEmpty) {
        this.isEmpty = true;
        let wasAutoPaused = false;
        if (this.pauseOnEmpty && this.playing && !this.paused) {
          this.pausedByEmpty = true;
          await this.pause(true, "emptyChannel");
          wasAutoPaused = true;
        }
        if (this.autoDestroyOnEmpty) {
          this.startEmptyTimer();
        }
        const payload: PlayerEmptyPayload = {
          ...this.buildContextPayload(true),
          reason: "emptyChannel",
          message: buildEventMessage("playerEmpty", {
            timeoutDuration: this.autoDestroyOnEmpty ? this.emptyTimeout : 0,
          }),
          timeout: this.emptyTimeout,
          paused: wasAutoPaused,
        };
        (this.manager as any).emit?.("playerEmpty", this, payload);
      }
    } else {
      if (this.isEmpty) {
        this.isEmpty = false;
        this.cancelEmptyTimer();
        let wasAutoResumed = false;
        if (this.resumeOnJoin && this.pausedByEmpty) {
          this.pausedByEmpty = false;
          await this.resume("memberJoined");
          wasAutoResumed = true;
        }
        const payload: PlayerNotEmptyPayload = {
          ...this.buildContextPayload(true),
          reason: "memberJoined",
          message: buildEventMessage("playerNotEmpty"),
          resumed: wasAutoResumed,
        };
        (this.manager as any).emit?.("playerNotEmpty", this, payload);
      } else if (this.resumeOnJoin && this.pausedByEmpty && this.paused) {
        this.pausedByEmpty = false;
        await this.resume("memberJoined");
      }
    }
  }

  public readonly voice: Voice;
  public readonly filters: TFilters;

  constructor(
    manager: IManager,
    node: INode,
    options: PlayerCreateOptions,
    customQueue?: IQueue,
    customFilters?: Filters,
  ) {
    this.manager = manager as TManager;
    this.client = options.client ?? (manager as any).client;
    this.node = node as TNode;
    this.guildId = options.guildId;
    this.voiceChannelId = options.voiceChannelId ?? null;
    this.textChannelId = options.textChannelId ?? null;

    // Ingest lifecycle options respecting explicit falses
    const lifecycleKeys: (keyof PlayerLifecycleOptions)[] = [
      "autoDestroyOnIdle",
      "idleTimeout",
      "autoDestroyOnEmpty",
      "emptyTimeout",
      "pauseOnEmpty",
      "resumeOnJoin",
      "includeBots",
      "selfMute",
      "selfDeaf",
    ];
    for (const key of lifecycleKeys) {
      if (options[key] !== undefined) {
        this._options[key] = options[key] as any;
      }
    }
    if (typeof options.autoLeave === "boolean" && this._options.autoDestroyOnIdle === undefined) {
      this._options.autoDestroyOnIdle = options.autoLeave;
    }

    this.volume = typeof options.volume === "number" ? options.volume : 100;
    if (options.data && typeof options.data === "object") {
      Object.assign(this.customData, options.data);
    }

    const structures = (manager as any).options?.structures;
    const CustomQueue = structures?.Queue ?? Structure.get("Queue");
    const CustomFilters = structures?.Filters ?? Structure.get("Filters");

    this.voice = new Voice(this);

    // Dynamic filters instantiation
    this.filters = (customFilters ??
      (CustomFilters ? new CustomFilters(this) : new Filters(this))) as TFilters;
    if ((this.filters as any).player !== this) {
      (this.filters as any).player = this;
    }

    // Dynamic queue instantiation
    this.queue = (customQueue ?? (CustomQueue ? new CustomQueue(this) : new Queue(this))) as TQueue;
    if ((this.queue as any).player !== this) {
      (this.queue as any).player = this;
    }

    if (options.fairPlay) {
      this.fairPlay = true;
      if (options.fairPlayOptions) {
        this.fairPlayOptions = { ...this.fairPlayOptions, ...options.fairPlayOptions };
      }
    }

    // Automatically resolve Discord guild and channel references in background
    this.resolveChannels().catch(() => {});
  }

  /**
   * Connects to a Discord voice channel by dispatching an OP 4 gateway payload.
   */
  public async connect(options?: {
    voiceChannelId?: string;
    selfDeaf?: boolean;
    selfMute?: boolean;
  }): Promise<this> {
    if (options?.voiceChannelId) {
      if (this.voiceChannelId && this.voiceChannelId !== options.voiceChannelId) {
        this._voiceChannel = null;
        this.voiceChannelMembers.clear();
        this.cancelEmptyTimer();
        this.isEmpty = false;
      } else if (!this.voiceChannelId) {
        this._voiceChannel = null;
      }
      this.voiceChannelId = options.voiceChannelId;
    }
    if (typeof options?.selfDeaf === "boolean") {
      this.selfDeaf = options.selfDeaf;
    }
    if (typeof options?.selfMute === "boolean") {
      this.selfMute = options.selfMute;
    }

    if (!this.voiceChannelId) {
      throw new Error(
        `EchoLink Player [${this.guildId}]: Cannot connect to voice without a valid voiceChannelId.`,
      );
    }

    this.state = "CONNECTING";
    this.lastVoiceChannelId = this.voiceChannelId;

    const sender = (this.manager as any).options?.sendToShard ?? (this.manager as any).sendToShard;
    if (typeof sender === "function") {
      sender(this.guildId, {
        op: 4,
        d: {
          guild_id: this.guildId,
          channel_id: this.voiceChannelId,
          self_mute: this.selfMute,
          self_deaf: this.selfDeaf,
        },
      });
    }

    // Automatically resolve channel references and evaluate channel occupancy
    this.resolveChannels()
      .then(() => this.updateVoiceChannelOccupancy())
      .catch(() => {});

    return this;
  }

  /**
   * Reconnects the player to its active or last known voice channel.
   */
  public async reconnect(): Promise<this> {
    const targetChannel = this.voiceChannelId || this.lastVoiceChannelId;
    if (!targetChannel) {
      throw new Error(
        `EchoLink Player [${this.guildId}]: Cannot reconnect without a previous voiceChannelId.`,
      );
    }

    await this.connect({
      voiceChannelId: targetChannel,
      selfDeaf: this.selfDeaf,
      selfMute: this.selfMute,
    });

    const payload: PlayerReconnectPayload = {
      ...this.buildContextPayload(true),
      reason: "reconnected",
      message: buildEventMessage("playerReconnect"),
      success: true,
    };

    (this.manager as any).emit?.("playerReconnect", this, payload);
    return this;
  }

  /**
   * Disconnects from the Discord voice channel and clears audio node state.
   */
  public async disconnect(reason: PlayerDisconnectReason = "manual"): Promise<this> {
    this._lastDisconnectReason = reason;
    this.connected = false;
    this.state = "DISCONNECTED";
    this.voiceChannelId = null;
    this._voiceChannel = null;
    this.voiceChannelMembers.clear();
    this.isEmpty = false;
    this.pausedByEmpty = false;
    this.voice.reset();
    this.cancelIdleTimer();
    this.cancelEmptyTimer();

    const sender = (this.manager as any).options?.sendToShard ?? (this.manager as any).sendToShard;
    if (typeof sender === "function") {
      sender(this.guildId, {
        op: 4,
        d: {
          guild_id: this.guildId,
          channel_id: null,
          self_mute: false,
          self_deaf: false,
        },
      });
    }

    if (this.node.sessionId) {
      await (this.node as any).rest
        ?.updatePlayer(this.node.sessionId, this.guildId, {
          voice: {
            token: null,
            endpoint: null,
            sessionId: null,
          },
        })
        .catch(() => {});
    }

    const payload: PlayerDisconnectPayload = {
      ...this.buildContextPayload(reason !== "manual"),
      reason,
      message: buildEventMessage("playerDisconnect", { reason }),
    };

    (this.manager as any).emit?.("playerDisconnect", this, payload);
    (this.manager as any).emit?.("playerDisconnected", this, payload);
    return this;
  }

  /**
   * Plays the current or provided track on the connected audio node.
   * Automatically resolves UnresolvedTracks if necessary.
   */
  public async play(
    trackOrOptions?: ITrack | (PlayOptions & { track?: ITrack }) | any,
    maybeOptions?: PlayOptions,
  ): Promise<this> {
    let track: ITrack | undefined;
    let options: PlayOptions | undefined = maybeOptions;

    if (trackOrOptions && typeof trackOrOptions === "object" && !("encoded" in trackOrOptions)) {
      options = { ...trackOrOptions, ...maybeOptions };
      track = (trackOrOptions as any).track;
    } else {
      track = trackOrOptions as ITrack | undefined;
    }

    if (track) {
      let resolvedTrack = track;
      if (typeof (track as any).resolve === "function") {
        resolvedTrack = await (track as any).resolve(this.manager);
      }
      this.queue.current = resolvedTrack;
    } else {
      if (!this.queue.current) {
        const next = this.queue.next();
        if (!next) {
          this.checkIdleState();
          return this;
        }
        this.queue.current = next;
      }

      if (typeof (this.queue.current as any).resolve === "function") {
        this.queue.current = await (this.queue.current as any).resolve(this.manager);
      }
    }

    if (!this.queue.current) {
      this.checkIdleState();
      return this;
    }

    if (!this.node.sessionId) {
      throw new Error(
        `EchoLink Player [${this.guildId}]: Node [${this.node.identifier}] has no active session.`,
      );
    }

    const payload: Record<string, unknown> = {
      track: {
        encoded: this.queue.current.encoded,
        userData: this.queue.current.userData ?? {},
      },
    };

    if (typeof options?.startTime === "number") {
      payload.position = options.startTime;
    }
    if (typeof options?.endTime === "number") {
      payload.endTime = options.endTime;
    }
    if (typeof options?.volume === "number") {
      this.volume = options.volume;
      payload.volume = options.volume;
    }
    if (typeof options?.paused === "boolean") {
      this.paused = options.paused;
      payload.paused = options.paused;
    }

    await (this.node as any).rest.updatePlayer(
      this.node.sessionId,
      this.guildId,
      payload,
      options?.noReplace ?? false,
    );

    this.playing = !this.paused;
    this.position = options?.startTime ?? 0;
    if (this.queue.current) {
      (this.queue.current as any).position = this.position;
    }

    if (this.isIdle) {
      this.checkIdleState();
    }

    // Automatically recheck occupancy when track playback starts
    this.updateVoiceChannelOccupancy().catch(() => {});

    return this;
  }

  /**
   * Pauses audio playback.
   */
  public async pause(pause = true, reason?: PlayerPauseReason): Promise<this> {
    if (!this.node.sessionId) return this;

    await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, {
      paused: pause,
    });

    this.paused = pause;
    this.playing = !pause;

    if (pause) {
      const effectiveReason: PlayerPauseReason = reason ?? "manual";
      if (effectiveReason === "manual") {
        this.manuallyPaused = true;
        this.pausedByEmpty = false;
      }
      const payload: PlayerPausePayload = {
        ...this.buildContextPayload(effectiveReason === "emptyChannel"),
        reason: effectiveReason,
        message: buildEventMessage("playerPause", {
          reason: effectiveReason,
          automatic: effectiveReason === "emptyChannel",
        }),
        paused: true,
      };
      (this.manager as any).emit?.("playerPause", this, payload);
      (this.manager as any).emit?.("playerTriggeredPause", this);
    } else {
      this.manuallyPaused = false;
      this.pausedByEmpty = false;
      const resumeReason: PlayerResumeReason = (reason as any) ?? "manual";
      const payload: PlayerResumePayload = {
        ...this.buildContextPayload(resumeReason === "memberJoined"),
        reason: resumeReason,
        message: buildEventMessage("playerResume", {
          reason: resumeReason,
          automatic: resumeReason === "memberJoined",
        }),
        paused: false,
      };
      (this.manager as any).emit?.("playerResume", this, payload);
      (this.manager as any).emit?.("playerTriggeredResume", this);
    }

    return this;
  }

  /**
   * Resumes paused audio playback.
   */
  public async resume(reason?: PlayerResumeReason): Promise<this> {
    return this.pause(false, reason as any);
  }

  /**
   * Stops current playback and clears upcoming tracks from the queue by default.
   * @param clearQueue Whether to clear upcoming tracks from the queue (defaults to true).
   */
  public async stop(clearQueue = true): Promise<this> {
    if (!this.node.sessionId) return this;

    if (clearQueue) {
      this.queue.clear();
    }

    await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, {
      track: { encoded: null },
    });

    this.playing = false;
    this.paused = false;
    this.position = 0;
    if (this.queue.current) {
      (this.queue.current as any).position = 0;
      this.queue.previous.push(this.queue.current);
      this.queue.current = null;
    }

    (this.manager as any).emit?.("playerStop", this);
    (this.manager as any).emit?.("playerTriggeredStop", this);

    this.checkIdleState();

    return this;
  }

  /**
   * Skips the current track and plays the next track in the queue, or stops if the queue is empty.
   */
  public async skip(position?: number): Promise<ITrack | null> {
    const oldTrack = this.queue.current;
    if (typeof position === "number" && position >= 0 && position < this.queue.tracks.length) {
      if (position > 0) {
        this.queue.tracks.splice(0, position);
      }
    }
    const currentTrack = this.queue.current;
    const next = this.queue.next();
    if (next) {
      (this.manager as any).emit?.("playerTriggeredSkip", this, oldTrack, next, position ?? 0);
      await this.play(next);
      return next;
    }

    if (this.autoPlay) {
      const prevTrack = currentTrack ?? this.queue.previous[0];
      if (prevTrack) {
        const success = await (this.manager as any).autoplay?.handleAutoplay(this, prevTrack);
        if (success && this.queue.current) {
          (this.manager as any).emit?.(
            "playerTriggeredSkip",
            this,
            oldTrack,
            this.queue.current,
            position ?? 0,
          );
          return this.queue.current;
        }
      }
    }

    await this.stop();
    return null;
  }

  /**
   * Seeks to a specific millisecond position in the current track.
   */
  public async seek(position: number): Promise<this> {
    if (!this.node.sessionId) return this;

    const target = Math.max(0, position);
    await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, {
      position: target,
    });

    this.position = target;
    if (this.queue.current) {
      (this.queue.current as any).position = target;
    }
    (this.manager as any).emit?.("playerSeek", this, target);
    (this.manager as any).emit?.("playerTriggeredSeek", this, target);
    return this;
  }

  /**
   * Forwards the current track playback by the given milliseconds.
   */
  public async forward(ms: number): Promise<this> {
    const max = this.queue.current?.info?.length
      ? this.queue.current.info.length
      : this.position + ms;
    const target = Math.min(max, this.position + ms);
    return this.seek(target);
  }

  /**
   * Rewinds the current track playback by the given milliseconds.
   */
  public async rewind(ms: number): Promise<this> {
    const target = Math.max(0, this.position - ms);
    return this.seek(target);
  }

  /**
   * Replays the currently playing track from the beginning.
   */
  public async replay(): Promise<boolean> {
    if (!this.queue.current) return false;
    await this.seek(0);
    return true;
  }

  /**
   * Restarts the currently playing track from the beginning.
   */
  public async restart(): Promise<boolean> {
    return this.replay();
  }

  /**
   * Returns to and plays the previous track from history.
   */
  public async back(): Promise<boolean> {
    if (this.queue.previous.length === 0) return false;
    const prevTrack = this.queue.previous.shift();
    if (!prevTrack) return false;

    if (this.queue.current) {
      this.queue.tracks.unshift(this.queue.current);
    }

    await this.play(prevTrack);
    return true;
  }

  /**
   * Sets the playback volume (0 to 1000, 100 is standard).
   */
  public async setVolume(volume: number): Promise<this> {
    if (!this.node.sessionId) return this;

    const clamped = Math.max(0, Math.min(1000, volume));
    const oldVolume = this.volume;

    await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, {
      volume: clamped,
    });

    this.volume = clamped;
    (this.manager as any).emit?.("volumeChange", this, oldVolume, clamped);
    (this.manager as any).emit?.("playerChangedVolume", this, oldVolume, clamped);
    return this;
  }

  /**
   * Updates queue repeat mode (off, track, queue).
   */
  public setRepeatMode(mode: RepeatMode): this {
    const oldMode = this.queue.repeatMode;
    this.queue.setRepeatMode(mode);
    (this.manager as any).emit?.("playerChangedLoop", this, oldMode, this.queue.repeatMode);
    return this;
  }

  /**
   * Alias for setRepeatMode matching Moonlink and standard audio client conventions.
   */
  public setLoop(mode: RepeatMode): this {
    return this.setRepeatMode(mode);
  }

  /**
   * Shuffles upcoming tracks in the queue and emits playerTriggeredShuffle.
   */
  public shuffle(): this {
    const oldQueue = [...this.queue.tracks];
    this.queue.shuffle();
    (this.manager as any).emit?.("playerTriggeredShuffle", this, oldQueue, this.queue.tracks);
    return this;
  }

  /**
   * Enables or disables automatic voice disconnection when queue is idle.
   */
  public setAutoLeave(enable = true): this {
    this.autoLeave = Boolean(enable);
    (this.manager as any).emit?.("playerAutoLeaveSet", this, this.autoLeave);
    return this;
  }

  /**
   * Sets the voice channel id for this player and emits playerVoiceChannelIdSet.
   */
  public setVoiceChannelId(channelId: string): this {
    const old = this.voiceChannelId;
    this.voiceChannelId = channelId;
    if (old !== channelId) {
      this._voiceChannel = null;
      this.voiceChannelMembers.clear();
      this.cancelEmptyTimer();
      this.isEmpty = false;
      if (channelId) {
        this.lastVoiceChannelId = channelId;
      }
    }
    this.resolveChannels()
      .then(() => this.updateVoiceChannelOccupancy())
      .catch(() => {});
    (this.manager as any).emit?.("playerVoiceChannelIdSet", this, old, channelId);
    return this;
  }

  /**
   * Sets the text channel id for this player and emits playerTextChannelIdSet.
   */
  public setTextChannelId(channelId: string): this {
    const old = this.textChannelId;
    this.textChannelId = channelId;
    this._textChannel = null;
    this.resolveChannels().catch(() => {});
    (this.manager as any).emit?.("playerTextChannelIdSet", this, old, channelId);
    return this;
  }

  /**
   * Resolves Discord Guild, TextChannel, and VoiceChannel objects from the client cache or API.
   */
  public async resolveChannels(): Promise<{ guild?: any; textChannel?: any; voiceChannel?: any }> {
    const client = this.client ?? (this.manager as any).client;
    if (!client) {
      return { guild: this.guild, textChannel: this.textChannel, voiceChannel: this.voiceChannel };
    }

    try {
      if (!this._guild && client.guilds) {
        this._guild =
          client.guilds.cache?.get(this.guildId) ??
          (await client.guilds.fetch?.(this.guildId).catch(() => null));
      }

      const guild = this._guild;

      if (this.textChannelId && !this._textChannel) {
        this._textChannel =
          client.channels?.cache?.get(this.textChannelId) ??
          guild?.channels?.cache?.get(this.textChannelId) ??
          (await client.channels?.fetch?.(this.textChannelId).catch(() => null)) ??
          (await guild?.channels?.fetch?.(this.textChannelId).catch(() => null));
      }

      if (this.voiceChannelId && !this._voiceChannel) {
        this._voiceChannel =
          client.channels?.cache?.get(this.voiceChannelId) ??
          guild?.channels?.cache?.get(this.voiceChannelId) ??
          (await client.channels?.fetch?.(this.voiceChannelId).catch(() => null)) ??
          (await guild?.channels?.fetch?.(this.voiceChannelId).catch(() => null));
      }
    } catch {
      // Non-blocking resolution
    }

    return { guild: this.guild, textChannel: this.textChannel, voiceChannel: this.voiceChannel };
  }

  /**
   * Toggles self mute state in voice channel.
   */
  public async toggleMute(): Promise<this> {
    this.selfMute = !this.selfMute;
    await this.connect({ selfMute: this.selfMute, selfDeaf: this.selfDeaf });
    return this;
  }

  /**
   * Toggles self deafen state in voice channel.
   */
  public async toggleDeaf(): Promise<this> {
    this.selfDeaf = !this.selfDeaf;
    await this.connect({ selfMute: this.selfMute, selfDeaf: this.selfDeaf });
    return this;
  }

  /**
   * Enables or disables automatic track recommendation when the queue is exhausted.
   */
  public setAutoPlay(enable = true): this {
    this.autoPlay = Boolean(enable);
    (this.manager as any).emit?.("playerAutoPlaySet", this, this.autoPlay);
    return this;
  }

  /**
   * Alias for setAutoPlay matching standard client naming conventions.
   */
  public setAutoplay(enable = true): this {
    return this.setAutoPlay(enable);
  }

  public get autoplay(): boolean {
    return this.autoPlay;
  }

  public set autoplay(enable: boolean) {
    this.setAutoPlay(enable);
  }

  /**
   * Lyrics client instance inherited from the manager.
   */
  public get lyricsClient(): any {
    return (this.manager as any)?.lyricsClient;
  }

  /**
   * Sets arbitrary custom data on the player.
   */
  public set(key: string, value: unknown): this {
    this.customData[key] = value;
    return this;
  }

  /**
   * Retrieves arbitrary custom data from the player.
   */
  public get<T = unknown>(key: string): T | undefined {
    return this.customData[key] as T | undefined;
  }

  /**
   * Alias for set(key, value).
   */
  public setData(key: string, value: unknown): this {
    return this.set(key, value);
  }

  /**
   * Alias for get(key).
   */
  public getData<T = unknown>(key: string): T | undefined {
    return this.get<T>(key);
  }

  /**
   * Deletes arbitrary custom data from the player.
   */
  public clearData(key: string): this {
    delete this.customData[key];
    return this;
  }

  /**
   * Helper: stores active track player message ID.
   */
  public async setTrackMessage(options: { guildId?: string; messageId: string }): Promise<void> {
    if (!options?.messageId) {
      throw new Error("Invalid options for setTrackMessage");
    }
    this.setData(`trackMessage_${options.guildId || this.guildId}`, options.messageId);
  }

  /**
   * Helper: retrieves active track player message ID.
   */
  public async getTrackMessage(guildId?: string): Promise<string | undefined> {
    return this.getData<string>(`trackMessage_${guildId || this.guildId}`);
  }

  /**
   * Helper: clears active track player message ID.
   */
  public async clearTrackMessage(guildId?: string): Promise<void> {
    this.clearData(`trackMessage_${guildId || this.guildId}`);
  }

  /**
   * Searches for tracks across configured audio nodes via the player's manager.
   */
  public async search(
    query: string | { query: string; source?: string },
    requester?: unknown,
  ): Promise<any> {
    return (this.manager as any).search(query, requester);
  }

  /**
   * Enables or disables persistent FairPlay queue distribution across requesters.
   * When enabled, automatically re-distributes current queued tracks and ensures all future
   * queue modifications (additions, removals, transitions) maintain fair requester rotation.
   */
  public setFairPlay(enabled = true, options?: FairPlayOptions): this {
    this.fairPlay = enabled;
    this.customData["fairplay"] = enabled;
    if (options) {
      this.fairPlayOptions = { ...this.fairPlayOptions, ...options };
    }

    if (this.fairPlay) {
      // Seed rotation with current track and queued requesters if empty
      if (this.requesterRotation.length === 0) {
        if (this.queue.current) {
          const curId = defaultGetRequesterId(
            this.queue.current,
            this.fairPlayOptions.fallbackRequesterId,
          );
          this.requesterRotation.push(curId);
        }
        for (const t of this.queue.tracks) {
          const reqId = defaultGetRequesterId(t, this.fairPlayOptions.fallbackRequesterId);
          if (!this.requesterRotation.includes(reqId)) {
            this.requesterRotation.push(reqId);
          }
        }
      }

      if (this.queue.tracks.length > 1) {
        this.reorganizeFairPlay();
      }
    }

    return this;
  }

  /**
   * Re-organizes the current upcoming queue into an equitable round-robin sequence.
   * Can be executed on-demand even if automatic FairPlay mode is disabled.
   */
  public reorganizeFairPlay(options?: FairPlayOptions): this {
    if (this.isReorganizingFairPlay) {
      return this;
    }

    this.isReorganizingFairPlay = true;
    try {
      const opts = options ? { ...this.fairPlayOptions, ...options } : this.fairPlayOptions;
      const currentRequesterId = this.queue.current
        ? defaultGetRequesterId(this.queue.current, opts.fallbackRequesterId)
        : null;

      const context: FairPlayContext = {
        currentRequesterId,
        requesterRotation: this.requesterRotation,
        fallbackRequesterId: opts.fallbackRequesterId,
        getRequesterId: opts.getRequesterId
          ? (track) =>
              opts.getRequesterId?.(track) ?? defaultGetRequesterId(track, opts.fallbackRequesterId)
          : undefined,
      };

      this.queue.tracks = distributeFairPlay(this.queue.tracks, context);
      (this.queue as any).syncStore?.();
    } finally {
      this.isReorganizingFairPlay = false;
    }

    return this;
  }

  /**
   * Internal hook invoked upon playback advancement to maintain rotation continuity.
   * Rotates the requester whose track just started playing to the tail of the active rotation.
   */
  public onTrackTransitionFairPlay(currentTrack: ITrack | null): void {
    if (!this.fairPlay || !currentTrack) return;

    const currentReq = defaultGetRequesterId(
      currentTrack,
      this.fairPlayOptions.fallbackRequesterId,
    );

    const idx = this.requesterRotation.indexOf(currentReq);
    if (idx >= 0) {
      this.requesterRotation.splice(idx, 1);
    }
    this.requesterRotation.push(currentReq);

    if (this.queue.tracks.length > 1) {
      this.reorganizeFairPlay();
    }
  }

  /**
   * Applies DSP audio filters to this player.
   */
  public async setFilters(filters?: Filters): Promise<this> {
    if (!this.node.sessionId) return this;

    const targetFilters = filters ?? this.filters;
    const payload = targetFilters.buildPayload();

    await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, {
      filters: payload,
    });

    (this.manager as any).emit("filtersUpdate", this, targetFilters);
    (this.manager as any).emit("playerTriggeredFilter", this, targetFilters);

    return this;
  }

  /**
   * Migrates this player to a different audio node with minimal playback disruption.
   */
  public async changeNode(targetNode: INode): Promise<void> {
    if (!targetNode.connected || !targetNode.sessionId) {
      throw new Error(
        `EchoLink Player [${this.guildId}]: Target node [${targetNode.identifier}] is not connected or lacks a session.`,
      );
    }

    if (targetNode.identifier === this.node.identifier) {
      return;
    }

    const oldNode = this.node;

    // Dispatch voice session to target node
    if (this.voice.token && this.voice.endpoint && this.voice.sessionId) {
      const voicePayload: Record<string, unknown> = {
        token: this.voice.token,
        endpoint: this.voice.endpoint,
        sessionId: this.voice.sessionId,
      };

      if (targetNode.isNodeLink && this.voice.channelId) {
        voicePayload.channelId = this.voice.channelId;
      }

      const playerPayload: Record<string, unknown> = {
        voice: voicePayload,
        volume: this.volume,
        paused: this.paused,
        filters: this.filters.buildPayload(),
      };

      if (this.queue.current) {
        playerPayload.track = {
          encoded: this.queue.current.encoded,
          userData: this.queue.current.userData ?? {},
        };
        playerPayload.position = this.position;
      }

      await (targetNode as any).rest.updatePlayer(
        targetNode.sessionId,
        this.guildId,
        playerPayload,
      );
    }

    // Clean up player on previous node if responsive
    if (oldNode.connected && oldNode.sessionId) {
      await (oldNode as any).rest.destroyPlayer(oldNode.sessionId, this.guildId).catch(() => {});
    }

    this.node = targetNode as TNode;
  }

  /**
   * Fetches synchronized or plain lyrics for the current or specified track.
   */
  public async getLyrics(lang?: string): Promise<LyricsResult | null> {
    if (!this.queue.current) return null;
    const lyricsProvider = (this.manager as any).lyrics;
    if (!lyricsProvider) return null;
    return lyricsProvider.getLyrics(this, this.queue.current, lang);
  }

  /**
   * Subscribes to live synchronized lyrics updates (NodeLink native or client polling).
   */
  public async subscribeLyrics(): Promise<void> {
    const lyricsProvider = (this.manager as any).lyrics;
    if (lyricsProvider?.subscribe) {
      lyricsProvider.subscribe(this);
    }
  }

  /**
   * Configures SponsorBlock categories to automatically skip non-music segments.
   */
  public async setSponsorBlock(categories: string[]): Promise<void> {
    this.sponsorBlockCategories = [...categories];
    const sponsorBlockProvider = (this.manager as any).sponsorBlock;
    if (sponsorBlockProvider) {
      await sponsorBlockProvider.setCategories(this, categories);
    }
  }

  /**
   * NodeLink Native Feature: Mixes auxiliary audio streams into this player.
   */
  public async mix(channels: Array<{ identifier: string; volume?: number }>): Promise<unknown> {
    if (!this.node.isNodeLink) {
      throw new Error(
        `EchoLink Player [${this.guildId}]: Audio mixing is a native NodeLink capability not supported by Lavalink nodes.`,
      );
    }

    if (!this.node.sessionId) {
      throw new Error(`EchoLink Player [${this.guildId}]: Node has no active session.`);
    }

    const res = await (this.node as any).rest.request(
      `/sessions/${this.node.sessionId}/players/${this.guildId}/mix`,
      {
        method: "POST",
        body: JSON.stringify({ channels }),
      },
    );

    return res.data;
  }

  /**
   * Completely destroys this player, clearing remote resources and disconnecting voice.
   * Preserves the original destruction reason across disconnect and notification dispatches.
   */
  public async destroy(reason?: PlayerDestroyReason): Promise<void> {
    if (this.state === "DESTROYED") return;

    const effectiveReason: PlayerDestroyReason =
      reason ?? (this._lastDisconnectReason !== "unknown" ? this._lastDisconnectReason : "manual");

    this.state = "DESTROYED";
    this.playing = false;
    this.connected = false;
    this.cancelIdleTimer();
    this.cancelEmptyTimer();

    await this.disconnect(effectiveReason as PlayerDisconnectReason).catch(() => {});

    if (this.node.sessionId) {
      await (this.node as any).rest
        ?.destroyPlayer(this.node.sessionId, this.guildId)
        .catch(() => {});
    }

    (this.manager as any).players?.delete(this.guildId);

    const payload: PlayerDestroyPayload = {
      ...this.buildContextPayload(effectiveReason !== "manual"),
      reason: effectiveReason,
      message: buildEventMessage("playerDestroy", { reason: effectiveReason }),
    };

    (this.manager as any).emit?.("playerDestroy", this, effectiveReason, payload);
  }
}
