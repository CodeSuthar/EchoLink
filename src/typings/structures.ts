import type { Filters } from "../structures/Filters.ts";
import type { INode, IPlayer, IQueue } from "./contracts.ts";

/** Class constructor helper type */
export type Constructor<T = object> = new (...args: any[]) => T;

/** Optional structure customization registry */
export interface StructureConfig<
  P extends IPlayer = IPlayer,
  Q extends IQueue = IQueue,
  N extends INode = INode,
  F extends Filters = Filters,
> {
  Player?: Constructor<P>;
  Queue?: Constructor<Q>;
  Node?: Constructor<N>;
  Filters?: Constructor<F>;
}

/** Resolves the Queue type from structure configuration or falls back to standard Queue contract */
export type ExtractQueue<S> = S extends { Queue: Constructor<infer Q> }
  ? Q extends IQueue
    ? Q
    : IQueue
  : IQueue;

/** Resolves the Node type from structure configuration or falls back to standard Node contract */
export type ExtractNode<S> = S extends { Node: Constructor<infer N> }
  ? N extends INode
    ? N
    : INode
  : INode;

/** Resolves the Filters type from structure configuration or falls back to standard Filters class */
export type ExtractFilters<S> = S extends { Filters: Constructor<infer F> }
  ? F extends Filters
    ? F
    : Filters
  : Filters;

/** Resolves the Player type from structure configuration, propagating custom Queue and Filters if present */
export type ExtractPlayer<
  S,
  _TQ extends IQueue = ExtractQueue<S>,
  _TF extends Filters = ExtractFilters<S>,
> = S extends {
  Player: Constructor<infer P>;
}
  ? P extends IPlayer
    ? P
    : IPlayer
  : IPlayer;
