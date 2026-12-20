import type { EchoLink } from "../core/EchoLink.ts";
import type { NodeManager } from "../core/NodeManager.ts";
import type { PlayerManager } from "../core/PlayerManager.ts";
import type { Filters } from "../structures/Filters.ts";
import type { Node } from "../structures/Node.ts";
import type { Player } from "../structures/Player.ts";
import type { Queue } from "../structures/Queue.ts";
import type { IManager, INode, IPlayer, IPlayerManager, IQueue } from "../typings/contracts.ts";
import type { NodeSelectionStrategy } from "../typings/options.ts";

/**
 * Optional module augmentation interface for registering custom EchoLink subclasses globally.
 */
// biome-ignore lint/suspicious/noEmptyInterface: Intended for TypeScript module augmentation by consumers.
export interface EchoLinkCustomTypes {}

export type RegisteredManager = EchoLinkCustomTypes extends {
  EchoLink: infer E extends IManager;
}
  ? E
  : EchoLink;

export type RegisteredPlayer = EchoLinkCustomTypes extends {
  Player: infer P extends IPlayer;
}
  ? P
  : Player;

export type RegisteredQueue = EchoLinkCustomTypes extends {
  Queue: infer Q extends IQueue;
}
  ? Q
  : Queue;

export type RegisteredFilters = EchoLinkCustomTypes extends {
  Filters: infer F extends Filters;
}
  ? F
  : Filters;

export type RegisteredNode = EchoLinkCustomTypes extends {
  Node: infer N extends INode;
}
  ? N
  : Node;

export type RegisteredNodeManager = EchoLinkCustomTypes extends {
  NodeManager: infer NM;
}
  ? NM
  : NodeManager;

export type RegisteredPlayerManager = EchoLinkCustomTypes extends {
  PlayerManager: infer PM extends IPlayerManager;
}
  ? PM
  : PlayerManager<RegisteredPlayer>;

/** Compatible guild object shape accepted by hooks (`string` ID or guild-like object). */
export interface GuildObjectLike {
  readonly id?: string | number | bigint;
  readonly guildId?: string | number | bigint;
  readonly guild?: { readonly id?: string | number | bigint } | null;
}

export type GuildResolvable = string | GuildObjectLike;

/** Structured query options accepted by the top-level `search()` hook and `manager.search()`. */
export interface SearchQueryOptions<TNode extends INode = RegisteredNode> {
  query: string;
  source?: string;
  engine?: string;
  type?: string;
  requester?: unknown;
  region?: string;
  nodeStrategy?: NodeSelectionStrategy<TNode>;
}
