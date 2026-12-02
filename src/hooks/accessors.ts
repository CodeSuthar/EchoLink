import type { EchoLink } from "../core/EchoLink.ts";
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

/**
 * Retrieves the active EchoLink `Manager` instance without creating a new one.
 */
export function useEchoLink<TManager extends IManager = RegisteredManager>(): TManager {
  return getActiveManager() as TManager;
}

/**
 * Retrieves the `PlayerManager` collection controller from the active EchoLink `Manager`.
 */
export function usePlayerManager<
  TPlayerManager extends IPlayerManager = RegisteredPlayerManager,
>(): TPlayerManager {
  return getActiveManager().players as TPlayerManager;
}

/**
 * Retrieves the `NodeManager` cluster controller from the active EchoLink `Manager`.
 */
export function useNodeManager<TNodeManager = RegisteredNodeManager>(): TNodeManager {
  return getActiveManager().nodes as TNodeManager;
}

/**
 * Retrieves an existing `Player` for a guild by guild ID or compatible guild object.
 * Returns `undefined` when no player currently exists for that guild.
 */
export function usePlayer<TPlayer extends IPlayer = RegisteredPlayer>(
  guildOrId: GuildResolvable,
): TPlayer | undefined {
  const manager = getActiveManager();
  const guildId = resolveGuildId(guildOrId);
  if (!guildId) return undefined;

  const player = manager.players.get(guildId);
  if (!player || isDestroyedPlayer(player)) {
    return undefined;
  }
  return player as TPlayer;
}

/**
 * Creates or returns an active `Player` for the guild specified in `options`.
 */
export function createPlayer<TPlayer extends IPlayer = RegisteredPlayer>(
  options: PlayerCreateOptions,
): TPlayer {
  return getActiveManager().createPlayer(options) as TPlayer;
}

/**
 * Destroys an active guild `Player`, frees server audio resources, and clears SponsorBlock state.
 * Accepts a guild ID or compatible guild object. Returns `true` if an active player was destroyed.
 */
export async function destroyPlayer(
  guildOrId: GuildResolvable,
  reason = "destroyed",
): Promise<boolean> {
  const manager = getActiveManager();
  const guildId = resolveGuildId(guildOrId);
  if (!guildId) return false;

  const existed = Boolean(manager.getPlayer(guildId));
  await manager.destroyPlayer(guildId, reason);
  return existed;
}

/**
 * Searches for tracks, playlists, or URLs using the active EchoLink instance.
 */
export async function search<TNode extends INode = RegisteredNode>(
  query: string | SearchQueryOptions<TNode>,
  requester?: unknown,
): Promise<SearchResult> {
  const manager = getActiveManager() as EchoLink;
  return manager.search(query as string | SearchQueryOptions<INode>, requester);
}

/**
 * Retrieves an existing `Queue` for a guild by guild ID or compatible guild object.
 * Returns `undefined` when no active player exists for that guild.
 */
export function useQueue<TQueue extends IQueue = RegisteredQueue>(
  guildOrId: GuildResolvable,
): TQueue | undefined {
  return usePlayer(guildOrId)?.queue as TQueue | undefined;
}

/**
 * Retrieves the currently playing `Track` for a guild (`usePlayer(guildOrId)?.current`).
 */
export function useTrack<TTrack extends ITrack = ITrack>(
  guildOrId: GuildResolvable,
): TTrack | null | undefined {
  return usePlayer(guildOrId)?.current as TTrack | null | undefined;
}

/**
 * Retrieves an existing `Filters` controller for a guild by guild ID or compatible guild object.
 * Returns `undefined` when no active player exists for that guild.
 */
export function useFilters<TFilters extends Filters = RegisteredFilters>(
  guildOrId: GuildResolvable,
): TFilters | undefined {
  return usePlayer(guildOrId)?.filters as TFilters | undefined;
}

/**
 * Retrieves an existing registered audio `Node` by its identifier.
 * Returns `undefined` if no node with that identifier is registered.
 */
export function useNode<TNode extends INode = RegisteredNode>(
  identifier: string,
): TNode | undefined {
  const manager = getActiveManager();
  if (!identifier || typeof identifier !== "string") {
    return undefined;
  }
  const nodes = manager.nodes as { get?: (id: string) => INode | undefined };
  return (typeof nodes?.get === "function" ? nodes.get(identifier) : undefined) as
    | TNode
    | undefined;
}

/**
 * Retrieves the `LyricsProvider` from the active EchoLink instance.
 */
export function useLyrics(): LyricsProvider {
  return (getActiveManager() as EchoLink).lyrics;
}

/**
 * Retrieves the `SponsorBlockProvider` from the active EchoLink instance.
 */
export function useSponsorBlock(): SponsorBlockProvider {
  return (getActiveManager() as EchoLink).sponsorBlock;
}
