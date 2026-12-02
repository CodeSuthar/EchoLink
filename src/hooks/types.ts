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
 *
 * When left unaugmented, all hooks infer EchoLink's built-in classes (`EchoLink`, `Player`, `Queue`, etc.).
 *
 * @example
 * ```ts
 * declare module "echolink.js" {
 *   interface EchoLinkCustomTypes {
 *     EchoLink: CustomEchoLink;
 *     Player: CustomPlayer;
 *     Queue: CustomQueue;
 *   }
 * }
 * ```
 */
// biome-ignore lint/suspicious/noEmptyInterface: Intended for TypeScript module augmentation by consumers.
export interface EchoLinkCustomTypes {}

/** Resolved concrete EchoLink type for hooks (defaults to `EchoLink`). */
export type RegisteredManager = EchoLinkCustomTypes extends {
  EchoLink: infer E extends IManager;
}
  ? E
  : EchoLinkCustomTypes extends {
        Manager: infer M extends IManager;
      }
    ? M
    : EchoLink;

/** Resolved concrete Player type for hooks (defaults to `Player`). */
export type RegisteredPlayer = EchoLinkCustomTypes extends {
  Player: infer P extends IPlayer;
}
  ? P
  : Player;

/** Resolved concrete Queue type for hooks (defaults to `Queue`). */
export type RegisteredQueue = EchoLinkCustomTypes extends {
  Queue: infer Q extends IQueue;
}
  ? Q
  : Queue;

/** Resolved concrete Filters type for hooks (defaults to `Filters`). */
export type RegisteredFilters = EchoLinkCustomTypes extends {
  Filters: infer F extends Filters;
}
  ? F
  : Filters;

/** Resolved concrete Node type for hooks (defaults to `Node`). */
export type RegisteredNode = EchoLinkCustomTypes extends {
  Node: infer N extends INode;
}
  ? N
  : Node;

/** Resolved concrete NodeManager type for hooks (defaults to `NodeManager`). */
export type RegisteredNodeManager = EchoLinkCustomTypes extends {
  NodeManager: infer NM;
}
  ? NM
  : NodeManager;

/** Resolved concrete PlayerManager type for hooks (defaults to `PlayerManager<RegisteredPlayer>`). */
export type RegisteredPlayerManager = EchoLinkCustomTypes extends {
  PlayerManager: infer PM extends IPlayerManager;
}
  ? PM
  : PlayerManager<RegisteredPlayer>;

/**
 * Compatible guild object shape across Discord.js, Oceanic.js, Eris, Discordeno, Seyfert, and interactions.
 */
export interface GuildObjectLike {
  readonly id?: string | number | bigint;
  readonly guildId?: string | number | bigint;
  readonly guild?: { readonly id?: string | number | bigint } | null;
}

/** Accepts either a guild ID string or a framework guild/interaction/voice-state object. */
export type GuildResolvable = string | GuildObjectLike;

/** Structured query options accepted by the top-level `search()` hook. */
export interface SearchQueryOptions<TNode extends INode = RegisteredNode> {
  query: string;
  source?: string;
  engine?: string;
  requester?: unknown;
  region?: string;
  nodeStrategy?: NodeSelectionStrategy<TNode>;
}
