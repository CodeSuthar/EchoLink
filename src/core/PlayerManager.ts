/**
 * EchoLink - Player Manager
 *
 * Manages active player lifecycles across guilds with dependency-injected
 * custom subclasses via `options.structures`.
 */

import { Filters } from "../structures/Filters.ts";
import { Player } from "../structures/Player.ts";
import { Queue } from "../structures/Queue.ts";
import type { IManager, IPlayer, IQueue } from "../typings/contracts.ts";
import type { PlayerCreateOptions } from "../typings/options.ts";
import { MiniMap } from "../utils/MiniMap.ts";

export class PlayerManager<TPlayer extends IPlayer = IPlayer> extends MiniMap<string, TPlayer> {
  public readonly manager: IManager;

  constructor(manager: IManager) {
    super();
    this.manager = manager;
  }

  /** Returns all active players as an array. */
  public get all(): TPlayer[] {
    return [...this.values()];
  }

  /** Returns all players currently playing audio. */
  public get playingPlayers(): TPlayer[] {
    return this.all.filter((p) => p.playing);
  }

  /** Returns all idle players not currently playing audio. */
  public get idlePlayers(): TPlayer[] {
    return this.all.filter((p) => !p.playing);
  }

  /** Returns all players that are currently paused. */
  public get pausedPlayers(): TPlayer[] {
    return this.all.filter((p) => p.paused);
  }

  /**
   * Creates or retrieves an existing player for the specified guild.
   */
  public create(options: PlayerCreateOptions): TPlayer {
    if (
      !options?.guildId ||
      typeof options.guildId !== "string" ||
      options.guildId.trim().length === 0
    ) {
      throw new TypeError(
        "EchoLink PlayerManager: PlayerCreateOptions#guildId must be a non-empty string.",
      );
    }
    if (
      options.voiceChannelId !== undefined &&
      options.voiceChannelId !== null &&
      (typeof options.voiceChannelId !== "string" || options.voiceChannelId.trim().length === 0)
    ) {
      throw new TypeError(
        "EchoLink PlayerManager: PlayerCreateOptions#voiceChannelId must be a non-empty string.",
      );
    }
    if (
      options.textChannelId !== undefined &&
      options.textChannelId !== null &&
      (typeof options.textChannelId !== "string" || options.textChannelId.trim().length === 0)
    ) {
      throw new TypeError(
        "EchoLink PlayerManager: PlayerCreateOptions#textChannelId must be a non-empty string.",
      );
    }
    if (
      options.volume !== undefined &&
      (typeof options.volume !== "number" || options.volume < 0 || options.volume > 1000)
    ) {
      throw new TypeError(
        "EchoLink PlayerManager: PlayerCreateOptions#volume must be a number between 0 and 1000.",
      );
    }

    const existing = this.get(options.guildId);
    if (existing) {
      if (options.voiceChannelId && options.voiceChannelId !== existing.voiceChannelId) {
        existing.voiceChannelId = options.voiceChannelId;
      }
      if (options.textChannelId && options.textChannelId !== existing.textChannelId) {
        existing.textChannelId = options.textChannelId;
      }
      return existing;
    }

    const nodeManager = this.manager.nodes;
    let targetNode = options.node ? nodeManager.get(options.node) : null;

    if (!targetNode) {
      targetNode = nodeManager.getOptimalNode({
        guildId: options.guildId,
        region: options.region,
        strategy: options.nodeStrategy,
      });
    }

    if (!targetNode) {
      throw new Error(
        `EchoLink PlayerManager: No audio nodes are currently connected to host guild [${options.guildId}].`,
      );
    }

    const structures = (this.manager as { options?: { structures?: Record<string, any> } }).options
      ?.structures;
    const CustomPlayer = structures?.Player;
    const CustomQueue = structures?.Queue;
    const CustomFilters = structures?.Filters;

    let playerInstance: TPlayer;

    if (CustomPlayer && CustomPlayer !== Player) {
      playerInstance = new CustomPlayer(this.manager, targetNode, options);
    } else {
      const queueOptions = (this.manager as { options?: { queueOptions?: unknown } }).options
        ?.queueOptions;

      const queueInstance: IQueue | undefined =
        CustomQueue && CustomQueue !== Queue
          ? new CustomQueue(undefined as any, queueOptions)
          : undefined;

      const filtersInstance: Filters | undefined =
        CustomFilters && CustomFilters !== Filters
          ? new CustomFilters(undefined as any)
          : undefined;

      playerInstance = new Player(
        this.manager,
        targetNode,
        options,
        queueInstance ?? new Queue(undefined as any, queueOptions as any),
        filtersInstance ?? new Filters(undefined as any),
      ) as unknown as TPlayer;
    }

    if ((playerInstance.queue as { player?: unknown })?.player === undefined) {
      (playerInstance.queue as { player?: unknown }).player = playerInstance;
    }
    if ((playerInstance.filters as { player?: unknown })?.player === undefined) {
      (playerInstance.filters as { player?: unknown }).player = playerInstance;
    }

    this.set(options.guildId, playerInstance);
    (this.manager as { _seedPlayerOccupancy?: (player: TPlayer) => void })._seedPlayerOccupancy?.(
      playerInstance,
    );
    (this.manager as { emit?: Function }).emit?.("playerCreate", playerInstance);

    return playerInstance;
  }

  /** Destroys the player for a given guild and frees node resources. */
  public async destroy(guildId: string, reason = "destroyed"): Promise<boolean> {
    const player = this.get(guildId);
    if (!player) return false;

    await player.destroy(reason);
    this.delete(guildId);
    return true;
  }

  /** Gracefully destroys all active players and clears the collection. */
  public override async clear(): Promise<void> {
    if (this.size === 0) return;
    const playersToDestroy = [...this.values()];
    await Promise.all(playersToDestroy.map((p) => p.destroy("clear")));
    super.clear();
  }

  public async destroyAll(): Promise<void> {
    await this.clear();
  }

  /** Returns all active players currently hosted on a specific node. */
  public filterByNode(nodeIdentifier: string): TPlayer[] {
    return [...this.values()].filter((p) => p.node.identifier === nodeIdentifier);
  }
}
