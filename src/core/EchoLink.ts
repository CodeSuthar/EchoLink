/**
 * EchoLink - Master Manager
 *
 * Strictly client-free, NodeLink-first audio orchestration engine.
 * Coordinates NodeLink/Lavalink clusters, guild player lifecycles,
 * raw Discord voice gateway dispatches, search, filters, transitions,
 * and modular NodeLink capabilities (`AudioMixer`, `VoiceReceiver`, `SponsorBlock`).
 */

import type { Connector } from "../connectors/Connector.ts";
import { registerManager, unregisterManager } from "../hooks/registry.ts";
import { resolveSearchIdentifier } from "../protocol/SearchPlatforms.ts";
import { LyricsProvider } from "../providers/LyricsProvider.ts";
import { SponsorBlockProvider } from "../providers/SponsorBlockProvider.ts";
import { AutoplayProvider } from "../providers/autoplay/index.ts";
import { GroupProvider } from "../providers/groups/index.ts";
import type { Node } from "../structures/Node.ts";
import type { Player } from "../structures/Player.ts";
import { SearchResult } from "../structures/SearchResult.ts";
import { Track } from "../structures/Track.ts";
import type { IManager, INode, IPlayer, IQueue, ITrack } from "../typings/contracts.ts";
import type { ManagerEvents, PlayerMovePayload, TrackEndReason } from "../typings/events.ts";
import type {
  EchoLinkOptions,
  GuildShardPayload,
  NodeSelectionStrategy,
  PlayerCreateOptions,
} from "../typings/options.ts";
import type {
  ExtractNode,
  ExtractPlayer,
  ExtractQueue,
  StructureConfig,
} from "../typings/structures.ts";
import { buildEventMessage } from "../utils/Time.ts";
import { TypedEmitter } from "../utils/TypedEmitter.ts";
import { NodeManager } from "./NodeManager.ts";
import { PlayerManager } from "./PlayerManager.ts";

interface CachedVoiceOccupant {
  channelId: string | null;
  isBot: boolean;
}

export class EchoLink<
    S extends StructureConfig = StructureConfig,
    TPlayer extends IPlayer = ExtractPlayer<S>,
    TQueue extends IQueue = ExtractQueue<S>,
    TNode extends INode = ExtractNode<S>,
  >
  extends TypedEmitter<ManagerEvents<TPlayer, TNode>>
  implements IManager
{
  public readonly options: EchoLinkOptions<S>;
  public readonly nodes: NodeManager;
  public readonly players: PlayerManager<TPlayer>;

  public readonly lyrics: LyricsProvider;
  public readonly sponsorBlock: SponsorBlockProvider;
  public readonly groups: GroupProvider;
  public readonly autoplay: AutoplayProvider;

  public clientId: string | null = null;
  public initiated = false;

  #connector?: Connector;
  private readonly guildVoiceStates = new Map<string, Map<string, CachedVoiceOccupant>>();
  private readonly activeRecoveries = new Set<string>();

  constructor(options: EchoLinkOptions<S>) {
    super();

    if (!options || typeof options !== "object" || Array.isArray(options)) {
      throw new TypeError(
        "EchoLink Manager: Constructor expects an options object: new EchoLink({ nodes, clientId?, send?, connector? }).",
      );
    }

    if (!Array.isArray(options.nodes)) {
      throw new TypeError(
        "EchoLink Manager: options.nodes must be an array of Node configurations.",
      );
    }

    if (options.send !== undefined && typeof options.send !== "function") {
      throw new TypeError("EchoLink Manager: options.send must be a function when provided.");
    }

    this.options = {
      defaultSearchPlatform: "ytsearch",
      autoResume: false,
      resumeTimeout: 60000,
      autoSkip: true,
      ...options,
    };

    if (typeof options.clientId === "string" && options.clientId.trim().length > 0) {
      this.clientId = options.clientId.trim();
    }

    this.nodes = new NodeManager(this);
    this.players = new PlayerManager<TPlayer>(this);

    this.lyrics = new LyricsProvider();
    this.sponsorBlock = new SponsorBlockProvider();
    this.groups = new GroupProvider(this);
    this.autoplay = new AutoplayProvider(this);

    registerManager(this, options.isDefaultInstance);

    for (const nodeConfig of options.nodes) {
      this.nodes.addNode(nodeConfig);
    }

    if (options.connector) {
      this.use(options.connector);
    }

    (this as any).on("nodeRaw", (node: INode, payload: unknown) => {
      this.handleNodeRaw(node, payload);
    });
    (this as any).on("nodeDisconnect", (node: INode) => {
      for (const player of this.players.filterByNode(node.identifier)) {
        (player as any)._onNodeDisconnected?.();
      }
    });
    (this as any).on("nodeConnect", (node: INode) => {
      for (const player of this.players.filterByNode(node.identifier)) {
        (player as any)._onNodeReconnected?.().catch(() => {});
      }
    });
  }

  /** Attached optional gateway adapter (held privately so `client.manager` stays cycle-free). */
  public get connector(): Connector | undefined {
    return this.#connector;
  }

  /**
   * Connects all configured audio nodes using the bot's Discord `clientId`.
   */
  public async init(clientId?: string): Promise<this> {
    if (typeof clientId === "string" && clientId.trim().length > 0) {
      this.clientId = clientId.trim();
    }

    if (!this.clientId) {
      throw new Error(
        "EchoLink Manager: init() requires a bot Discord user ID (`clientId` option, `manager.init(clientId)`, or an initialized connector).",
      );
    }

    if (this.initiated) {
      return this;
    }

    for (const node of this.nodes.nodes.values()) {
      if (!node.connected) {
        node.connect(this.clientId).catch((err) => {
          this.emit(
            "debug",
            `[EchoLink] Initial connection failed for node ${node.identifier}: ${(err as Error).message}`,
          );
        });
      }
    }

    this.initiated = true;
    return this;
  }

  /**
   * Attaches an optional Discord gateway connector without storing a Discord client on EchoLink.
   */
  public use(connector: Connector): this {
    this.#connector = connector;
    if (!this.options.send) {
      this.options.send = (guildId: string, payload: GuildShardPayload) => {
        connector.send(guildId, payload);
      };
    }
    connector.setManager(this as unknown as any);
    return this;
  }

  /**
   * Helper invoked internally by Player / Voice to send OP 4 voice dispatches via `options.send`.
   */
  public sendToShard(guildId: string, payload: GuildShardPayload): void {
    this.options.send?.(guildId, payload);
  }

  /**
   * Queries an attached gateway adapter for live channel occupancy without exposing Discord internals.
   */
  public getAdapterChannelOccupancy(
    guildId: string,
    channelId: string,
    includeBots: boolean,
  ): number | null {
    if (!this.#connector?.getChannelOccupancy || !channelId) {
      return null;
    }
    return this.#connector.getChannelOccupancy(guildId, channelId, includeBots);
  }

  /**
   * Populates a player's headless `voiceChannelMembers` cache from `GUILD_CREATE` `voice_states`.
   */
  public _seedPlayerOccupancy(player: Player): void {
    if (!player.voiceChannelId) return;
    const cachedGuild = this.guildVoiceStates.get(player.guildId);
    if (!cachedGuild) return;

    for (const [userId, state] of cachedGuild.entries()) {
      if (this.clientId && userId === this.clientId) continue;
      if (state.channelId === player.voiceChannelId) {
        player.voiceChannelMembers.set(userId, { isBot: state.isBot });
      }
    }
  }

  /**
   * Searches for tracks across configured audio nodes with URL, prefix, and `:playlist:` resolution.
   */
  public async search(
    query:
      | string
      | {
          query: string;
          source?: string;
          engine?: string;
          type?: string;
          requester?: unknown;
          region?: string;
          nodeStrategy?: NodeSelectionStrategy<TNode>;
        },
    requester?: unknown,
  ): Promise<SearchResult> {
    let rawQuery: string;
    let explicitSource: string | undefined;
    let typeModifier: string | undefined;
    let resolvedRequester = requester;
    let region: string | undefined;
    let nodeStrategy: NodeSelectionStrategy<TNode> | undefined;

    if (typeof query === "object" && query !== null) {
      rawQuery = query.query;
      explicitSource = query.source ?? query.engine;
      typeModifier = query.type;
      region = query.region;
      nodeStrategy = query.nodeStrategy;
      if (!resolvedRequester && query.requester) {
        resolvedRequester = query.requester;
      }
    } else {
      rawQuery = String(query);
    }

    const identifier = resolveSearchIdentifier(
      rawQuery,
      explicitSource,
      this.options.defaultSearchPlatform,
      this.options.searchPlatforms,
      typeModifier,
    );

    const optimalNode = this.nodes.getOptimalNode({
      region,
      strategy: nodeStrategy as NodeSelectionStrategy<Node> | undefined,
    });
    if (!optimalNode) {
      throw new Error("EchoLink search: No audio nodes are currently connected.");
    }

    const response = await optimalNode.rest.loadTracks(identifier);
    return SearchResult.from(response.data, resolvedRequester, identifier);
  }

  public createPlayer(options: PlayerCreateOptions): TPlayer {
    return this.players.create(options);
  }

  public getPlayer(guildId: string): TPlayer | undefined {
    return this.players.get(guildId);
  }

  public async destroyPlayer(guildId: string, reason = "destroyed"): Promise<void> {
    this.sponsorBlock.clear(guildId);
    await this.players.destroy(guildId, reason);
  }

  /**
   * Gateway Dispatch Handler (`VOICE_STATE_UPDATE`, `VOICE_SERVER_UPDATE`, and `GUILD_CREATE`).
   */
  public handleVoiceUpdate(packet: unknown): void {
    if (!packet || typeof packet !== "object") return;

    const raw = packet as Record<string, any>;
    const type = raw.t ?? raw.type;
    const data = raw.d ?? raw.data ?? raw;

    // Track initial guild voice states from GUILD_CREATE for headless occupancy counting
    if (type === "GUILD_CREATE" && data?.id && Array.isArray(data.voice_states)) {
      const guildId = String(data.id);
      const map = new Map<string, CachedVoiceOccupant>();
      for (const vs of data.voice_states) {
        const userId = vs?.user_id ? String(vs.user_id) : null;
        if (!userId) continue;
        map.set(userId, {
          channelId: vs.channel_id ? String(vs.channel_id) : null,
          isBot: Boolean(vs.member?.user?.bot ?? false),
        });
      }
      this.guildVoiceStates.set(guildId, map);

      const player = this.players.get(guildId);
      if (player) {
        this._seedPlayerOccupancy(player as unknown as Player);
        queueMicrotask(() => {
          Promise.resolve(player.updateVoiceChannelOccupancy()).catch(() => {});
        });
      }
      return;
    }

    if (type === "GUILD_DELETE" && data?.id) {
      this.guildVoiceStates.delete(String(data.id));
      return;
    }

    // Handle VOICE_STATE_UPDATE
    if (
      type === "VOICE_STATE_UPDATE" ||
      (!type && (data.session_id || data.sessionId) && (data.user_id || data.userId || data.id))
    ) {
      const guildId = data.guild_id ?? data.guildId ?? data.guild?.id;
      if (!guildId) return;

      const userId = data.user_id ?? data.userId ?? data.id ?? data.member?.id;
      const channelId = data.channel_id !== undefined ? data.channel_id : (data.channelId ?? null);
      const sessionId = data.session_id ?? data.sessionId;
      const isUserBot = Boolean(
        data.member?.user?.bot ?? data.member?.bot ?? data.user?.bot ?? false,
      );

      // Update lightweight headless guild voice state cache
      if (userId) {
        let guildMap = this.guildVoiceStates.get(String(guildId));
        if (!guildMap) {
          guildMap = new Map();
          this.guildVoiceStates.set(String(guildId), guildMap);
        }
        if (channelId) {
          guildMap.set(String(userId), { channelId: String(channelId), isBot: isUserBot });
        } else {
          guildMap.delete(String(userId));
        }
      }

      const player = this.players.get(String(guildId));
      if (!player) return;

      const botId = this.clientId;
      const isBot = userId && botId ? String(userId) === botId : Boolean(sessionId && !userId);

      if (isBot) {
        if (!this.clientId && userId) {
          this.clientId = String(userId);
        }

        const oldChannelId = player.voiceChannelId;
        const newChannelId = channelId ?? null;

        if (oldChannelId && newChannelId && oldChannelId !== newChannelId) {
          (player as any).voiceChannelMembers?.clear();
          (player as any).cancelEmptyTimer?.();
          (player as any).isEmpty = false;
          player.voiceChannelId = newChannelId;
          (player as any).lastVoiceChannelId = newChannelId;
          this._seedPlayerOccupancy(player as unknown as Player);

          const movePayload: PlayerMovePayload = {
            ...(player as any).buildContextPayload(true),
            oldVoiceChannelId: oldChannelId,
            newVoiceChannelId: newChannelId,
            reason: "externalMove",
            message: buildEventMessage("playerMove", { oldChannelId, newChannelId }),
          };
          this.emit("playerMove", player, movePayload);

          queueMicrotask(() => {
            Promise.resolve(player.updateVoiceChannelOccupancy()).catch(() => {});
          });
        } else if (!oldChannelId && newChannelId) {
          (player as any).voiceChannelMembers?.clear();
          (player as any).cancelEmptyTimer?.();
          (player as any).isEmpty = false;
          player.voiceChannelId = newChannelId;
          (player as any).lastVoiceChannelId = newChannelId;
          this._seedPlayerOccupancy(player as unknown as Player);

          queueMicrotask(() => {
            Promise.resolve(player.updateVoiceChannelOccupancy()).catch(() => {});
          });
        }

        if (
          oldChannelId &&
          newChannelId === null &&
          player.connected &&
          (player as any).state !== "DESTROYED"
        ) {
          (player as any).voiceChannelMembers?.clear();
          player.disconnect("externalDisconnect").catch(() => {});
        }

        (player as any).voice.handleVoiceStateUpdate(data);
      } else {
        if (userId && (player as any).voiceChannelMembers) {
          if (channelId && player.voiceChannelId && channelId === player.voiceChannelId) {
            (player as any).voiceChannelMembers.set(String(userId), { isBot: isUserBot });
          } else {
            (player as any).voiceChannelMembers.delete(String(userId));
          }
        }

        queueMicrotask(() => {
          Promise.resolve(player.updateVoiceChannelOccupancy()).catch(() => {});
        });
      }
      return;
    }

    // Handle VOICE_SERVER_UPDATE
    if (type === "VOICE_SERVER_UPDATE" || (!type && data.token && data.endpoint)) {
      const guildId = data.guild_id ?? data.guildId ?? data.guild?.id;
      if (!guildId) return;

      const player = this.players.get(String(guildId));
      if (player) {
        (player as any).voice.handleVoiceServerUpdate(data);
      }
    }
  }

  /**
   * Helper for framework `voiceStateUpdate(oldState, newState)` hooks when not using raw dispatches.
   */
  public handleVoiceStateUpdate(oldState: any, newState?: any): void {
    const cur = newState ?? oldState;
    const prev = newState ? oldState : undefined;
    const guildId =
      cur?.guild?.id ?? cur?.guildId ?? cur?.guild_id ?? prev?.guild?.id ?? prev?.guildId;
    if (!guildId) return;

    const player = this.players.get(String(guildId));
    if (!player) return;

    this.handleVoiceUpdate({
      t: "VOICE_STATE_UPDATE",
      d: {
        guild_id: guildId,
        channel_id: cur?.channelId ?? cur?.channel_id ?? null,
        user_id: cur?.id ?? cur?.userId ?? cur?.user_id ?? cur?.member?.id,
        session_id: cur?.sessionId ?? cur?.session_id,
        member: cur?.member,
      },
    });

    if (player.voiceChannelId) {
      Promise.resolve(player.updateVoiceChannelOccupancy()).catch(() => {});
    }
  }

  /**
   * Shuts down all active players, disconnects audio nodes, and cleans up manager state.
   */
  public async destroy(): Promise<void> {
    unregisterManager(this);

    for (const player of this.players.values()) {
      await player.destroy("shutdown").catch(() => {});
    }
    this.players.clear();
    this.guildVoiceStates.clear();

    for (const node of this.nodes.nodes.values()) {
      node.disconnect();
    }
    this.nodes.nodes.clear();
    this.#connector?.destroy?.();
    this.initiated = false;
  }

  private handleNodeRaw(node: INode, payload: unknown): void {
    if (!payload || typeof payload !== "object") return;

    const packet = payload as Record<string, any>;
    const op = packet.op;

    if (op === "playerUpdate") {
      const { guildId, state } = packet;
      const player = this.players.get(guildId);
      if (player) {
        if (typeof state?.position === "number") {
          player.position = state.position;
          if (player.queue.current) {
            (player.queue.current as any).position = state.position;
          }
        }
        if (typeof state?.connected === "boolean") player.connected = state.connected;
        if (typeof state?.ping === "number") (player as any).ping = state.ping;

        (player as any)._onPlayerUpdateEffects?.(state);
        this.emit("playerUpdate", player, state);

        // Client SponsorBlock ticker runs strictly on non-NodeLink servers
        if (!node.isNodeLink && player.playing && player.position > 0) {
          this.sponsorBlock.checkPosition(player, player.position);
        }
      }
      return;
    }

    if (op === "event") {
      const type = packet.type;

      if (type === "WorkerFailedEvent") {
        const affected = Array.isArray(packet.affectedGuilds) ? packet.affectedGuilds : [];
        this.emit("workerFailed", node as TNode, affected, packet.message);
        for (const gid of affected) {
          const affectedPlayer = this.players.get(String(gid));
          if (affectedPlayer) {
            this.recoverGuildPlayer(
              affectedPlayer,
              `WorkerFailed: ${packet.message ?? "unknown"}`,
            ).catch(() => {});
          }
        }
        return;
      }

      const guildId = packet.guildId;
      const player = this.players.get(guildId);
      if (!player) return;

      switch (type) {
        case "TrackStartEvent": {
          player.playing = true;
          player.paused = false;
          player.position = 0;
          if (player.queue.current) {
            (player.queue.current as any).position = 0;
          }

          if ((player as any).isIdle) {
            (player as any).checkIdleState?.();
          }

          const track = player.queue.current ?? (packet.track ? new Track(packet.track) : null);
          if (track) {
            if (!node.isNodeLink && (player as any).sponsorBlockCategories?.length) {
              this.sponsorBlock.loadSegmentsForTrack(
                guildId,
                track,
                (player as any).sponsorBlockCategories,
              );
            }
            (player as any)._onTrackStartEffects?.(track);
            this.emit("trackStart", player, track);
          }
          break;
        }

        case "TrackEndEvent": {
          this.sponsorBlock.clear(guildId);
          const reason: TrackEndReason = packet.reason;
          (player as any)._onTrackEndEffects?.(reason);
          this.handleTrackEnd(player, packet.track, reason);
          break;
        }

        case "TrackExceptionEvent": {
          const track = player.queue.current ?? (packet.track ? new Track(packet.track) : null);
          this.emit("trackError", player, track, packet.exception);

          if (this.options.autoSkip) {
            this.handleTrackEnd(player, packet.track, "loadFailed");
          }
          break;
        }

        case "TrackStuckEvent": {
          const track = player.queue.current ?? (packet.track ? new Track(packet.track) : null);
          this.emit("trackStuck", player, track, packet.thresholdMs);

          if (this.options.autoSkip) {
            this.handleTrackEnd(player, packet.track, "loadFailed");
          }
          break;
        }

        case "MixStartedEvent": {
          const mixTrack = packet.track ? new Track(packet.track) : new Track({} as ITrack);
          this.emit("mixStart", player, packet.mixId, mixTrack, packet.volume);
          break;
        }

        case "MixEndedEvent": {
          this.emit("mixEnd", player, packet.mixId, packet.reason);
          break;
        }

        case "LyricsFoundEvent": {
          this.emit("lyricsFound", player, packet.lyrics);
          break;
        }

        case "LyricsLineEvent": {
          this.emit("lyricsLine", player, packet.line, packet.index ?? packet.lineIndex);
          break;
        }

        case "LyricsNotFoundEvent": {
          this.emit("lyricsNotFound", player);
          break;
        }

        case "SponsorBlockSegmentsLoadedEvent": {
          const segments = Array.isArray(packet.segments) ? packet.segments : [];
          this.emit("sponsorBlockSegmentsLoaded", player, segments);
          break;
        }

        case "SponsorBlockSegmentSkipped":
        case "SponsorBlockSegmentSkippedEvent": {
          this.emit("sponsorBlockSkip", player, packet.segment);
          break;
        }

        case "SeekEvent": {
          if (typeof packet.position === "number") {
            player.position = packet.position;
            if (player.queue.current) {
              (player.queue.current as any).position = packet.position;
            }
            this.emit("playerSeek", player, packet.position);
          }
          break;
        }

        case "PauseEvent": {
          if (typeof packet.paused === "boolean") {
            player.paused = packet.paused;
            player.playing = !packet.paused;
            const context = (player as any).buildContextPayload(true);
            if (packet.paused) {
              this.emit("playerPause", player, {
                ...context,
                reason: "unknown",
                message: buildEventMessage("playerPause", { reason: "unknown" }),
                paused: true,
              });
            } else {
              this.emit("playerResume", player, {
                ...context,
                reason: "unknown",
                message: buildEventMessage("playerResume", { reason: "unknown" }),
                paused: false,
              });
            }
          }
          break;
        }

        case "VolumeChangedEvent": {
          if (typeof packet.volume === "number" && packet.volume !== player.volume) {
            const oldVol = player.volume;
            player.volume = packet.volume;
            this.emit("volumeChange", player, oldVol, packet.volume);
          }
          break;
        }

        case "FiltersChangedEvent": {
          const rawFilters = packet.filters?.filters ?? packet.filters;
          if (rawFilters && typeof rawFilters === "object") {
            player.filters?.applyServerSync?.(rawFilters);
            this.emit("filtersUpdate", player, player.filters);
          }
          break;
        }

        case "ConnectionStatusEvent": {
          if (typeof packet.connected === "boolean") {
            player.connected = packet.connected;
          }
          break;
        }

        case "PlayerDestroyedEvent": {
          if ((player as any).state !== "DESTROYED") {
            player.destroy("nodeDisconnected").catch(() => {});
          }
          break;
        }

        case "WebSocketClosedEvent": {
          const code = Number(packet.code ?? 0);
          const reason = String(packet.reason ?? "");
          const byRemote = Boolean(packet.byRemote);

          if ((code === 4014 || code === 4022) && (player as any).voice?.wasRecentlyMoved?.()) {
            this.emit(
              "debug",
              `[EchoLink] Ignoring voice WS close (${code}) for guild ${guildId} during recent channel move.`,
            );
            break;
          }

          this.emit("socketClosed", player, code, reason, byRemote);

          if (code === 4004 || code === 4015) {
            player.destroy("connectionFailed").catch(() => {});
          } else if (code === 4022 || (node.isNodeLink && code === 5001)) {
            this.recoverGuildPlayer(player, `Voice WS closed (${code})`).catch(() => {});
          }
          break;
        }

        default:
          break;
      }
    }
  }

  private async recoverGuildPlayer(player: TPlayer, reason: string): Promise<void> {
    if ((player as any).state === "DESTROYED" || this.activeRecoveries.has(player.guildId)) {
      return;
    }

    const channelId = player.voiceChannelId || (player as any).lastVoiceChannelId;
    if (!channelId) return;

    this.activeRecoveries.add(player.guildId);
    this.emit("debug", `[EchoLink] Recovering guild ${player.guildId}: ${reason}`);
    try {
      const savedPos = player.position;
      const track = player.queue.current;
      await player.connect({ voiceChannelId: channelId });
      if (track) {
        await player.play(track, { startTime: savedPos, paused: player.paused });
      }
    } catch (err) {
      this.emit(
        "debug",
        `[EchoLink] Recovery failed for guild ${player.guildId}: ${(err as Error).message}`,
      );
      await player.destroy("connectionFailed").catch(() => {});
    } finally {
      this.activeRecoveries.delete(player.guildId);
    }
  }

  private async handleTrackEnd(
    player: TPlayer,
    _rawTrack: unknown,
    reason: TrackEndReason,
  ): Promise<void> {
    const current = player.queue.current;

    if (reason === "replaced") {
      this.emit("trackEnd", player, current, reason);
      return;
    }

    if (reason === "crossfading" || reason === "gapless") {
      const preloaded = (player as any)._getAndClearPreloadedNextTrack?.() as ITrack | null;
      const promotedTrack =
        preloaded ??
        (player.queue.repeatMode === "track" && current
          ? current
          : (player.queue.tracks[0] ?? null));

      if (player.queue.repeatMode === "track" && current) {
        // Retain current track under single-track repeat
      } else if (promotedTrack) {
        const nextInQueue = player.queue.tracks[0];
        const matchesNext =
          nextInQueue &&
          ((promotedTrack.encoded && nextInQueue.encoded === promotedTrack.encoded) ||
            (promotedTrack.info?.identifier &&
              nextInQueue.info?.identifier === promotedTrack.info.identifier));

        if (matchesNext) {
          player.queue.next();
        } else {
          if (current) {
            player.queue.previous.unshift(current);
            if (player.queue.previous.length > 50) {
              player.queue.previous.pop();
            }
            if (player.queue.repeatMode === "queue") {
              player.queue.tracks.push(current);
            }
          }
          const matchedIdx = player.queue.tracks.findIndex(
            (t) =>
              (promotedTrack.encoded && t.encoded === promotedTrack.encoded) ||
              (promotedTrack.info?.identifier &&
                t.info?.identifier === promotedTrack.info.identifier),
          );
          if (matchedIdx >= 0) {
            const [removed] = player.queue.tracks.splice(matchedIdx, 1);
            player.queue.current = removed ?? promotedTrack;
          } else {
            player.queue.current = promotedTrack;
          }
          if (player.fairPlay && typeof player.onTrackTransitionFairPlay === "function") {
            player.onTrackTransitionFairPlay(player.queue.current);
          }
        }
      } else {
        player.queue.next();
      }

      player.playing = true;
      player.paused = false;
      player.position = 0;
      this.emit("trackEnd", player, current, reason);
      return;
    }

    if (reason === "stopped" || reason === "cleanup") {
      player.playing = false;
      player.paused = false;
      player.position = 0;
      if (current) {
        player.queue.previous.push(current);
        if (player.queue.current === current) {
          player.queue.current = null;
        }
      }
      this.emit("trackEnd", player, current, reason);
      if (player.queue.isEmpty) {
        this.emit("queueEnd", player);
        (player as any).checkIdleState?.();
      }
      return;
    }

    this.emit("trackEnd", player, current, reason);

    if (reason === "finished" || reason === "loadFailed") {
      if (player.queue.repeatMode === "track" && current) {
        await player.play(current);
      } else if (player.queue.repeatMode === "queue" && current) {
        player.queue.tracks.push(current);
        if (player.fairPlay && typeof player.reorganizeFairPlay === "function") {
          player.reorganizeFairPlay();
        }
        const next = player.queue.next();
        if (next) {
          await player.play(next);
        } else {
          player.playing = false;
          this.emit("queueEnd", player, current);
          (player as any).checkIdleState?.();
        }
      } else {
        if (current) {
          player.queue.previous.push(current);
        }

        const next = player.queue.next();
        if (next) {
          await player.play(next);
        } else if ((player as any).autoPlay && current) {
          try {
            const success = await this.autoplay.handleAutoplay(player, current);
            if (!success) {
              player.playing = false;
              this.emit("queueEnd", player, current);
              (player as any).checkIdleState?.();
            }
          } catch {
            player.playing = false;
            this.emit("queueEnd", player, current);
            (player as any).checkIdleState?.();
          }
        } else {
          player.playing = false;
          this.emit("queueEnd", player, current);
          (player as any).checkIdleState?.();
        }
      }
    }
  }
}
