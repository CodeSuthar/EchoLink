/**
 * EchoLink - Player
 *
 * Primary audio controller for a Discord guild.
 * Coordinates audio playback, queue progression, voice updates, DSP audio filters,
 * failover migration, and bidirectional feature extensions (Lyrics, SponsorBlock, Mix).
 */

import { AudioMixer } from "../modules/AudioMixer.ts";
import type { LyricsResult, LyricsSubscribeOptions } from "../providers/LyricsProvider.ts";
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
  type CrossfadeCurve,
  type CrossfadeMode,
  type CrossfadeOptions,
  type CrossfadeState,
  DEFAULT_PLAYER_LIFECYCLE_OPTIONS,
  type EffectExecutionMode,
  type EffectRuntimePhase,
  type FairPlayOptions,
  type PlayerCreateOptions,
  type PlayerEffectsState,
  type PlayerLifecycleOptions,
  type TapeCurve,
  type TapeDirectionState,
  type TapeEffectOptions,
  type TapeEffectType,
  type TapeOptions,
  type TapeTriggers,
} from "../typings/options.ts";
import type {
  ChapterItem,
  MixLayer,
  SponsorBlockConfig,
  SponsorBlockSegment,
  SponsorBlockState,
} from "../typings/protocol.ts";
import {
  type FairPlayContext,
  defaultGetRequesterId,
  distributeFairPlay,
} from "../utils/FairPlay.ts";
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
  audioTrackId?: string;
  language?: string;
  loudnessNormalizer?: boolean;
  ducking?: boolean;
}

interface InternalCrossfadeConfig {
  enabled: boolean;
  duration: number;
  curve: CrossfadeCurve;
  mode: CrossfadeMode;
  minBufferMs: number;
  bufferMs: number;
}

interface InternalTapeDirectionConfig {
  enabled: boolean;
  duration: number;
  curve: TapeCurve;
  type: TapeEffectType;
  triggers: Required<TapeTriggers>;
}

const VALID_CROSSFADE_CURVES = new Set<CrossfadeCurve>([
  "linear",
  "sine",
  "sinusoidal",
  "scurve",
  "s-curve",
  "exponential",
  "logarithmic",
]);

const VALID_TAPE_CURVES = new Set<TapeCurve>([
  "linear",
  "exponential",
  "sinusoidal",
  "scurve",
  "s-curve",
  "quadratic",
]);

const VALID_CROSSFADE_MODES = new Set<CrossfadeMode>(["preload", "stream", "smart"]);
const VALID_TAPE_TYPES = new Set<TapeEffectType>(["tape", "volume", "both", "scratch"]);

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
  public readonly mixer: AudioMixer;
  public readonly guildId: string;

  public get current(): ITrack | null {
    return this.queue.current;
  }

  public get previous(): ITrack[] {
    return this.queue.previous;
  }

  public get repeatMode(): RepeatMode {
    return this.queue.repeatMode;
  }

  public get loop(): RepeatMode {
    return this.queue.repeatMode;
  }

  public get data(): Record<string, unknown> {
    return this.customData;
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
  public loudnessNormalizer?: boolean;
  public ducking?: boolean;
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

  // Audio effects (Crossfade, Tape Up, Tape Down) state
  private _crossfadeConfig: InternalCrossfadeConfig = {
    enabled: false,
    duration: 5000,
    curve: "sinusoidal",
    mode: "preload",
    minBufferMs: 250,
    bufferMs: 0,
  };
  private _tapeUpConfig: InternalTapeDirectionConfig = {
    enabled: false,
    duration: 500,
    curve: "sinusoidal",
    type: "tape",
    triggers: {
      pause: false,
      resume: true,
      trackStart: false,
      trackEnd: false,
      trackStop: false,
      seek: false,
    },
  };
  private _tapeDownConfig: InternalTapeDirectionConfig = {
    enabled: false,
    duration: 500,
    curve: "sinusoidal",
    type: "tape",
    triggers: {
      pause: true,
      resume: false,
      trackStart: false,
      trackEnd: false,
      trackStop: false,
      seek: false,
    },
  };
  private _effectPhase: EffectRuntimePhase = "idle";
  private _effectLastError: string | null = null;
  private _effectLastWarning: string | null = null;
  private _effectsDirty = false;
  private _syncedEffectsSessionKey: string | null = null;
  private _effectsSyncChain: Promise<void> = Promise.resolve();
  private _preloadedNextTrack: ITrack | null = null;
  private _preloadedNextTrackKey: string | null = null;
  private _queueSyncScheduled = false;

  // Lavalink fallback runtime state
  private _baseVolume = 100;
  private _currentNodeVolume = 100;
  private _fallbackFadeTimer: NodeJS.Timeout | null = null;
  private _fallbackFadeMeta: {
    direction: "in" | "out";
    fromVol: number;
    toVol: number;
    durationMs: number;
    curve: CrossfadeCurve;
    step: number;
    totalSteps: number;
    stepIntervalMs: number;
  } | null = null;
  private _fadedOutForTrackKey: string | null = null;
  private _shouldFadeInNext = false;
  private _tapeRampGeneration = 0;
  private _tapeRampedDown = false;
  private _tapeBaselineTimescale: Record<string, unknown> | null | undefined = undefined;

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
   * Accepts an explicit human listener count, per-call `{ includeBots }`, or queries the
   * attached gateway adapter / internal raw gateway voice state cache cleanly without a client reference.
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
      const adapterCount = (
        this.manager as {
          getAdapterChannelOccupancy?: (
            guildId: string,
            channelId: string,
            includeBots: boolean,
          ) => number | null;
        }
      ).getAdapterChannelOccupancy?.(this.guildId, this.voiceChannelId ?? "", includeBots);

      if (typeof adapterCount === "number") {
        count = adapterCount;
      } else if (this.voiceChannelId) {
        const botId = (this.manager as { clientId?: string | null }).clientId;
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
    this.node = node as TNode;
    this.guildId = options.guildId;
    this.voiceChannelId = options.voiceChannelId ?? null;
    this.textChannelId = options.textChannelId ?? null;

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

    this.volume = typeof options.volume === "number" ? options.volume : 100;
    this._baseVolume = this.volume;
    this._currentNodeVolume = this.volume;
    this.loudnessNormalizer = options.loudnessNormalizer;
    this.ducking = options.ducking;
    if (options.data && typeof options.data === "object") {
      Object.assign(this.customData, options.data);
    }

    const mgrOpts = (manager as any).options;
    const initCrossfade = options.crossfade ?? mgrOpts?.crossfade;
    if (initCrossfade !== undefined) {
      this._applyCrossfadeConfig(initCrossfade);
      if (this._crossfadeConfig.enabled) this._effectsDirty = true;
    }
    const initTape = options.tape ?? mgrOpts?.tape;
    if (initTape !== undefined) {
      this._applyTapeConfig(initTape);
      if (this._tapeUpConfig.enabled || this._tapeDownConfig.enabled) this._effectsDirty = true;
    }
    const initTapeUp = options.tapeUp ?? mgrOpts?.tapeUp;
    if (initTapeUp !== undefined) {
      this._applyTapeDirectionConfig("up", initTapeUp);
      if (this._tapeUpConfig.enabled) this._effectsDirty = true;
    }
    const initTapeDown = options.tapeDown ?? mgrOpts?.tapeDown;
    if (initTapeDown !== undefined) {
      this._applyTapeDirectionConfig("down", initTapeDown);
      if (this._tapeDownConfig.enabled) this._effectsDirty = true;
    }

    const structures = mgrOpts?.structures;
    const CustomQueue = structures?.Queue;
    const CustomFilters = structures?.Filters;

    this.voice = new Voice(this);
    this.mixer = new AudioMixer(this);

    this.filters = (customFilters ??
      (CustomFilters ? new CustomFilters(this) : new Filters(this))) as TFilters;
    if ((this.filters as any).player !== this) {
      (this.filters as any).player = this;
    }

    this.queue = (customQueue ??
      (CustomQueue
        ? new CustomQueue(this, mgrOpts?.queueOptions)
        : new Queue(this, mgrOpts?.queueOptions))) as TQueue;
    if ((this.queue as any).player !== this) {
      (this.queue as any).player = this;
    }

    if (options.fairPlay) {
      this.fairPlay = true;
      if (options.fairPlayOptions) {
        this.fairPlayOptions = { ...this.fairPlayOptions, ...options.fairPlayOptions };
      }
    }
  }

  /**
   * Connects to a Discord voice channel by dispatching an OP 4 gateway payload through `send`.
   */
  public async connect(options?: {
    voiceChannelId?: string;
    selfDeaf?: boolean;
    selfMute?: boolean;
  }): Promise<this> {
    if (options?.voiceChannelId) {
      if (this.voiceChannelId && this.voiceChannelId !== options.voiceChannelId) {
        this.voiceChannelMembers.clear();
        this.cancelEmptyTimer();
        this.isEmpty = false;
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

    // Seed initial channel occupancy from manager's GUILD_CREATE voice_states cache if present
    (this.manager as { _seedPlayerOccupancy?: (p: Player) => void })._seedPlayerOccupancy?.(
      this as any,
    );

    const mgr = this.manager as {
      sendToShard?: (guildId: string, payload: unknown) => void;
      options?: { send?: (guildId: string, payload: unknown) => void };
    };
    const sender = mgr.options?.send ?? mgr.sendToShard;
    if (typeof sender !== "function") {
      throw new Error(
        `EchoLink Player [${this.guildId}]: No \`send\` callback or gateway connector is configured on EchoLink.`,
      );
    }

    sender.call(this.manager, this.guildId, {
      op: 4,
      d: {
        guild_id: this.guildId,
        channel_id: this.voiceChannelId,
        self_mute: this.selfMute,
        self_deaf: this.selfDeaf,
      },
    });

    this.updateVoiceChannelOccupancy().catch(() => {});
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
   * Disconnects from the Discord voice channel and clears audio node voice credentials.
   */
  public async disconnect(reason: PlayerDisconnectReason = "manual"): Promise<this> {
    this._lastDisconnectReason = reason;
    this.connected = false;
    this.state = "DISCONNECTED";
    this.voiceChannelId = null;
    this.voiceChannelMembers.clear();
    this.isEmpty = false;
    this.pausedByEmpty = false;
    this.voice.reset(false);
    this.cancelIdleTimer();
    this.cancelEmptyTimer();

    const mgr = this.manager as {
      sendToShard?: (guildId: string, payload: unknown) => void;
      options?: { send?: (guildId: string, payload: unknown) => void };
    };
    const sender = mgr.options?.send ?? mgr.sendToShard;
    if (typeof sender === "function") {
      sender.call(this.manager, this.guildId, {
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

    this._cancelFallbackFade();
    this._tapeRampGeneration++;
    this._preloadedNextTrack = null;
    this._preloadedNextTrackKey = null;

    if (this._isNodeLinkBackend()) {
      await this._enqueueEffectsSync(false).catch(() => {});
    }

    const trackPayload: Record<string, unknown> = {
      encoded: this.queue.current.encoded,
      userData: this.queue.current.userData ?? {},
    };
    if (options?.audioTrackId) trackPayload.audioTrackId = options.audioTrackId;
    if (options?.language) trackPayload.language = options.language;

    const payload: Record<string, unknown> = {
      track: trackPayload,
    };

    const effectiveLoudness = options?.loudnessNormalizer ?? this.loudnessNormalizer;
    if (effectiveLoudness !== undefined && this._isNodeLinkBackend()) {
      payload.loudnessNormalizer = effectiveLoudness;
    }
    const effectiveDucking = options?.ducking ?? this.ducking;
    if (effectiveDucking !== undefined && this._isNodeLinkBackend()) {
      payload.ducking = effectiveDucking;
    }

    if (typeof options?.startTime === "number") {
      payload.position = options.startTime;
    }
    if (typeof options?.endTime === "number") {
      payload.endTime = options.endTime;
    }
    if (typeof options?.volume === "number") {
      this.volume = options.volume;
      this._baseVolume = options.volume;
      this._currentNodeVolume = options.volume;
      payload.volume = options.volume;
    } else if (!this._isNodeLinkBackend() && this._currentNodeVolume !== this._baseVolume) {
      // Restore node volume if a prior Lavalink fade-out was interrupted before play()
      if (!(this._crossfadeConfig.enabled && this._shouldFadeInNext)) {
        this._currentNodeVolume = this._baseVolume;
        payload.volume = this._baseVolume;
      }
    }
    if (!this._isNodeLinkBackend() && this._tapeRampedDown) {
      this._tapeRampedDown = false;
      this._tapeBaselineTimescale = undefined;
      payload.filters = this.filters.buildPayload();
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

    if (this._isNodeLinkBackend()) {
      if (this._effectsDirty || !this._isEffectsSyncedToCurrentSession()) {
        await this._enqueueEffectsSync(false).catch(() => {});
      }
      await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, {
        paused: pause,
      });
    } else if (pause) {
      this._pauseFallbackFade();
      const canTapeDown =
        this._tapeDownConfig.enabled &&
        this._tapeDownConfig.triggers.pause &&
        !this.paused &&
        this.playing &&
        Boolean(this.queue.current);

      if (canTapeDown) {
        await this._runLavalinkTapeRamp(
          "down",
          this._tapeDownConfig.duration,
          this._tapeDownConfig.curve,
        );
      }

      await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, {
        paused: true,
      });
    } else {
      this._tapeRampGeneration++;
      const canTapeUp =
        this._tapeUpConfig.enabled &&
        this._tapeUpConfig.triggers.resume &&
        Boolean(this.queue.current);

      if (canTapeUp) {
        await this._prepareLavalinkTapeUpStart();
        await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, {
          paused: false,
        });
        this._runLavalinkTapeRamp(
          "up",
          this._tapeUpConfig.duration,
          this._tapeUpConfig.curve,
        ).catch(() => {});
      } else {
        const patchPayload: Record<string, unknown> = { paused: false };
        if (this._tapeRampedDown) {
          this._tapeRampedDown = false;
          this._tapeBaselineTimescale = undefined;
          patchPayload.filters = this.filters.buildPayload();
        }
        await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, patchPayload);
      }
    }

    this.paused = pause;
    this.playing = !pause;

    if (!pause && !this._isNodeLinkBackend()) {
      this._resumeFallbackFade();
    }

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

    this._cancelFallbackFade();
    this._shouldFadeInNext = false;
    this._fadedOutForTrackKey = null;
    this._preloadedNextTrack = null;
    this._preloadedNextTrackKey = null;

    if (clearQueue) {
      this.queue.clear();
    }

    if (
      !this._isNodeLinkBackend() &&
      this._tapeDownConfig.enabled &&
      this._tapeDownConfig.triggers.trackStop &&
      this.playing &&
      !this.paused &&
      this.queue.current
    ) {
      await this._runLavalinkTapeRamp(
        "down",
        this._tapeDownConfig.duration,
        this._tapeDownConfig.curve,
      );
    } else {
      this._tapeRampGeneration++;
    }

    const stopPayload: Record<string, unknown> = {
      track: { encoded: null },
    };
    if (!this._isNodeLinkBackend() && this._currentNodeVolume !== this._baseVolume) {
      this._currentNodeVolume = this._baseVolume;
      stopPayload.volume = this._baseVolume;
    }
    if (!this._isNodeLinkBackend() && this._tapeRampedDown) {
      this._tapeRampedDown = false;
      this._tapeBaselineTimescale = undefined;
      stopPayload.filters = this.filters.buildPayload();
    }

    await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, stopPayload);

    this.playing = false;
    this.paused = false;
    this.position = 0;
    if (this.queue.current) {
      (this.queue.current as any).position = 0;
      this.queue.previous.push(this.queue.current);
      this.queue.current = null;
    }

    (this.manager as any).emit?.("playerStop", this);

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
      (this.manager as any).emit?.("playerSkip", this, oldTrack, next, position ?? 0);
      await this.play(next);
      return next;
    }

    if (this.autoPlay) {
      const prevTrack = currentTrack ?? this.queue.previous[0];
      if (prevTrack) {
        const success = await (this.manager as any).autoplay?.handleAutoplay(this, prevTrack);
        if (success && this.queue.current) {
          (this.manager as any).emit?.(
            "playerSkip",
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

    if (!this._isNodeLinkBackend()) {
      this._cancelFallbackFade();
      this._fadedOutForTrackKey = null;
      if (this._currentNodeVolume !== this._baseVolume) {
        this._currentNodeVolume = this._baseVolume;
        await this._sendRawVolume(this._baseVolume).catch(() => {});
      }
      this._tapeRampGeneration++;
      if (this._tapeUpConfig.enabled && this._tapeUpConfig.triggers.seek && this.queue.current) {
        await this._prepareLavalinkTapeUpStart();
      } else if (this._tapeRampedDown) {
        this._tapeRampedDown = false;
        this._tapeBaselineTimescale = undefined;
        await this.filters.commit().catch(() => {});
      }
    }

    await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, {
      position: target,
    });

    if (
      !this._isNodeLinkBackend() &&
      this._tapeUpConfig.enabled &&
      this._tapeUpConfig.triggers.seek &&
      this.queue.current
    ) {
      this._runLavalinkTapeRamp("up", this._tapeUpConfig.duration, this._tapeUpConfig.curve).catch(
        () => {},
      );
    }

    this.position = target;
    if (this.queue.current) {
      (this.queue.current as any).position = target;
    }
    (this.manager as any).emit?.("playerSeek", this, target);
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
    this._baseVolume = clamped;
    this._currentNodeVolume = clamped;
    this._cancelFallbackFade();

    await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, {
      volume: clamped,
    });

    this.volume = clamped;
    (this.manager as any).emit?.("volumeChange", this, oldVolume, clamped);
    return this;
  }

  /**
   * Updates queue repeat mode (off, track, queue) and emits canonical `queueRepeatChange`.
   */
  public setRepeatMode(mode: RepeatMode): this {
    const oldMode = this.queue.repeatMode;
    this.queue.setRepeatMode(mode);
    (this.manager as any).emit?.("queueRepeatChange", this, oldMode, this.queue.repeatMode);
    return this;
  }

  /**
   * Shuffles upcoming tracks in the queue and emits canonical `playerShuffle`.
   */
  public shuffle(): this {
    const oldQueue = [...this.queue.tracks];
    this.queue.shuffle();
    (this.manager as any).emit?.("playerShuffle", this, oldQueue, this.queue.tracks);
    return this;
  }

  /**
   * Sets the voice channel ID for this player.
   */
  public setVoiceChannelId(channelId: string): this {
    const old = this.voiceChannelId;
    this.voiceChannelId = channelId;
    if (old !== channelId) {
      this.voiceChannelMembers.clear();
      this.cancelEmptyTimer();
      this.isEmpty = false;
      if (channelId) {
        this.lastVoiceChannelId = channelId;
        (this.manager as any)._seedPlayerOccupancy?.(this);
      }
    }
    this.updateVoiceChannelOccupancy().catch(() => {});
    return this;
  }

  /**
   * Sets the text channel ID for this player.
   */
  public setTextChannelId(channelId: string): this {
    this.textChannelId = channelId;
    return this;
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
    return this;
  }

  public setAutoplay(enable = true): this {
    return this.setAutoPlay(enable);
  }

  public get autoplay(): boolean {
    return this.autoPlay;
  }

  public set autoplay(enable: boolean) {
    this.setAutoPlay(enable);
  }

  /** Attaches arbitrary metadata onto this player. */
  public set(key: string, value: unknown): this {
    this.customData[key] = value;
    return this;
  }

  /** Retrieves metadata stored on this player. */
  public get<T = unknown>(key: string): T | undefined {
    return this.customData[key] as T | undefined;
  }

  /** Removes a metadata key stored on this player. */
  public delete(key: string): boolean {
    if (key in this.customData) {
      delete this.customData[key];
      return true;
    }
    return false;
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

    this._onFiltersCommitted();
    const targetFilters = filters ?? this.filters;
    const payload = targetFilters.buildPayload();

    await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, {
      filters: payload,
    });

    (this.manager as any).emit("filtersUpdate", this, targetFilters);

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
    this._cancelFallbackFade();
    this._tapeRampGeneration++;
    this._tapeRampedDown = false;
    this._tapeBaselineTimescale = undefined;
    this._preloadedNextTrack = null;
    this._preloadedNextTrackKey = null;
    this._syncedEffectsSessionKey = null;

    const targetIsNodeLink = Boolean(
      (targetNode as any).isNodeLink ||
        (targetNode as any).capabilities?.isNodeLink ||
        (targetNode as any).capabilities?.has?.("fading:native"),
    );

    if (
      targetIsNodeLink &&
      (this._crossfadeConfig.enabled || this._tapeUpConfig.enabled || this._tapeDownConfig.enabled)
    ) {
      await (targetNode as any).rest
        .updatePlayer(targetNode.sessionId, this.guildId, {
          crossfade: this._buildNodeLinkCrossfadePayload(),
          fading: this._buildNodeLinkFadingPayload(),
        })
        .catch(() => {});
    }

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
        volume: this._baseVolume,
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
      this._currentNodeVolume = this._baseVolume;
    }

    // Clean up player on previous node if responsive
    if (oldNode.connected && oldNode.sessionId) {
      await (oldNode as any).rest.destroyPlayer(oldNode.sessionId, this.guildId).catch(() => {});
    }

    this.node = targetNode as TNode;
    if (targetIsNodeLink) {
      this._syncedEffectsSessionKey = `${targetNode.identifier}:${targetNode.sessionId}`;
      this._effectsDirty = false;
      if (this._crossfadeConfig.enabled && this.queue.current) {
        await this._enqueueNextTrackSync(true).catch(() => {});
      }
    }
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
  public async subscribeLyrics(options?: LyricsSubscribeOptions): Promise<boolean> {
    const lyricsProvider = (this.manager as any).lyrics;
    if (!lyricsProvider?.subscribe) return false;
    return Boolean(
      await lyricsProvider.subscribe(this, this.queue.current, options?.onLine, options),
    );
  }

  /**
   * Unsubscribes from live synchronized lyrics updates.
   */
  public async unsubscribeLyrics(): Promise<void> {
    const lyricsProvider = (this.manager as any).lyrics;
    if (lyricsProvider?.unsubscribe) {
      await lyricsProvider.unsubscribe(this);
    }
  }

  /**
   * Fetches chapters for the current or provided track (`GET /v4/loadchapters` on NodeLink).
   */
  public async loadChapters(track?: ITrack | string): Promise<ChapterItem[]> {
    const target = track ?? this.queue.current;
    if (!target) return [];
    const nodeAny = this.node as unknown as {
      isNodeLink?: boolean;
      loadChapters?: (t: ITrack | string) => Promise<ChapterItem[]>;
    };
    if (!nodeAny?.isNodeLink || typeof nodeAny.loadChapters !== "function") {
      throw new Error(
        `EchoLink Player [${this.guildId}]: Chapters lookup requires a NodeLink node.`,
      );
    }
    return nodeAny.loadChapters(target);
  }

  /**
   * Configures SponsorBlock categories and skipping options.
   */
  public async setSponsorBlock(
    categoriesOrConfig: string[] | SponsorBlockConfig,
  ): Promise<SponsorBlockState | null> {
    this.sponsorBlockCategories = Array.isArray(categoriesOrConfig)
      ? [...categoriesOrConfig]
      : [...(categoriesOrConfig.categories ?? [])];
    const sponsorBlockProvider = (this.manager as any).sponsorBlock;
    if (sponsorBlockProvider) {
      return sponsorBlockProvider.setCategories(this, categoriesOrConfig);
    }
    return null;
  }

  /**
   * Retrieves SponsorBlock state (`GET .../sponsorblock` on NodeLink).
   */
  public async getSponsorBlock(): Promise<SponsorBlockState | null> {
    const sponsorBlockProvider = (this.manager as any).sponsorBlock;
    return sponsorBlockProvider ? sponsorBlockProvider.getState(this) : null;
  }

  /**
   * Overrides SponsorBlock segments (`POST .../sponsorblock` on NodeLink).
   */
  public async setSponsorBlockSegments(
    segments: SponsorBlockSegment[],
  ): Promise<SponsorBlockState | null> {
    const sponsorBlockProvider = (this.manager as any).sponsorBlock;
    return sponsorBlockProvider ? sponsorBlockProvider.setSegments(this, segments) : null;
  }

  /**
   * Clears SponsorBlock segments (`DELETE .../sponsorblock` on NodeLink).
   */
  public async clearSponsorBlock(): Promise<void> {
    this.sponsorBlockCategories = [];
    const sponsorBlockProvider = (this.manager as any).sponsorBlock;
    if (sponsorBlockProvider?.clearRemote) {
      await sponsorBlockProvider.clearRemote(this);
    }
  }

  /**
   * Enables or disables NodeLink loudness normalizer on this player.
   */
  public async setLoudnessNormalizer(enabled: boolean): Promise<this> {
    if (!this._isNodeLinkBackend()) {
      throw new Error(
        `EchoLink Player [${this.guildId}]: Loudness normalizer is a NodeLink-native feature.`,
      );
    }
    this.loudnessNormalizer = Boolean(enabled);
    if (this.node.sessionId) {
      await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, {
        loudnessNormalizer: this.loudnessNormalizer,
      });
    }
    return this;
  }

  /**
   * Enables or disables NodeLink auto-ducking on this player.
   */
  public async setDucking(enabled: boolean): Promise<this> {
    if (!this._isNodeLinkBackend()) {
      throw new Error(
        `EchoLink Player [${this.guildId}]: Auto-ducking is a NodeLink-native feature.`,
      );
    }
    this.ducking = Boolean(enabled);
    if (this.node.sessionId) {
      await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, {
        ducking: this.ducking,
      });
    }
    return this;
  }

  /**
   * NodeLink Native Feature: Adds an overlaid audio mix layer onto this player.
   */
  public async addMix(
    track: ITrack | string,
    options?: { volume?: number; userData?: Record<string, unknown> },
  ): Promise<MixLayer> {
    return this.mixer.add(track, options);
  }

  /** NodeLink Native Feature: Lists active mix layers. */
  public async getMixes(): Promise<MixLayer[]> {
    return this.mixer.list();
  }

  /** NodeLink Native Feature: Updates a mix layer's volume (`0.0` - `1.0`). */
  public async updateMixVolume(mixId: string, volume: number): Promise<this> {
    await this.mixer.setVolume(mixId, volume);
    return this;
  }

  /** NodeLink Native Feature: Removes a mix layer by ID. */
  public async removeMix(mixId: string): Promise<this> {
    await this.mixer.remove(mixId);
    return this;
  }

  /**
   * Destroys this player, clearing remote resources, VoiceReceiver, and disconnecting voice.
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
    this._cleanupEffectsState();

    await this.disconnect(effectiveReason as PlayerDisconnectReason).catch(() => {});
    this.voice.reset(true);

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

  // ==========================================
  // AUDIO EFFECTS (CROSSFADE, TAPE UP & TAPE DOWN)
  // ==========================================

  /**
   * Current Crossfade configuration and runtime execution status.
   */
  public get crossfade(): CrossfadeState {
    const isNodeLink = this._isNodeLinkBackend();
    const executionMode: EffectExecutionMode = !this._crossfadeConfig.enabled
      ? "disabled"
      : isNodeLink
        ? "native"
        : "fallback";
    return {
      ...this._crossfadeConfig,
      supportedNatively: isNodeLink,
      executionMode,
      preloadedTrack: this._preloadedNextTrack,
    };
  }

  /**
   * Current Tape Up configuration and runtime execution status.
   */
  public get tapeUp(): TapeDirectionState {
    const isNodeLink = this._isNodeLinkBackend();
    const executionMode: EffectExecutionMode = !this._tapeUpConfig.enabled
      ? "disabled"
      : isNodeLink
        ? "native"
        : "fallback";
    return {
      ...this._tapeUpConfig,
      triggers: { ...this._tapeUpConfig.triggers },
      supportedNatively: isNodeLink,
      executionMode,
    };
  }

  /**
   * Current Tape Down configuration and runtime execution status.
   */
  public get tapeDown(): TapeDirectionState {
    const isNodeLink = this._isNodeLinkBackend();
    const executionMode: EffectExecutionMode = !this._tapeDownConfig.enabled
      ? "disabled"
      : isNodeLink
        ? "native"
        : "fallback";
    return {
      ...this._tapeDownConfig,
      triggers: { ...this._tapeDownConfig.triggers },
      supportedNatively: isNodeLink,
      executionMode,
    };
  }

  /**
   * Returns a complete snapshot of Crossfade, Tape Up, Tape Down, backend capabilities, and limitations.
   */
  public getEffectsState(): PlayerEffectsState {
    const isNodeLink = this._isNodeLinkBackend();
    const limitations: string[] = [];

    if (isNodeLink) {
      if (this._crossfadeConfig.enabled) {
        if (this.queue.current?.info?.isStream) {
          limitations.push(
            "Current track is a live stream without finite duration; Crossfade cannot overlap from a live stream.",
          );
        }
        if (
          this._crossfadeConfig.curve === "scurve" ||
          this._crossfadeConfig.curve === "s-curve" ||
          this._crossfadeConfig.curve === "exponential" ||
          this._crossfadeConfig.curve === "logarithmic"
        ) {
          limitations.push(
            `NodeLink's REST crossfade validator normalizes "${this._crossfadeConfig.curve}" to "sinusoidal".`,
          );
        }
      }
    } else {
      if (this._crossfadeConfig.enabled) {
        limitations.push(
          "Standard Lavalink does not support dual-stream audio mixing or nextTrack preloading; Crossfade uses a sequential volume fade-out and fade-in fallback.",
        );
        if (this.queue.current?.info?.isStream) {
          limitations.push(
            "Current track is a live stream without finite duration; pre-end Crossfade fade-out is skipped.",
          );
        }
      }
      if (this._tapeUpConfig.enabled || this._tapeDownConfig.enabled) {
        limitations.push(
          "Standard Lavalink does not support NodeLink's native TapeTransformer; Tape Up/Down uses stepped timescale filter updates subject to REST and audio buffer latency.",
        );
      }
    }

    return {
      backend: isNodeLink ? "nodelink" : "lavalink",
      phase: this._effectPhase,
      crossfade: this.crossfade,
      tapeUp: this.tapeUp,
      tapeDown: this.tapeDown,
      limitations,
      lastError: this._effectLastError,
      lastWarning: this._effectLastWarning,
    };
  }

  /**
   * Configures and optionally enables/disables Crossfade transitions.
   * Uses native overlapping PCM mixing on NodeLink and sequential volume fallback on Lavalink.
   */
  public async setCrossfade(options: CrossfadeOptions | boolean = true): Promise<this> {
    this._applyCrossfadeConfig(options);
    this._effectsDirty = true;
    this._effectLastError = null;
    this._effectLastWarning = null;

    if (!this._crossfadeConfig.enabled) {
      this._cancelFallbackFade();
      this._shouldFadeInNext = false;
      this._fadedOutForTrackKey = null;
      if (
        this._effectPhase === "crossfading" ||
        this._effectPhase === "fading-in" ||
        this._effectPhase === "fading-out"
      ) {
        this._effectPhase = "idle";
      }
      if (!this._isNodeLinkBackend() && this._currentNodeVolume !== this._baseVolume) {
        await this._sendRawVolume(this._baseVolume).catch(() => {});
      }
    } else if (this.queue.current?.info?.isStream) {
      this._effectLastWarning =
        "Current track is a live stream without finite duration; Crossfade is deferred until a finite track plays.";
    }

    if (this._isNodeLinkBackend() && this.node?.sessionId && this.state !== "DESTROYED") {
      await this._enqueueEffectsSync(true);
      await this._enqueueNextTrackSync(true);
    }

    this._emitEffectsUpdate();
    return this;
  }

  /**
   * Enables Crossfade transitions with optional configuration.
   */
  public async enableCrossfade(options: Omit<CrossfadeOptions, "enabled"> = {}): Promise<this> {
    return this.setCrossfade({ ...options, enabled: true });
  }

  /**
   * Disables Crossfade transitions while preserving configured parameters.
   */
  public async disableCrossfade(): Promise<this> {
    return this.setCrossfade({ enabled: false });
  }

  /**
   * Configures and optionally enables/disables the Tape Up (spin-up) effect.
   */
  public async setTapeUp(options: TapeEffectOptions | boolean = true): Promise<this> {
    this._applyTapeDirectionConfig("up", options);
    this._effectsDirty = true;
    this._effectLastError = null;

    if (!this._tapeUpConfig.enabled && this._effectPhase === "tape-up") {
      this._tapeRampGeneration++;
      this._effectPhase = "idle";
    }

    if (this._isNodeLinkBackend() && this.node?.sessionId && this.state !== "DESTROYED") {
      await this._enqueueEffectsSync(true);
    }

    this._emitEffectsUpdate();
    return this;
  }

  /**
   * Enables the Tape Up effect with optional configuration.
   */
  public async enableTapeUp(options: Omit<TapeEffectOptions, "enabled"> = {}): Promise<this> {
    return this.setTapeUp({ ...options, enabled: true });
  }

  /**
   * Disables the Tape Up effect while preserving configured parameters.
   */
  public async disableTapeUp(): Promise<this> {
    return this.setTapeUp({ enabled: false });
  }

  /**
   * Configures and optionally enables/disables the Tape Down (spin-down) effect.
   */
  public async setTapeDown(options: TapeEffectOptions | boolean = true): Promise<this> {
    this._applyTapeDirectionConfig("down", options);
    this._effectsDirty = true;
    this._effectLastError = null;

    if (!this._tapeDownConfig.enabled) {
      if (this._effectPhase === "tape-down") {
        this._tapeRampGeneration++;
        this._effectPhase = "idle";
      }
      if (!this._isNodeLinkBackend() && this._tapeRampedDown && this.node?.sessionId) {
        this._tapeRampedDown = false;
        this._tapeBaselineTimescale = undefined;
        await this.filters.commit().catch(() => {});
      }
    }

    if (this._isNodeLinkBackend() && this.node?.sessionId && this.state !== "DESTROYED") {
      await this._enqueueEffectsSync(true);
    }

    this._emitEffectsUpdate();
    return this;
  }

  /**
   * Enables the Tape Down effect with optional configuration.
   */
  public async enableTapeDown(options: Omit<TapeEffectOptions, "enabled"> = {}): Promise<this> {
    return this.setTapeDown({ ...options, enabled: true });
  }

  /**
   * Disables the Tape Down effect while preserving configured parameters.
   */
  public async disableTapeDown(): Promise<this> {
    return this.setTapeDown({ enabled: false });
  }

  /**
   * Configures both Tape Up and Tape Down together in a single call.
   */
  public async setTape(options: TapeOptions | boolean = true): Promise<this> {
    this._applyTapeConfig(options);
    this._effectsDirty = true;
    this._effectLastError = null;

    if (
      !this._tapeUpConfig.enabled &&
      !this._tapeDownConfig.enabled &&
      !this._isNodeLinkBackend() &&
      this._tapeRampedDown &&
      this.node?.sessionId
    ) {
      this._tapeRampGeneration++;
      this._tapeRampedDown = false;
      this._tapeBaselineTimescale = undefined;
      if (this._effectPhase === "tape-up" || this._effectPhase === "tape-down") {
        this._effectPhase = "idle";
      }
      await this.filters.commit().catch(() => {});
    }

    if (this._isNodeLinkBackend() && this.node?.sessionId && this.state !== "DESTROYED") {
      await this._enqueueEffectsSync(true);
    }

    this._emitEffectsUpdate();
    return this;
  }

  // ==========================================
  // INTERNAL EFFECT ENGINE & NODE SYNC HOOKS
  // ==========================================

  private _isNodeLinkBackend(): boolean {
    const nodeAny = this.node as any;
    return Boolean(
      nodeAny?.isNodeLink ||
        nodeAny?.capabilities?.isNodeLink ||
        nodeAny?.capabilities?.has?.("fading:native") ||
        nodeAny?.capabilities?.has?.("crossfade:native"),
    );
  }

  private _isEffectsSyncedToCurrentSession(): boolean {
    if (!this.node?.sessionId) return false;
    return this._syncedEffectsSessionKey === `${this.node.identifier}:${this.node.sessionId}`;
  }

  private _applyCrossfadeConfig(input: CrossfadeOptions | boolean): void {
    if (typeof input === "boolean") {
      this._crossfadeConfig.enabled = input;
      return;
    }
    if (!input || typeof input !== "object") return;
    if (typeof input.enabled === "boolean") {
      this._crossfadeConfig.enabled = input.enabled;
    }
    if (typeof input.duration === "number" && Number.isFinite(input.duration)) {
      this._crossfadeConfig.duration = Math.max(0, Math.min(30000, Math.round(input.duration)));
    }
    if (input.curve && VALID_CROSSFADE_CURVES.has(input.curve)) {
      this._crossfadeConfig.curve = input.curve;
    }
    if (input.mode && VALID_CROSSFADE_MODES.has(input.mode)) {
      this._crossfadeConfig.mode = input.mode;
    }
    if (typeof input.minBufferMs === "number" && Number.isFinite(input.minBufferMs)) {
      this._crossfadeConfig.minBufferMs = Math.max(
        20,
        Math.min(30000, Math.round(input.minBufferMs)),
      );
    }
    if (typeof input.bufferMs === "number" && Number.isFinite(input.bufferMs)) {
      this._crossfadeConfig.bufferMs = Math.max(0, Math.min(30000, Math.round(input.bufferMs)));
    }
  }

  private _applyTapeDirectionConfig(
    direction: "up" | "down",
    input: TapeEffectOptions | boolean,
  ): void {
    const target = direction === "up" ? this._tapeUpConfig : this._tapeDownConfig;
    if (typeof input === "boolean") {
      target.enabled = input;
      return;
    }
    if (!input || typeof input !== "object") return;
    if (typeof input.enabled === "boolean") {
      target.enabled = input.enabled;
    }
    if (typeof input.duration === "number" && Number.isFinite(input.duration)) {
      target.duration = Math.max(0, Math.min(10000, Math.round(input.duration)));
    }
    if (input.curve && VALID_TAPE_CURVES.has(input.curve)) {
      target.curve = input.curve;
    }
    if (input.type && VALID_TAPE_TYPES.has(input.type)) {
      target.type = input.type;
    }
    if (typeof input.onPause === "boolean") target.triggers.pause = input.onPause;
    if (typeof input.onResume === "boolean") target.triggers.resume = input.onResume;
    if (typeof input.onTrackStart === "boolean") target.triggers.trackStart = input.onTrackStart;
    if (typeof input.onTrackEnd === "boolean") target.triggers.trackEnd = input.onTrackEnd;
    if (typeof input.onTrackStop === "boolean") target.triggers.trackStop = input.onTrackStop;
    if (typeof input.onSeek === "boolean") target.triggers.seek = input.onSeek;
  }

  private _applyTapeConfig(input: TapeOptions | boolean): void {
    if (typeof input === "boolean") {
      this._tapeUpConfig.enabled = input;
      this._tapeDownConfig.enabled = input;
      return;
    }
    if (!input || typeof input !== "object") return;

    const shared: TapeEffectOptions = {};
    if (typeof input.enabled === "boolean") shared.enabled = input.enabled;
    if (typeof input.duration === "number") shared.duration = input.duration;
    if (input.curve !== undefined) shared.curve = input.curve;
    if (input.type !== undefined) shared.type = input.type;

    if (Object.keys(shared).length > 0) {
      this._applyTapeDirectionConfig("up", shared);
      this._applyTapeDirectionConfig("down", shared);
    }
    if (input.tapeUp !== undefined) {
      this._applyTapeDirectionConfig("up", input.tapeUp);
    }
    if (input.tapeDown !== undefined) {
      this._applyTapeDirectionConfig("down", input.tapeDown);
    }
  }

  private _normalizeNodeLinkCrossfadeCurve(
    curve: CrossfadeCurve,
  ): "linear" | "sine" | "sinusoidal" {
    if (curve === "linear") return "linear";
    if (curve === "sine") return "sine";
    return "sinusoidal";
  }

  private _normalizeNodeLinkFadingCurve(curve: TapeCurve, type: TapeEffectType): string {
    if (type === "volume") {
      if (curve === "linear" || curve === "exponential") return curve;
      if (curve === "quadratic") return "exponential";
      return "s-curve";
    }
    if (curve === "linear") return "linear";
    if (curve === "exponential" || curve === "quadratic") return "exponential";
    return "sinusoidal";
  }

  private _buildNodeLinkCrossfadePayload(): Record<string, unknown> {
    return {
      enabled: this._crossfadeConfig.enabled,
      duration: this._crossfadeConfig.duration,
      curve: this._normalizeNodeLinkCrossfadeCurve(this._crossfadeConfig.curve),
      mode: this._crossfadeConfig.mode,
      minBufferMs: this._crossfadeConfig.minBufferMs,
      bufferMs: this._crossfadeConfig.bufferMs,
    };
  }

  private _buildNodeLinkFadingPayload(): Record<string, unknown> {
    const anyEnabled = this._tapeUpConfig.enabled || this._tapeDownConfig.enabled;
    if (!anyEnabled) {
      return { enabled: false };
    }

    const disabledSection = { duration: 0, curve: "linear", type: "tape" };
    const makeSection = (cfg: InternalTapeDirectionConfig) => ({
      duration: cfg.duration,
      curve: this._normalizeNodeLinkFadingCurve(cfg.curve, cfg.type),
      type: cfg.type,
    });

    const pauseSection =
      this._tapeDownConfig.enabled && this._tapeDownConfig.triggers.pause
        ? makeSection(this._tapeDownConfig)
        : disabledSection;

    let resumeSection = disabledSection;
    if (this._tapeUpConfig.enabled && this._tapeUpConfig.triggers.resume) {
      resumeSection = makeSection(this._tapeUpConfig);
    } else if (
      this._tapeDownConfig.enabled &&
      this._tapeDownConfig.triggers.pause &&
      (this._tapeDownConfig.type === "tape" || this._tapeDownConfig.type === "both")
    ) {
      // NodeLink TapeTransformer holds rate at 0.01 after pause ramp-down; a 1ms resume
      // ramp resets playback rate back to 1.0x immediately when Tape Up is disabled.
      resumeSection = { duration: 1, curve: "linear", type: this._tapeDownConfig.type };
    }

    const trackStartSection =
      this._tapeUpConfig.enabled && this._tapeUpConfig.triggers.trackStart
        ? makeSection(this._tapeUpConfig)
        : disabledSection;
    const trackEndSection =
      this._tapeDownConfig.enabled && this._tapeDownConfig.triggers.trackEnd
        ? makeSection(this._tapeDownConfig)
        : disabledSection;
    const trackStopSection =
      this._tapeDownConfig.enabled && this._tapeDownConfig.triggers.trackStop
        ? makeSection(this._tapeDownConfig)
        : disabledSection;
    const seekSection =
      this._tapeUpConfig.enabled && this._tapeUpConfig.triggers.seek
        ? makeSection(this._tapeUpConfig)
        : disabledSection;

    return {
      enabled: true,
      trackStart: trackStartSection,
      trackEnd: trackEndSection,
      trackStop: trackStopSection,
      seek: seekSection,
      pause: pauseSection,
      resume: resumeSection,
    };
  }

  private _enqueueEffectsSync(force: boolean): Promise<void> {
    this._effectsSyncChain = this._effectsSyncChain
      .then(() => this._syncEffectsToNode(force))
      .catch(() => {});
    return this._effectsSyncChain;
  }

  private async _syncEffectsToNode(force: boolean): Promise<void> {
    if (!this._isNodeLinkBackend() || !this.node?.sessionId || this.state === "DESTROYED") {
      return;
    }

    const sessionKey = `${this.node.identifier}:${this.node.sessionId}`;
    const anyEnabled =
      this._crossfadeConfig.enabled || this._tapeUpConfig.enabled || this._tapeDownConfig.enabled;

    if (
      !force &&
      !this._effectsDirty &&
      (this._syncedEffectsSessionKey === sessionKey || !anyEnabled)
    ) {
      return;
    }

    try {
      await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, {
        crossfade: this._buildNodeLinkCrossfadePayload(),
        fading: this._buildNodeLinkFadingPayload(),
      });
      this._syncedEffectsSessionKey = sessionKey;
      this._effectsDirty = false;
      this._effectLastError = null;
    } catch (err) {
      this._effectLastError = (err as Error)?.message || "Failed to sync effects to NodeLink.";
    }
  }

  private _resolveNextTrackForPreload(): ITrack | null {
    if (!this.queue.current || this.state === "DESTROYED") return null;
    if (this.queue.current.info?.isStream) return null;

    let candidate: ITrack | null = null;
    if (this.queue.repeatMode === "track") {
      candidate = this.queue.current;
    } else if (this.queue.tracks.length > 0) {
      candidate = this.queue.tracks[0] ?? null;
    } else if (this.queue.repeatMode === "queue") {
      candidate = this.queue.current;
    }

    if (!candidate || candidate.info?.isStream) return null;
    return candidate;
  }

  private _getTrackKey(track: ITrack | null | undefined): string | null {
    if (!track) return null;
    return `${track.encoded || ""}:${track.info?.identifier || ""}`;
  }

  private _enqueueNextTrackSync(force = false): Promise<void> {
    this._effectsSyncChain = this._effectsSyncChain
      .then(() => this._syncNextTrackToNode(force))
      .catch(() => {});
    return this._effectsSyncChain;
  }

  private async _syncNextTrackToNode(force: boolean): Promise<void> {
    if (!this._isNodeLinkBackend() || !this.node?.sessionId || this.state === "DESTROYED") {
      return;
    }

    if (!this._crossfadeConfig.enabled || !this.queue.current) {
      if (this._preloadedNextTrackKey !== null || force) {
        if (this._preloadedNextTrackKey !== null) {
          await (this.node as any).rest
            .updatePlayer(this.node.sessionId, this.guildId, { nextTrack: null })
            .catch(() => {});
        }
        this._preloadedNextTrack = null;
        this._preloadedNextTrackKey = null;
      }
      return;
    }

    let candidate = this._resolveNextTrackForPreload();
    if (candidate && !candidate.encoded && typeof (candidate as any).resolve === "function") {
      try {
        candidate = await (candidate as any).resolve(this.manager);
      } catch {
        candidate = null;
      }
      // Verify queue hasn't shifted away from this candidate while resolving
      const currentCandidate = this._resolveNextTrackForPreload();
      if (
        !currentCandidate ||
        !candidate ||
        currentCandidate.info?.identifier !== candidate.info?.identifier
      ) {
        candidate = currentCandidate;
      }
    }

    if (!candidate?.encoded) {
      if (this._preloadedNextTrackKey !== null) {
        await (this.node as any).rest
          .updatePlayer(this.node.sessionId, this.guildId, { nextTrack: null })
          .catch(() => {});
        this._preloadedNextTrack = null;
        this._preloadedNextTrackKey = null;
      }
      return;
    }

    const nextKey = this._getTrackKey(candidate);
    if (!force && nextKey === this._preloadedNextTrackKey) {
      return;
    }

    try {
      await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, {
        nextTrack: {
          encoded: candidate.encoded,
          userData: candidate.userData ?? {},
        },
      });
      this._preloadedNextTrack = candidate;
      this._preloadedNextTrackKey = nextKey;
      this._effectLastError = null;
    } catch (err) {
      this._effectLastError =
        (err as Error)?.message || "Failed to preload nextTrack for Crossfade.";
    }
  }

  /**
   * Internal hook called by Queue whenever queued tracks or repeatMode change.
   */
  public _onQueueChanged(): void {
    if (
      !this._isNodeLinkBackend() ||
      !this._crossfadeConfig.enabled ||
      !this.queue.current ||
      !this.node?.sessionId ||
      this.state === "DESTROYED"
    ) {
      return;
    }

    if (this._queueSyncScheduled) return;
    this._queueSyncScheduled = true;
    queueMicrotask(() => {
      this._queueSyncScheduled = false;
      if (
        this._isNodeLinkBackend() &&
        this._crossfadeConfig.enabled &&
        this.queue.current &&
        this.node?.sessionId &&
        this.state !== "DESTROYED"
      ) {
        this._enqueueNextTrackSync(false).catch(() => {});
      }
    });
  }

  /**
   * Internal hook called when Filters.commit() or Player.setFilters() updates node filters.
   */
  public _onFiltersCommitted(): void {
    if (!this._isNodeLinkBackend()) {
      this._tapeRampGeneration++;
      this._tapeRampedDown = false;
      this._tapeBaselineTimescale = undefined;
      if (this._effectPhase === "tape-up" || this._effectPhase === "tape-down") {
        this._effectPhase = "idle";
      }
    }
  }

  /**
   * Internal hook called by EchoLink when NodeLink promotes a preloaded nextTrack via crossfading/gapless.
   */
  public _getAndClearPreloadedNextTrack(): ITrack | null {
    const track = this._preloadedNextTrack;
    this._preloadedNextTrack = null;
    this._preloadedNextTrackKey = null;
    return track;
  }

  /**
   * Internal hook called on TrackStartEvent.
   */
  public _onTrackStartEffects(track: ITrack): void {
    if (this.state === "DESTROYED") return;

    if (this._isNodeLinkBackend()) {
      this._effectPhase = "idle";
      if (this._crossfadeConfig.enabled) {
        this._enqueueEffectsSync(false)
          .then(() => this._enqueueNextTrackSync(true))
          .catch(() => {});
      }
      return;
    }

    this._cancelFallbackFade();
    this._fadedOutForTrackKey = null;

    if (
      this._tapeUpConfig.enabled &&
      this._tapeUpConfig.triggers.trackStart &&
      this.node?.sessionId
    ) {
      this._prepareLavalinkTapeUpStart()
        .then(() =>
          this._runLavalinkTapeRamp("up", this._tapeUpConfig.duration, this._tapeUpConfig.curve),
        )
        .catch(() => {});
    }

    if (this._crossfadeConfig.enabled && this._shouldFadeInNext && this._baseVolume > 0) {
      this._shouldFadeInNext = false;
      const trackDuration = Number(track.info?.length ?? 0);
      const rawDuration = Math.max(400, this._crossfadeConfig.duration);
      const fadeDurationMs =
        trackDuration > 0
          ? Math.max(400, Math.min(rawDuration, Math.floor(trackDuration * 0.45)))
          : rawDuration;
      const startVol = Math.max(2, Math.round(this._baseVolume * 0.1));
      this._startFallbackFade({
        direction: "in",
        fromVol: startVol,
        toVol: this._baseVolume,
        durationMs: fadeDurationMs,
        curve: this._crossfadeConfig.curve,
      });
    } else {
      this._shouldFadeInNext = false;
      if (this._currentNodeVolume !== this._baseVolume) {
        this._sendRawVolume(this._baseVolume).catch(() => {});
      }
    }
  }

  /**
   * Internal hook called on playerUpdate WebSocket packets.
   */
  public _onPlayerUpdateEffects(state: { position?: number }): void {
    if (this.state === "DESTROYED" || !this.playing || this.paused) return;
    if (!this._crossfadeConfig.enabled || this._isNodeLinkBackend()) return;

    const track = this.queue.current;
    if (!track) return;

    const isStream = Boolean(track.info?.isStream);
    const durationMs = Number(track.info?.length ?? 0);
    if (isStream || durationMs <= 0) {
      this._effectLastWarning =
        "Current track is a live stream without finite duration; pre-end Crossfade fade-out is skipped.";
      return;
    }

    const hasNext =
      this.queue.size > 0 || this.queue.repeatMode !== "off" || Boolean(this.autoPlay);
    if (!hasNext) return;

    const posMs = Number(state?.position ?? this.position ?? 0);
    const timescale = this.filters?.timescale;
    const playbackSpeed = Math.max(
      0.1,
      Number(timescale?.speed ?? 1) * Number(timescale?.rate ?? 1),
    );
    const remainingMs = Math.max(0, durationMs - posMs) / playbackSpeed;
    const overlapMs = Math.max(400, this._crossfadeConfig.duration);
    const trackKey = this._getTrackKey(track) ?? "track";

    if (remainingMs > 250 && remainingMs <= overlapMs && this._fadedOutForTrackKey !== trackKey) {
      this._fadedOutForTrackKey = trackKey;
      this._shouldFadeInNext = true;
      this._effectLastWarning = null;
      const targetEndVol = Math.max(0, Math.round(this._baseVolume * 0.05));
      this._startFallbackFade({
        direction: "out",
        fromVol: this._currentNodeVolume,
        toVol: targetEndVol,
        durationMs: Math.max(400, remainingMs - 150),
        curve: this._crossfadeConfig.curve,
      });
    }
  }

  /**
   * Internal hook called on TrackEndEvent.
   */
  public _onTrackEndEffects(reason: string): void {
    this._cancelFallbackFade();
    this._tapeRampGeneration++;

    if (reason === "crossfading" || reason === "gapless") {
      this._effectPhase = "idle";
      return;
    }

    this._preloadedNextTrack = null;
    this._preloadedNextTrackKey = null;

    if (!this._isNodeLinkBackend()) {
      if (this._tapeRampedDown && this.node?.sessionId) {
        this._tapeRampedDown = false;
        this._tapeBaselineTimescale = undefined;
        this.filters.commit().catch(() => {});
      }
      if (reason === "stopped" || reason === "cleanup") {
        this._shouldFadeInNext = false;
        this._fadedOutForTrackKey = null;
        if (this._currentNodeVolume !== this._baseVolume && this.node?.sessionId) {
          this._sendRawVolume(this._baseVolume).catch(() => {});
        }
      }
    }
  }

  /**
   * Internal hook called when the hosting node disconnects.
   */
  public _onNodeDisconnected(): void {
    this._cancelFallbackFade();
    this._tapeRampGeneration++;
    this._tapeRampedDown = false;
    this._tapeBaselineTimescale = undefined;
    this._syncedEffectsSessionKey = null;
    this._preloadedNextTrack = null;
    this._preloadedNextTrackKey = null;
    this._effectsDirty =
      this._crossfadeConfig.enabled || this._tapeUpConfig.enabled || this._tapeDownConfig.enabled;
    this._effectPhase = "idle";
  }

  /**
   * Internal hook called when the hosting node reconnects with a session.
   */
  public async _onNodeReconnected(): Promise<void> {
    if (this.state === "DESTROYED" || !this.node?.sessionId) return;
    if (!this._isNodeLinkBackend()) return;
    if (
      this._crossfadeConfig.enabled ||
      this._tapeUpConfig.enabled ||
      this._tapeDownConfig.enabled
    ) {
      await this._enqueueEffectsSync(true);
      if (this._crossfadeConfig.enabled && this.queue.current) {
        await this._enqueueNextTrackSync(true);
      }
    }
  }

  private _cleanupEffectsState(): void {
    this._cancelFallbackFade();
    this._tapeRampGeneration++;
    this._tapeRampedDown = false;
    this._tapeBaselineTimescale = undefined;
    this._preloadedNextTrack = null;
    this._preloadedNextTrackKey = null;
    this._syncedEffectsSessionKey = null;
    this._shouldFadeInNext = false;
    this._fadedOutForTrackKey = null;
    this._effectPhase = "idle";
  }

  private _emitEffectsUpdate(): void {
    (this.manager as any).emit?.("effectsUpdate", this, this.getEffectsState());
  }

  private async _sendRawVolume(volume: number): Promise<void> {
    if (!this.node?.sessionId || this.state === "DESTROYED") return;
    const clamped = Math.max(0, Math.min(1000, Math.round(volume)));
    this._currentNodeVolume = clamped;
    await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, {
      volume: clamped,
    });
  }

  private _evalCrossfadeCurve(curve: CrossfadeCurve, t: number): number {
    const c = Math.max(0, Math.min(1, t));
    switch (curve) {
      case "exponential":
        return c * c;
      case "logarithmic":
        return Math.sqrt(c);
      case "sine":
      case "sinusoidal":
      case "scurve":
      case "s-curve":
        return 0.5 - 0.5 * Math.cos(Math.PI * c);
      default:
        return c;
    }
  }

  private _evalTapeCurve(curve: TapeCurve, t: number): number {
    const c = Math.max(0, Math.min(1, t));
    switch (curve) {
      case "exponential":
        return c ** 2.5;
      case "quadratic":
        return c * c;
      case "sinusoidal":
      case "scurve":
      case "s-curve":
        return 0.5 - 0.5 * Math.cos(Math.PI * c);
      default:
        return c;
    }
  }

  private _cancelFallbackFade(): void {
    if (this._fallbackFadeTimer) {
      clearInterval(this._fallbackFadeTimer);
      this._fallbackFadeTimer = null;
    }
    this._fallbackFadeMeta = null;
    if (this._effectPhase === "fading-in" || this._effectPhase === "fading-out") {
      this._effectPhase = "idle";
    }
  }

  private _pauseFallbackFade(): void {
    if (this._fallbackFadeTimer) {
      clearInterval(this._fallbackFadeTimer);
      this._fallbackFadeTimer = null;
    }
  }

  private _resumeFallbackFade(): void {
    const meta = this._fallbackFadeMeta;
    if (!meta || this._fallbackFadeTimer || this.state === "DESTROYED" || this.paused) return;
    this._scheduleFallbackFadeInterval();
  }

  private _startFallbackFade(params: {
    direction: "in" | "out";
    fromVol: number;
    toVol: number;
    durationMs: number;
    curve: CrossfadeCurve;
  }): void {
    this._cancelFallbackFade();
    const stepIntervalMs = 200;
    const totalSteps = Math.max(2, Math.min(35, Math.round(params.durationMs / stepIntervalMs)));
    this._fallbackFadeMeta = {
      ...params,
      step: 0,
      totalSteps,
      stepIntervalMs,
    };
    this._effectPhase = params.direction === "in" ? "fading-in" : "fading-out";
    this._emitEffectsUpdate();

    this._runFallbackFadeStep().catch(() => {});
    this._scheduleFallbackFadeInterval();
  }

  private _scheduleFallbackFadeInterval(): void {
    const meta = this._fallbackFadeMeta;
    if (!meta) return;
    this._fallbackFadeTimer = setInterval(() => {
      this._runFallbackFadeStep().catch(() => {});
    }, meta.stepIntervalMs);
    if (typeof (this._fallbackFadeTimer as any).unref === "function") {
      (this._fallbackFadeTimer as any).unref();
    }
  }

  private async _runFallbackFadeStep(): Promise<void> {
    const meta = this._fallbackFadeMeta;
    if (!meta || this.state === "DESTROYED" || !this.node?.sessionId || this.paused) {
      if (this.state === "DESTROYED" || !this.node?.sessionId) {
        this._cancelFallbackFade();
      }
      return;
    }

    meta.step += 1;
    const t = Math.min(1, meta.step / meta.totalSteps);
    const eased = this._evalCrossfadeCurve(meta.curve, t);
    const nextVol =
      meta.direction === "in"
        ? meta.fromVol + (meta.toVol - meta.fromVol) * eased
        : meta.fromVol - (meta.fromVol - meta.toVol) * eased;

    try {
      await this._sendRawVolume(nextVol);
      this._effectLastError = null;
    } catch (err) {
      this._effectLastError = (err as Error)?.message || "Failed to update fallback fade volume.";
      this._cancelFallbackFade();
      return;
    }

    if (meta.step >= meta.totalSteps) {
      this._cancelFallbackFade();
      this._emitEffectsUpdate();
    }
  }

  private async _sendLavalinkTimescale(
    timescaleObj: Record<string, unknown> | null,
  ): Promise<void> {
    if (!this.node?.sessionId || this.state === "DESTROYED") {
      throw new Error("Audio node session is disconnected.");
    }
    const basePayload = this.filters.buildPayload();
    const { timescale: _ignored, ...restPayload } = basePayload;
    const payload = timescaleObj ? { ...restPayload, timescale: timescaleObj } : restPayload;
    await (this.node as any).rest.updatePlayer(this.node.sessionId, this.guildId, {
      filters: payload,
    });
  }

  private _resolveBaselineTimescale(): Record<string, unknown> | null {
    if (this._tapeBaselineTimescale !== undefined) {
      return this._tapeBaselineTimescale;
    }
    const ts = this.filters?.timescale;
    return ts ? { ...ts } : null;
  }

  private async _prepareLavalinkTapeUpStart(): Promise<void> {
    const baseline = this._resolveBaselineTimescale();
    this._tapeBaselineTimescale = baseline;
    const baseSpeed = Number(baseline?.speed ?? 1);
    const basePitch = Number(baseline?.pitch ?? 1);
    const baseRate = Number(baseline?.rate ?? 1);
    this._tapeRampedDown = true;
    await this._sendLavalinkTimescale({
      speed: Number((baseSpeed * 0.25).toFixed(3)),
      pitch: Number((basePitch * 0.25).toFixed(3)),
      rate: baseRate,
    }).catch(() => {});
  }

  private async _runLavalinkTapeRamp(
    direction: "up" | "down",
    durationMs: number,
    curve: TapeCurve,
  ): Promise<void> {
    if (!this.node?.sessionId || this.state === "DESTROYED") return;
    const gen = ++this._tapeRampGeneration;
    const clampedMs = Math.max(80, Math.min(10000, durationMs || 500));
    const steps = Math.max(2, Math.min(8, Math.round(clampedMs / 100)));
    const stepDelay = Math.max(40, Math.floor(clampedMs / steps));

    const baseline = this._resolveBaselineTimescale();
    this._tapeBaselineTimescale = baseline;
    const baseSpeed = Number(baseline?.speed ?? 1);
    const basePitch = Number(baseline?.pitch ?? 1);
    const baseRate = Number(baseline?.rate ?? 1);

    this._effectPhase = direction === "down" ? "tape-down" : "tape-up";
    this._emitEffectsUpdate();

    try {
      for (let i = 1; i <= steps; i++) {
        if (
          gen !== this._tapeRampGeneration ||
          (this.state as PlayerState) === "DESTROYED" ||
          !this.node?.sessionId
        ) {
          return;
        }
        const eased = this._evalTapeCurve(curve, i / steps);
        if (direction === "down") {
          const factor = Math.max(0.25, 1 - eased * 0.75);
          this._tapeRampedDown = true;
          await this._sendLavalinkTimescale({
            speed: Number((baseSpeed * factor).toFixed(3)),
            pitch: Number((basePitch * factor).toFixed(3)),
            rate: baseRate,
          });
        } else {
          if (i === steps) {
            this._tapeRampedDown = false;
            this._tapeBaselineTimescale = undefined;
            await this._sendLavalinkTimescale(baseline);
          } else {
            const factor = 0.25 + eased * 0.75;
            await this._sendLavalinkTimescale({
              speed: Number((baseSpeed * factor).toFixed(3)),
              pitch: Number((basePitch * factor).toFixed(3)),
              rate: baseRate,
            });
          }
        }

        if (i < steps) {
          await new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, stepDelay);
            if (typeof (timer as any).unref === "function") {
              (timer as any).unref();
            }
          });
        }
      }
      this._effectLastError = null;
    } catch (err) {
      this._effectLastError = (err as Error)?.message || "Audio node rejected Tape timescale ramp.";
      if (direction === "up") {
        this._tapeRampedDown = false;
        this._tapeBaselineTimescale = undefined;
        await this._sendLavalinkTimescale(baseline).catch(() => {});
      }
    } finally {
      if (gen === this._tapeRampGeneration) {
        this._effectPhase = "idle";
        this._emitEffectsUpdate();
      }
    }
  }
}
