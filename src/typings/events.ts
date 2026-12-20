import type { INode, IPlayer, ITrack } from "./contracts.ts";
import type { PlayerEffectsState, PlayerLifecycleOptions } from "./options.ts";
import type { NodeStats, PlayerStatePayload, SponsorBlockSegment } from "./protocol.ts";

export type TrackEndReason =
  | "finished"
  | "loadFailed"
  | "stopped"
  | "replaced"
  | "cleanup"
  | "crossfading"
  | "gapless";

export interface TrackException {
  message: string;
  severity: "common" | "suspicious" | "fault";
  cause?: string;
}

/**
 * Strongly typed reasons for player lifecycle transitions, timeouts, and disconnections.
 */
export type PlayerEventReason =
  | "manual"
  | "idle"
  | "idleTimeout"
  | "emptyChannel"
  | "emptyTimeout"
  | "memberJoined"
  | "playbackResumed"
  | "externalDisconnect"
  | "channelDeleted"
  | "guildUnavailable"
  | "nodeDisconnected"
  | "connectionFailed"
  | "shutdown"
  | "unknown";

export type PlayerDisconnectReason =
  | "manual"
  | "idleTimeout"
  | "emptyTimeout"
  | "externalDisconnect"
  | "channelDeleted"
  | "guildUnavailable"
  | "nodeDisconnected"
  | "connectionFailed"
  | "shutdown"
  | "unknown";

export type PlayerDestroyReason =
  | "manual"
  | "idleTimeout"
  | "emptyTimeout"
  | "externalDisconnect"
  | "channelDeleted"
  | "guildUnavailable"
  | "nodeDisconnected"
  | "connectionFailed"
  | "shutdown"
  | "manager_destroyed"
  | "unknown"
  | (string & {});

export type PlayerPauseReason = "manual" | "emptyChannel" | "idle" | "unknown";

export type PlayerResumeReason = "manual" | "memberJoined" | "playbackResumed" | "unknown";

export interface PlayerContextPayload {
  guildId: string;
  voiceChannelId: string | null;
  textChannelId: string | null;
  automatic: boolean;
  playing: boolean;
  paused: boolean;
  position: number;
  currentTrack: ITrack | null;
  idleTimerRemaining: number | null;
  emptyTimerRemaining: number | null;
  options: Required<PlayerLifecycleOptions>;
}

export interface PlayerIdlePayload extends PlayerContextPayload {
  reason: "idle" | "manual" | "unknown";
  message: string;
  timeout: number;
}

export interface PlayerActivePayload extends PlayerContextPayload {
  reason: "playbackResumed" | "manual" | "unknown";
  message: string;
}

export interface PlayerEmptyPayload extends PlayerContextPayload {
  reason: "emptyChannel" | "manual" | "unknown";
  message: string;
  timeout: number;
  paused: boolean;
}

export interface PlayerNotEmptyPayload extends PlayerContextPayload {
  reason: "memberJoined" | "manual" | "unknown";
  message: string;
  resumed: boolean;
}

export interface PlayerPausePayload extends PlayerContextPayload {
  reason: PlayerPauseReason;
  message: string;
  paused: boolean;
}

export interface PlayerResumePayload extends PlayerContextPayload {
  reason: PlayerResumeReason;
  message: string;
  paused: boolean;
}

export interface PlayerTimeoutPayload extends PlayerContextPayload {
  reason: "idleTimeout" | "emptyTimeout";
  message: string;
  timeoutDuration: number;
}

export interface PlayerDisconnectPayload extends PlayerContextPayload {
  reason: PlayerDisconnectReason;
  message: string;
}

export interface PlayerDestroyPayload extends PlayerContextPayload {
  reason: PlayerDestroyReason;
  message: string;
}

export interface PlayerReconnectPayload extends PlayerContextPayload {
  reason: "reconnected" | "externalDisconnect" | "manual" | "unknown";
  message: string;
  success: boolean;
}

export interface PlayerMovePayload extends PlayerContextPayload {
  oldVoiceChannelId: string | null;
  newVoiceChannelId: string | null;
  reason: "manual" | "externalMove" | "unknown";
  message: string;
}

/**
 * Canonical EchoLink Manager event contract.
 */
export interface ManagerEvents<P extends IPlayer = IPlayer, N extends INode = INode> {
  // Node lifecycle
  nodeCreate: (node: N) => void;
  nodeConnect: (node: N) => void;
  nodeReady: (node: N, payload?: { resumed?: boolean; sessionId?: string }) => void;
  nodeResume: (node: N) => void;
  nodeReconnect: (node: N, attempt?: number) => void;
  nodeDisconnect: (node: N, code?: number, reason?: string) => void;
  nodeDestroy: (node: N) => void;
  nodeError: (node: N, error: Error) => void;
  nodeStats: (node: N, stats: NodeStats) => void;
  nodeRaw: (node: N, payload: unknown) => void;

  // Player lifecycle & occupancy automation
  playerCreate: (player: P) => void;
  playerDestroy: (player: P, reason?: string, payload?: PlayerDestroyPayload) => void;
  playerUpdate: (player: P, state: PlayerStatePayload) => void;
  playerIdle: (player: P, payload: PlayerIdlePayload) => void;
  playerActive: (player: P, payload: PlayerActivePayload) => void;
  playerEmpty: (player: P, payload: PlayerEmptyPayload) => void;
  playerNotEmpty: (player: P, payload: PlayerNotEmptyPayload) => void;
  playerPause: (player: P, payload: PlayerPausePayload) => void;
  playerResume: (player: P, payload: PlayerResumePayload) => void;
  playerIdleTimeout: (player: P, payload: PlayerTimeoutPayload) => void;
  playerEmptyTimeout: (player: P, payload: PlayerTimeoutPayload) => void;
  playerDisconnect: (player: P, payload: PlayerDisconnectPayload) => void;
  playerReconnect: (player: P, payload: PlayerReconnectPayload) => void;
  playerMove: (player: P, payload: PlayerMovePayload) => void;
  playerStop: (player: P) => void;
  playerSkip: (
    player: P,
    oldTrack?: ITrack | null,
    newTrack?: ITrack | null,
    position?: number,
  ) => void;
  playerShuffle: (player: P, oldQueue: ITrack[], newQueue: ITrack[]) => void;

  // Playback & queue
  trackStart: (player: P, track: ITrack) => void;
  trackEnd: (player: P, track: ITrack | null, reason: TrackEndReason) => void;
  trackError: (player: P, track: ITrack | null, error: TrackException) => void;
  trackStuck: (player: P, track: ITrack | null, thresholdMs: number) => void;
  queueEnd: (player: P, track?: ITrack | null) => void;
  queueAdd: (player: P, track: ITrack | ITrack[]) => void;
  queueRemove: (player: P, track: ITrack | ITrack[]) => void;
  queueRepeatChange: (player: P, oldMode: string, newMode: string) => void;
  autoPlayed: (player: P, track: ITrack, previousTrack?: ITrack | null) => void;

  // Audio controls, filters & transitions
  volumeChange: (player: P, oldVolume: number, newVolume: number) => void;
  playerSeek: (player: P, position: number) => void;
  filtersUpdate: (player: P, filters: any) => void;
  effectsUpdate: (player: P, state: PlayerEffectsState) => void;

  // NodeLink native extensions & recovery
  mixStart: (player: P, mixId: string, track: ITrack, volume: number) => void;
  mixEnd: (player: P, mixId: string, reason: string) => void;
  lyricsFound: (player: P, lyrics: unknown) => void;
  lyricsLine: (player: P, line: { line: string; timestamp?: number }, index: number) => void;
  lyricsNotFound: (player: P) => void;
  sponsorBlockSegmentsLoaded: (player: P, segments: SponsorBlockSegment[]) => void;
  sponsorBlockSkip: (
    player: P,
    segment: { category: string; start: number; end: number; uuid?: string; actionType?: string },
  ) => void;
  socketClosed: (player: P, code: number, reason: string, byRemote: boolean) => void;
  workerFailed: (node: N, affectedGuilds: string[], message?: string) => void;

  // Diagnostics
  debug: (message: string) => void;
  error: (sourceOrError: unknown, error?: Error) => void;
}
