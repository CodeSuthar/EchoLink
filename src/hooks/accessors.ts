import type { EchoLink } from "../core/EchoLink.ts";
import type { AudioMixer } from "../modules/AudioMixer.ts";
import type { VoiceReceiver, VoiceReceiverOptions } from "../modules/VoiceReceiver.ts";
import type { LyricsProvider } from "../providers/LyricsProvider.ts";
import type { SponsorBlockProvider } from "../providers/SponsorBlockProvider.ts";
import type { Filters } from "../structures/Filters.ts";
import type { SearchResult } from "../structures/SearchResult.ts";
import type {
  IManager,
  INode,
  IPlayer,
  IPlayerManager,
  IQueue,
  ITrack,
} from "../typings/contracts.ts";
import type { PlayerCreateOptions } from "../typings/options.ts";
import { getActiveManager, resolveGuildId } from "./registry.ts";
import type {
  GuildResolvable,
  RegisteredFilters,
  RegisteredManager,
  RegisteredNode,
  RegisteredNodeManager,
  RegisteredPlayer,
  RegisteredPlayerManager,
  RegisteredQueue,
  SearchQueryOptions,
} from "./types.ts";

function isDestroyedPlayer(player: IPlayer | undefined): boolean {
  return Boolean(player && (player as { state?: string }).state === "DESTROYED");
}

/** Retrieves the active primary EchoLink Manager (or validates an explicit manager). */
export function useEchoLink<TManager extends IManager = RegisteredManager>(
  manager?: TManager,
): TManager {
  return getActiveManager(manager) as TManager;
}

/** Retrieves the `PlayerManager` collection controller from the active EchoLink instance. */
export function usePlayerManager<TPlayerManager extends IPlayerManager = RegisteredPlayerManager>(
  manager?: IManager,
): TPlayerManager {
  return getActiveManager(manager).players as TPlayerManager;
}

/** Retrieves the `NodeManager` cluster controller from the active EchoLink instance. */
export function useNodeManager<TNodeManager = RegisteredNodeManager>(
  manager?: IManager,
): TNodeManager {
  return getActiveManager(manager).nodes as TNodeManager;
}

/** Retrieves an existing guild `Player` or `undefined` if none exists. */
export function usePlayer<TPlayer extends IPlayer = RegisteredPlayer>(
  guildOrId: GuildResolvable,
  manager?: IManager,
): TPlayer | undefined {
  const target = getActiveManager(manager);
  const guildId = resolveGuildId(guildOrId);
  if (!guildId) return undefined;

  const player = target.players.get(guildId);
  if (!player || isDestroyedPlayer(player)) {
    return undefined;
  }
  return player as TPlayer;
}

/** Creates or returns an active guild `Player`. */
export function createPlayer<TPlayer extends IPlayer = RegisteredPlayer>(
  options: PlayerCreateOptions,
  manager?: IManager,
): TPlayer {
  return getActiveManager(manager).createPlayer(options) as TPlayer;
}

/** Destroys an active guild `Player` and clears associated resources. */
export async function destroyPlayer(
  guildOrId: GuildResolvable,
  reason = "destroyed",
  manager?: IManager,
): Promise<boolean> {
  const target = getActiveManager(manager);
  const guildId = resolveGuildId(guildOrId);
  if (!guildId) return false;

  const existed = Boolean(target.getPlayer(guildId));
  await target.destroyPlayer(guildId, reason);
  return existed;
}

/** Searches tracks, playlists, or URLs via EchoLink. */
export async function search<TNode extends INode = RegisteredNode>(
  query: string | SearchQueryOptions<TNode>,
  requester?: unknown,
  manager?: EchoLink,
): Promise<SearchResult> {
  const target = getActiveManager(manager) as EchoLink;
  return target.search(query as string | SearchQueryOptions<INode>, requester);
}

/** Retrieves an existing guild `Queue`. */
export function useQueue<TQueue extends IQueue = RegisteredQueue>(
  guildOrId: GuildResolvable,
  manager?: IManager,
): TQueue | undefined {
  return usePlayer(guildOrId, manager)?.queue as TQueue | undefined;
}

/** Retrieves the currently playing `ITrack` for a guild. */
export function useTrack<TTrack extends ITrack = ITrack>(
  guildOrId: GuildResolvable,
  manager?: IManager,
): TTrack | null | undefined {
  return usePlayer(guildOrId, manager)?.current as TTrack | null | undefined;
}

/** Retrieves an existing guild `Filters` controller. */
export function useFilters<TFilters extends Filters = RegisteredFilters>(
  guildOrId: GuildResolvable,
  manager?: IManager,
): TFilters | undefined {
  return usePlayer(guildOrId, manager)?.filters as TFilters | undefined;
}

/** Retrieves a registered audio `Node` by identifier. */
export function useNode<TNode extends INode = RegisteredNode>(
  identifier: string,
  manager?: IManager,
): TNode | undefined {
  const target = getActiveManager(manager);
  if (!identifier || typeof identifier !== "string") {
    return undefined;
  }
  const nodes = target.nodes as { get?: (id: string) => INode | undefined };
  return (typeof nodes?.get === "function" ? nodes.get(identifier) : undefined) as
    | TNode
    | undefined;
}

/** Retrieves the `LyricsProvider` from the active EchoLink instance. */
export function useLyrics(manager?: EchoLink): LyricsProvider {
  return (getActiveManager(manager) as EchoLink).lyrics;
}

/** Retrieves the `SponsorBlockProvider` from the active EchoLink instance. */
export function useSponsorBlock(manager?: EchoLink): SponsorBlockProvider {
  return (getActiveManager(manager) as EchoLink).sponsorBlock;
}

/** Retrieves the NodeLink `AudioMixer` controller for an active guild player. */
export function useMixer(guildOrId: GuildResolvable, manager?: IManager): AudioMixer | undefined {
  const player = usePlayer(guildOrId, manager) as (IPlayer & { mixer?: AudioMixer }) | undefined;
  return player?.mixer;
}

/** Creates or retrieves a NodeLink `VoiceReceiver` for an active guild player. */
export function useVoiceReceiver(
  guildOrId: GuildResolvable,
  options?: VoiceReceiverOptions,
  manager?: IManager,
): VoiceReceiver | undefined {
  const player = usePlayer(guildOrId, manager) as
    | (IPlayer & { voice?: { createReceiver?: (o?: VoiceReceiverOptions) => VoiceReceiver } })
    | undefined;
  return player?.voice?.createReceiver?.(options);
}

/**
 * Creates a bound set of hooks scoped specifically to a given `EchoLink` instance
 * (ideal for multi-instance or multi-cluster bots).
 */
export function createHooks<TManager extends EchoLink = RegisteredManager>(instance: TManager) {
  return {
    useEchoLink: () => instance,
    usePlayerManager: () => instance.players,
    useNodeManager: () => instance.nodes,
    usePlayer: <TPlayer extends IPlayer = RegisteredPlayer>(guildOrId: GuildResolvable) =>
      usePlayer<TPlayer>(guildOrId, instance),
    createPlayer: <TPlayer extends IPlayer = RegisteredPlayer>(options: PlayerCreateOptions) =>
      createPlayer<TPlayer>(options, instance),
    destroyPlayer: (guildOrId: GuildResolvable, reason?: string) =>
      destroyPlayer(guildOrId, reason, instance),
    search: <TNode extends INode = RegisteredNode>(
      query: string | SearchQueryOptions<TNode>,
      requester?: unknown,
    ) => search<TNode>(query, requester, instance),
    useQueue: <TQueue extends IQueue = RegisteredQueue>(guildOrId: GuildResolvable) =>
      useQueue<TQueue>(guildOrId, instance),
    useTrack: <TTrack extends ITrack = ITrack>(guildOrId: GuildResolvable) =>
      useTrack<TTrack>(guildOrId, instance),
    useFilters: <TFilters extends Filters = RegisteredFilters>(guildOrId: GuildResolvable) =>
      useFilters<TFilters>(guildOrId, instance),
    useNode: <TNode extends INode = RegisteredNode>(identifier: string) =>
      useNode<TNode>(identifier, instance),
    useLyrics: () => instance.lyrics,
    useSponsorBlock: () => instance.sponsorBlock,
    useMixer: (guildOrId: GuildResolvable) => useMixer(guildOrId, instance),
    useVoiceReceiver: (guildOrId: GuildResolvable, options?: VoiceReceiverOptions) =>
      useVoiceReceiver(guildOrId, options, instance),
  };
}
