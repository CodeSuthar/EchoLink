/**
 * EchoLink - Master Manager
 *
 * Central orchestration engine for EchoLink.
 * Coordinates Node clusters, Player lifecycles, cross-class TypeScript propagation,
 * automatic server detection, unified audio search, and feature compatibility providers.
 */

import type { Connector } from "../connectors/Connector.ts";
import { DiscordJS } from "../connectors/DiscordJS.ts";
import { Discordeno } from "../connectors/Discordeno.ts";
import { Eris } from "../connectors/Eris.ts";
import { OceanicJS } from "../connectors/OceanicJS.ts";
import { Seyfert } from "../connectors/Seyfert.ts";
import { assertNoActiveManager, registerManager, unregisterManager } from "../hooks/registry.ts";
import { resolveSearchIdentifier } from "../protocol/SearchPlatforms.ts";
import { LyricsProvider } from "../providers/LyricsProvider.ts";
import { SponsorBlockProvider } from "../providers/SponsorBlockProvider.ts";
import { AutoplayProvider } from "../providers/autoplay/index.ts";
import { GroupProvider } from "../providers/groups/index.ts";
import type { Node } from "../structures/Node.ts";
import { SearchResult } from "../structures/SearchResult.ts";
import { Track } from "../structures/Track.ts";
import type { IManager, INode, IPlayer, IQueue } from "../typings/contracts.ts";
import type { ManagerEvents, PlayerMovePayload, TrackEndReason } from "../typings/events.ts";
import type {
  GuildShardPayload,
  ManagerOptions,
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

export class EchoLink<
    S extends StructureConfig = StructureConfig,
    TPlayer extends IPlayer = ExtractPlayer<S>,
    TQueue extends IQueue = ExtractQueue<S>,
    TNode extends INode = ExtractNode<S>,
  >
  extends TypedEmitter<ManagerEvents<TPlayer, TNode>>
  implements IManager
{
  public readonly options: ManagerOptions<S>;
  public readonly nodes: NodeManager;
  public readonly players: PlayerManager<TPlayer>;

  public readonly lyrics: LyricsProvider;
  public readonly sponsorBlock: SponsorBlockProvider;
  public readonly groups: GroupProvider;
  public readonly autoplay: AutoplayProvider;

  public client: any;
  public clientUserId: string | null = null;
  public initiated = false;
  public connector?: Connector;

  constructor(client: any, options: ManagerOptions<S>) {
    super();

    if (
      !client ||
      typeof client !== "object" ||
      Array.isArray(client) ||
      Array.isArray((client as { nodes?: unknown }).nodes)
    ) {
      throw new TypeError(
        "EchoLink Manager: First argument must be a Discord client instance: new EchoLink(client, options).",
      );
    }

    if (!options || !Array.isArray(options.nodes)) {
      throw new TypeError(
        "EchoLink Manager: options.nodes must be an array of Node configurations.",
      );
    }

    assertNoActiveManager();

    this.client = client;

    this.options = {
      defaultSearchPlatform: "ytsearch",
      autoResume: false,
      resumeTimeout: 60,
      autoSkip: true,
      ...options,
    };

    const resolvedId = this.resolveClientUserId(this.client);
    if (resolvedId) {
      this.clientUserId = resolvedId;
    }

    this.nodes = new NodeManager(this);
    this.players = new PlayerManager<TPlayer>(this);

    this.lyrics = new LyricsProvider();
    this.sponsorBlock = new SponsorBlockProvider();
    this.groups = new GroupProvider(this);
    this.autoplay = new AutoplayProvider(this);

    // Register configured audio nodes
    for (const nodeConfig of options.nodes) {
      this.nodes.addNode(nodeConfig);
    }

    if (options.connector) {
      this.use(options.connector, this.client);
    } else {
      const autoConnector = this.resolveConnectorFromClient(this.client);
      if (autoConnector) {
        this.use(autoConnector, this.client);
      }
    }

    if (typeof this.options.sendToShard !== "function") {
      throw new Error(
        "EchoLink Manager: options.sendToShard must be a function delivering gateway payloads to Discord shards (or pass a supported Discord client / options.connector).",
      );
    }

    // Attach internal protocol event dispatcher
    (this as any).on("nodeRaw", (node: INode, payload: unknown) => {
      this.handleNodeRaw(node, payload);
    });

    registerManager(this);
  }

  private resolveClientUserId(client: any = this.client): string | null {
    const rawId =
      client?.user?.id ??
      client?.botId ??
      client?.me?.id ??
      (client?.id !== undefined && client?.id !== null ? String(client.id) : null);
    return rawId ? String(rawId) : null;
  }

  /**
   * Initializes the manager using the attached Discord client and connects all configured audio nodes.
   */
  public async init(): Promise<this> {
    if (!this.clientUserId) {
      this.clientUserId = this.resolveClientUserId(this.client);
    }

    if (this.initiated) {
      return this;
    }

    for (const node of this.nodes.nodes.values()) {
      if (!node.connected) {
        node.connect().catch((err) => {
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
   * Attaches a Discord library connector to automatically route voice updates and dispatch packets.
   */
  public use(connector: Connector, client?: any): this {
    this.connector = connector;
    const resolvedClient = client ?? this.client;
    if (resolvedClient && !connector.getClient()) {
      (connector as unknown as { client: any }).client = resolvedClient;
    }
    if (!this.options.sendToShard) {
      this.options.sendToShard = (guildId: string, payload: any) => {
        connector.send(guildId, payload);
      };
    }
    connector.setManager(this as unknown as any);
    return this;
  }

  /**
   * Searches for tracks across configured audio nodes with automatic URL and platform detection.
   */
  public async search(
    query:
      | string
      | {
          query: string;
          source?: string;
          engine?: string;
          requester?: unknown;
          region?: string;
          nodeStrategy?: NodeSelectionStrategy<TNode>;
        },
    requester?: unknown,
  ): Promise<SearchResult> {
    let rawQuery: string;
    let explicitSource: string | undefined;
    let resolvedRequester = requester;
    let region: string | undefined;
    let nodeStrategy: NodeSelectionStrategy<TNode> | undefined;

    if (typeof query === "object" && query !== null) {
      rawQuery = query.query;
      explicitSource = query.source ?? query.engine;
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

  /**
   * Creates or returns an active player for the specified guild.
   */
  public createPlayer(options: PlayerCreateOptions): TPlayer {
    return this.players.create(options);
  }

  /**
   * Retrieves an active player for the specified guild ID.
   */
  public getPlayer(guildId: string): TPlayer | undefined {
    return this.players.get(guildId);
  }

  /**
   * Destroys an active player and frees server audio resources.
   */
  public async destroyPlayer(guildId: string, reason = "destroyed"): Promise<void> {
    this.sponsorBlock.clear(guildId);
    await this.players.destroy(guildId, reason);
  }

  /**
   * Universal Voice Update Handler.
   * Accepts Discord.js gateway packets, raw gateway dispatches, or direct voice state objects.
   */
  public handleVoiceUpdate(packet: unknown): void {
    if (!packet || typeof packet !== "object") return;

    const raw = packet as Record<string, any>;
    const type = raw.t ?? raw.type;
    const data = raw.d ?? raw.data ?? raw;

    // Handle VOICE_STATE_UPDATE
    if (
      type === "VOICE_STATE_UPDATE" ||
      (!type && (data.session_id || data.sessionId) && (data.user_id || data.userId || data.id))
    ) {
      const guildId = data.guild_id ?? data.guildId ?? data.guild?.id;
      if (!guildId) return;

      const player = this.players.get(guildId);
      if (!player) return;

      const userId = data.user_id ?? data.userId ?? data.id ?? data.member?.id;
      const channelId = data.channel_id !== undefined ? data.channel_id : (data.channelId ?? null);
      const sessionId = data.session_id ?? data.sessionId;

      const botId = this.clientUserId || this.client?.user?.id || (player as any)?.client?.user?.id;
      const isBot = userId && botId ? userId === botId : Boolean(sessionId && !userId);

      if (isBot) {
        if (!this.clientUserId && userId) {
          this.clientUserId = userId;
        }

        const oldChannelId = player.voiceChannelId;
        const newChannelId = channelId ?? null;

        // Channel move detection
        if (oldChannelId && newChannelId && oldChannelId !== newChannelId) {
          (player as any).voiceChannelMembers?.clear();
          (player as any).cancelEmptyTimer?.();
          (player as any).isEmpty = false;
          player.voiceChannel = null;
          player.voiceChannelId = newChannelId;
          (player as any).lastVoiceChannelId = newChannelId;
          const movePayload: PlayerMovePayload = {
            ...(player as any).buildContextPayload(true),
            oldVoiceChannelId: oldChannelId,
            newVoiceChannelId: newChannelId,
            reason: "externalMove",
            message: buildEventMessage("playerMove", {
              oldChannelId,
              newChannelId,
            }),
          };
          this.emit("playerMove", player, movePayload);

          // Automatically resolve new voice channel and evaluate occupancy in new voice channel
          queueMicrotask(() => {
            Promise.resolve((player as any).resolveChannels?.())
              .then(() => player.updateVoiceChannelOccupancy())
              .catch(() => {});
          });
        } else if (!oldChannelId && newChannelId) {
          // Initial bot connection to voice channel -> evaluate occupancy
          (player as any).voiceChannelMembers?.clear();
          (player as any).cancelEmptyTimer?.();
          (player as any).isEmpty = false;
          player.voiceChannel = null;
          player.voiceChannelId = newChannelId;
          (player as any).lastVoiceChannelId = newChannelId;
          queueMicrotask(() => {
            Promise.resolve((player as any).resolveChannels?.())
              .then(() => player.updateVoiceChannelOccupancy())
              .catch(() => {});
          });
        }

        // External disconnect detection (voice channel cleared without player being destroyed)
        if (
          oldChannelId &&
          newChannelId === null &&
          player.connected &&
          (player as any).state !== "DESTROYED"
        ) {
          (player as any).voiceChannelMembers?.clear();
          player.voiceChannel = null;
          player.disconnect("externalDisconnect").catch(() => {});
        }

        (player as any).voice.handleVoiceStateUpdate(data);
      } else {
        // Track occupant in internal voiceChannelMembers cache (for headless or custom gateway setups)
        if (userId && (player as any).voiceChannelMembers) {
          const isUserBot = Boolean(
            data.member?.user?.bot ?? data.member?.bot ?? data.user?.bot ?? false,
          );
          if (channelId && player.voiceChannelId && channelId === player.voiceChannelId) {
            (player as any).voiceChannelMembers.set(userId, { isBot: isUserBot });
          } else if (!channelId || channelId !== player.voiceChannelId) {
            (player as any).voiceChannelMembers.delete(userId);
          }
        }

        // Voice state update from another user -> recompute channel occupancy automatically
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

      const player = this.players.get(guildId);
      if (player) {
        (player as any).voice.handleVoiceServerUpdate(data);
      }
    }
  }

  /**
   * Helper to handle high-level voiceStateUpdate events from Discord libraries when not using a connector.
   * Can be passed directly: `client.on("voiceStateUpdate", (old, cur) => manager.handleVoiceStateUpdate(old, cur))`
   */
  public handleVoiceStateUpdate(oldState: any, newState?: any): void {
    const cur = newState ?? oldState;
    const prev = newState ? oldState : undefined;
    const guildId =
      cur?.guild?.id ?? cur?.guildId ?? cur?.guild_id ?? prev?.guild?.id ?? prev?.guildId;
    if (!guildId) return;

    const player = this.players.get(guildId);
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
   * Automatically detects and instantiates a framework connector when client is passed without explicit connector.
   */
  private resolveConnectorFromClient(client: any): Connector | null {
    if (!client || typeof client !== "object") return null;

    // Discord.js (client.guilds.cache, client.login / client.ws / client.isReady)
    if (
      client.guilds?.cache &&
      (client.login || client.ws || typeof client.isReady === "function")
    ) {
      return new DiscordJS(client);
    }

    // Oceanic.js (client.ready, client.guilds.get, client.shards)
    if (typeof client.ready === "boolean" && client.guilds?.get && client.shards) {
      return new OceanicJS(client);
    }

    // Eris (client.guilds.get, client.shards, client.connect)
    if (client.guilds?.get && client.shards && typeof client.connect === "function") {
      return new Eris(client);
    }

    // Discordeno (client.gateway?.calculateShardId, client.events)
    if (typeof client.gateway?.calculateShardId === "function" && client.events) {
      return new Discordeno(client);
    }

    // Seyfert (client.events?.values, client.botId || client.me)
    if (client.events?.values && (client.botId || client.me)) {
      return new Seyfert(client);
    }

    return null;
  }

  /**
   * Alias for handleVoiceUpdate matching standard client conventions.
   */
  public packetUpdate(packet: unknown): void {
    this.handleVoiceUpdate(packet);
  }

  /**
   * Transmits gateway voice payloads to Discord shards.
   */
  public sendToShard(guildId: string, payload: GuildShardPayload): void {
    this.options.sendToShard?.(guildId, payload);
  }

  /**
   * Shuts down all active players, disconnects audio nodes, and cleans up client state.
   */
  public async destroy(): Promise<void> {
    unregisterManager(this);

    for (const player of this.players.values()) {
      await player.destroy("shutdown").catch(() => {});
    }
    this.players.clear();

    for (const node of this.nodes.nodes.values()) {
      node.disconnect();
    }
    this.nodes.nodes.clear();
    this.connector?.destroy?.();
    this.initiated = false;
  }

  /**
   * Dispatches and normalizes incoming WebSocket messages from audio nodes.
   */
  private handleNodeRaw(node: INode, payload: unknown): void {
    if (!payload || typeof payload !== "object") return;

    const packet = payload as Record<string, any>;
    const op = packet.op;

    if (op === "playerUpdate") {
      const { guildId, state } = packet;
      const player = this.players.get(guildId);
      if (player) {
        if (typeof state.position === "number") {
          player.position = state.position;
          if (player.queue.current) {
            (player.queue.current as any).position = state.position;
          }
        }
        if (typeof state.connected === "boolean") player.connected = state.connected;
        if (typeof state.ping === "number") (player as any).ping = state.ping;

        this.emit("playerUpdate", player, state);

        // Continuous SponsorBlock segment skip check
        if (player.playing && player.position > 0) {
          this.sponsorBlock.checkPosition(player, player.position);
        }
      }
      return;
    }

    if (op === "event") {
      const type = packet.type;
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
            if ((player as any).sponsorBlockCategories?.length) {
              this.sponsorBlock.loadSegmentsForTrack(
                guildId,
                track,
                (player as any).sponsorBlockCategories,
              );
            }
            this.emit("trackStart", player, track);
          }
          break;
        }

        case "TrackEndEvent": {
          this.sponsorBlock.clear(guildId);
          const reason: TrackEndReason = packet.reason;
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

        case "LyricsFoundEvent": {
          this.emit("lyricsFound", player, packet.lyrics);
          break;
        }

        case "LyricsLineEvent": {
          this.emit("lyricsLine", player, packet.line, packet.index);
          break;
        }

        case "SponsorBlockSegmentSkipped":
        case "SponsorBlockSegmentSkippedEvent": {
          this.emit("sponsorBlockSkip", player, packet.segment);
          break;
        }

        default:
          break;
      }
    }
  }

  /**
   * Internal handler for track conclusion, repeat modes, queue advancement, and autoplay.
   */
  private async handleTrackEnd(
    player: TPlayer,
    _rawTrack: unknown,
    reason: TrackEndReason,
  ): Promise<void> {
    const current = player.queue.current;

    // Ignore replaced events because a new track has already been dispatched
    if (reason === "replaced") {
      this.emit("trackEnd", player, current, reason);
      return;
    }

    // When explicitly stopped or cleaned up, halt playback without advancing the queue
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
