/**
 * EchoLink - NodeManager
 *
 * Manages the cluster of audio nodes, configurable load-balancing strategies
 * (defaulting to Least-Load Balancing), and throttled failover player migration.
 */

import { Node } from "../structures/Node.ts";
import type { IManager, INode } from "../typings/contracts.ts";
import type {
  ManagerOptions,
  NodeOptions,
  NodeSelectionContext,
  NodeSelectionStrategy,
  NodeSelectionStrategyName,
} from "../typings/options.ts";
import { MiniMap } from "../utils/MiniMap.ts";
import { ThrottledQueue } from "../utils/ThrottledQueue.ts";

export interface NodeSelectOptions extends NodeSelectionContext {
  strategy?: NodeSelectionStrategy<Node>;
}

const DEFAULT_MAX_CPU_LOAD = 80;
const DEFAULT_MAX_MEMORY_USAGE = 90;

export class NodeManager {
  public readonly nodes = new MiniMap<string, Node>();
  public readonly manager: IManager;
  private readonly migrationQueue: ThrottledQueue;
  private _strategyOverride?: NodeSelectionStrategy<Node>;
  private _roundRobinIndex = 0;

  constructor(manager: IManager) {
    this.manager = manager;
    // Throttled failover pool: max 5 concurrent migrations, 50ms backpressure delay
    this.migrationQueue = new ThrottledQueue({
      concurrency: 5,
      backpressureDelayMs: 50,
    });
  }

  /**
   * Active node selection strategy (defaults to `"leastLoad"`).
   */
  public get strategy(): NodeSelectionStrategy<Node> {
    if (this._strategyOverride !== undefined) {
      return this._strategyOverride;
    }
    const mgrOpts = (this.manager as { options?: ManagerOptions }).options;
    return (
      (mgrOpts?.nodeSelectionStrategy as NodeSelectionStrategy<Node> | undefined) ??
      (mgrOpts?.nodeOptions?.selectionStrategy as NodeSelectionStrategy<Node> | undefined) ??
      "leastLoad"
    );
  }

  /**
   * Dynamically sets the active node selection strategy at runtime.
   */
  public setStrategy(strategy: NodeSelectionStrategy<Node>): this {
    this._strategyOverride = strategy;
    return this;
  }

  /** Registers and initializes a new Node */
  public addNode(options: NodeOptions): Node {
    const node = new Node(this.manager, options);
    this.nodes.set(node.identifier, node);
    return node;
  }

  /** Removes and disconnects a Node */
  public removeNode(identifier: string): boolean {
    const node = this.nodes.get(identifier);
    if (!node) return false;

    node.disconnect();
    return this.nodes.delete(identifier);
  }

  /** Gets a node by identifier */
  public get(identifier: string): Node | undefined {
    return this.nodes.get(identifier);
  }

  /** Returns all connected nodes */
  public get connectedNodes(): Node[] {
    return this.nodes.filter((node) => node.connected).map((node) => node);
  }

  /** Alias for connectedNodes */
  public get onlineNodes(): Node[] {
    return this.connectedNodes;
  }

  /** Returns all registered nodes as an array */
  public get all(): Node[] {
    return [...this.nodes.values()];
  }

  /** Sorts connected nodes by least load / penalties */
  public leastUsedNodes(sortKey: "players" | "cpu" | "memory" = "players"): Node[] {
    const available = this.connectedNodes;

    return available.sort((a, b) => {
      if (sortKey === "cpu") {
        return (a.stats?.cpu?.systemLoad ?? 0) - (b.stats?.cpu?.systemLoad ?? 0);
      }
      if (sortKey === "memory") {
        return (a.stats?.memory?.used ?? 0) - (b.stats?.memory?.used ?? 0);
      }
      return a.getPenalties() - b.getPenalties();
    });
  }

  /** Returns the single least loaded healthy node */
  public leastLoadNodes(options?: Omit<NodeSelectOptions, "strategy">): Node | undefined {
    return this.getOptimalNode({ ...options, strategy: "leastLoad" });
  }

  /**
   * Returns all connected nodes filtered and ranked according to the given or configured strategy.
   */
  public selectNodes(optionsOrStrategy?: NodeSelectionStrategy<Node> | NodeSelectOptions): Node[] {
    const opts: NodeSelectOptions =
      typeof optionsOrStrategy === "string" || typeof optionsOrStrategy === "function"
        ? { strategy: optionsOrStrategy }
        : (optionsOrStrategy ?? {});

    const activeStrategy = opts.strategy ?? this.strategy;
    let candidates = this.connectedNodes;

    if (opts.exclude?.length) {
      const excluded = new Set(opts.exclude);
      candidates = candidates.filter((node) => !excluded.has(node.identifier));
    }

    if (candidates.length === 0) return [];

    const mgrOpts = (this.manager as { options?: ManagerOptions }).options;
    const nodeOpts = mgrOpts?.nodeOptions;
    if (nodeOpts?.avoidUnhealthyNodes) {
      const maxCpu = nodeOpts.maxCpuLoad ?? DEFAULT_MAX_CPU_LOAD;
      const maxMem = nodeOpts.maxMemoryUsage ?? DEFAULT_MAX_MEMORY_USAGE;
      const healthy = candidates.filter((node) => {
        if (!node.stats) return true;
        const cpuPercent = (node.stats.cpu?.systemLoad ?? 0) * 100;
        const allocated = node.stats.memory?.allocated ?? 0;
        const memPercent = allocated > 0 ? ((node.stats.memory?.used ?? 0) / allocated) * 100 : 0;
        return cpuPercent < maxCpu && memPercent < maxMem;
      });
      if (healthy.length > 0) {
        candidates = healthy;
      }
    }

    if (opts.region) {
      const targetRegion = opts.region.trim().toLowerCase();
      const regionMatches = candidates.filter((node) =>
        (node.options.regions ?? []).some((r) => r.trim().toLowerCase() === targetRegion),
      );
      if (regionMatches.length > 0) {
        candidates = regionMatches;
      }
    }

    if (typeof activeStrategy === "function") {
      const chosen = activeStrategy(candidates, {
        guildId: opts.guildId,
        region: opts.region,
        exclude: opts.exclude,
      });
      if (!chosen) return [];
      return [chosen, ...candidates.filter((n) => n !== chosen)];
    }

    return this.sortByStrategy(candidates, activeStrategy);
  }

  /**
   * Selects the optimal connected node using the configured or overridden strategy.
   * Defaults to the `"leastLoad"` weighted penalty balancing algorithm.
   */
  public getOptimalNode(
    optionsOrStrategy?: NodeSelectionStrategy<Node> | NodeSelectOptions,
  ): Node | undefined {
    const ranked = this.selectNodes(optionsOrStrategy);
    return ranked[0];
  }

  private sortByStrategy(candidates: Node[], strategy: NodeSelectionStrategyName): Node[] {
    if (candidates.length <= 1) return candidates;

    const sorted = [...candidates];
    const getPlayerCount = (node: Node): number =>
      node.stats?.players ?? this.manager.players.filterByNode(node.identifier).length;

    switch (strategy) {
      case "roundRobin": {
        const start = this._roundRobinIndex % sorted.length;
        this._roundRobinIndex = (start + 1) % sorted.length;
        return [...sorted.slice(start), ...sorted.slice(0, start)];
      }
      case "random": {
        const idx = Math.floor(Math.random() * sorted.length);
        const picked = sorted[idx];
        return picked ? [picked, ...sorted.filter((_, i) => i !== idx)] : sorted;
      }
      case "leastPlayers":
        return sorted.sort((a, b) => getPlayerCount(a) - getPlayerCount(b));
      case "playingPlayers":
        return sorted.sort(
          (a, b) => (a.stats?.playingPlayers ?? 0) - (b.stats?.playingPlayers ?? 0),
        );
      case "cpu":
      case "cpuSystem":
        return sorted.sort(
          (a, b) => (a.stats?.cpu?.systemLoad ?? 0) - (b.stats?.cpu?.systemLoad ?? 0),
        );
      case "cpuLavalink":
        return sorted.sort(
          (a, b) => (a.stats?.cpu?.lavalinkLoad ?? 0) - (b.stats?.cpu?.lavalinkLoad ?? 0),
        );
      case "memory":
        return sorted.sort((a, b) => (a.stats?.memory?.used ?? 0) - (b.stats?.memory?.used ?? 0));
      case "latency":
        return sorted.sort((a, b) => {
          const latA = a.latency >= 0 ? a.latency : Number.POSITIVE_INFINITY;
          const latB = b.latency >= 0 ? b.latency : Number.POSITIVE_INFINITY;
          return latA !== latB ? latA - latB : a.getPenalties() - b.getPenalties();
        });
      case "uptime":
        return sorted.sort((a, b) => (b.stats?.uptime ?? 0) - (a.stats?.uptime ?? 0));
      case "priority":
        return sorted.sort((a, b) => {
          const prioDiff = (b.options.priority ?? 0) - (a.options.priority ?? 0);
          return prioDiff !== 0 ? prioDiff : a.getPenalties() - b.getPenalties();
        });
      case "region":
      case "penalty":
      case "leastLoad":
        return sorted.sort((a, b) => a.getPenalties() - b.getPenalties());
    }
  }

  /** Migrates an individual player to a target node safely */
  public async migratePlayer(
    player: {
      guildId: string;
      node: INode;
      playing: boolean;
      paused: boolean;
      position: number;
      connect: Function;
      play: Function;
      pause: Function;
      seek: Function;
      queue: { current: unknown };
      filters: { buildPayload: Function };
    },
    targetNode: Node,
  ): Promise<boolean> {
    return this.migrationQueue.add(async () => {
      const oldNode = player.node;
      if (!targetNode.connected || targetNode.identifier === oldNode.identifier) {
        return false;
      }

      // 1. Destroy player on the failing/old node if session is valid
      if (oldNode.sessionId) {
        try {
          const rest = (oldNode as unknown as { rest: { destroyPlayer: Function } }).rest;
          await rest.destroyPlayer(oldNode.sessionId, player.guildId);
        } catch {}
      }

      // 2. Reassign node
      (player as unknown as { node: INode }).node = targetNode;

      // 3. Connect to voice on new node
      await player.connect();

      // 4. Restore track, position, paused state, and filters
      if (player.queue.current) {
        await player.play();
        if (player.position > 0) {
          await player.seek(player.position);
        }
        if (player.paused) {
          await player.pause(true);
        }
      }

      return true;
    });
  }
}
