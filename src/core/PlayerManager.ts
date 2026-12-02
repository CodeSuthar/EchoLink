/**
 * EchoLink - Player Manager
 *
 * Manages active player lifecycles across all Discord guilds.
 * Handles optimal node routing, custom class instantiation, and lifecycle event dispatch.
 */

import { Filters } from "../structures/Filters.ts";
import { Player } from "../structures/Player.ts";
import { Queue } from "../structures/Queue.ts";
import type { IManager, IPlayer, IQueue } from "../typings/contracts.ts";
import type { PlayerCreateOptions } from "../typings/options.ts";
import { MiniMap } from "../utils/MiniMap.ts";
import { Structure } from "../utils/Structure.ts";

export class PlayerManager<TPlayer extends IPlayer = IPlayer> extends MiniMap<string, TPlayer> {
  public readonly manager: IManager;

  constructor(manager: IManager) {
    super();
    this.manager = manager;
  }

  /** Returns all active players as an array */
  public get all(): TPlayer[] {
    return [...this.values()];
  }

  /** Alias for .all */
  public get toArray(): TPlayer[] {
    return this.all;
  }

  /** Returns all players currently playing audio */
  public get playingPlayers(): TPlayer[] {
    return this.all.filter((p) => p.playing);
  }

  /** Returns all idle players not currently playing audio */
  public get idlePlayers(): TPlayer[] {
    return this.all.filter((p) => !p.playing);
  }

  /** Returns all players that are currently paused */
  public get pausedPlayers(): TPlayer[] {
    return this.all.filter((p) => p.paused);
  }

  /** Self-reference for backwards compatibility with libraries accessing .players.players */
  public get players(): this {
    return this;
  }

  /**
   * Creates or retrieves a player for the specified guild.
   * If a custom Player class is supplied via options.structures.Player, it is instantiated.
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
      (typeof options.voiceChannelId !== "string" || options.voiceChannelId.trim().length === 0)
    ) {
      throw new TypeError(
        "EchoLink PlayerManager: PlayerCreateOptions#voiceChannelId must be a non-empty string.",
      );
    }
    if (
      options.textChannelId !== undefined &&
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

    const nodeManager = (this.manager as any).nodes;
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

    const structures = (this.manager as any).options?.structures;
    const CustomPlayer = structures?.Player ?? Structure.get("Player");
    const CustomQueue = structures?.Queue ?? Structure.get("Queue");
    const CustomFilters = structures?.Filters ?? Structure.get("Filters");

    let playerInstance: TPlayer;

    if (CustomPlayer && CustomPlayer !== Player) {
      // Allow custom player constructor
      playerInstance = new CustomPlayer(this.manager, targetNode, options);
    } else {
      let queueInstance: IQueue | undefined;
      const queueOptions = (this.manager as any).options?.queueOptions;

      if (CustomQueue && CustomQueue !== Queue) {
        queueInstance = new CustomQueue(undefined as any, queueOptions);
      }

      let filtersInstance: Filters | undefined;
      if (CustomFilters && CustomFilters !== Filters) {
        filtersInstance = new CustomFilters(undefined as any);
      }

      playerInstance = new Player(
        this.manager,
        targetNode,
        options,
        queueInstance ?? new Queue(undefined as any, queueOptions),
        filtersInstance ?? new Filters(undefined as any),
      ) as unknown as TPlayer;
    }

    // Assign player back references if created without it
    if ((playerInstance.queue as any)?.player === undefined) {
      (playerInstance.queue as any).player = playerInstance;
    }
    if ((playerInstance.filters as any)?.player === undefined) {
      (playerInstance.filters as any).player = playerInstance;
    }

    this.set(options.guildId, playerInstance);
    (this.manager as any).emit?.("playerCreate", playerInstance);

    return playerInstance;
  }

  /**
   * Destroys the player for a given guild and cleans up audio resources.
   * Returns true if a player was found and destroyed, false otherwise.
   */
  public async destroy(guildId: string, reason = "destroyed"): Promise<boolean> {
    const player = this.get(guildId);
    if (!player) return false;

    await player.destroy(reason);
    this.delete(guildId);
    return true;
  }

  /**
   * Destroys all active players and clears the collection.
   */
  public override async clear(): Promise<void> {
    if (this.size === 0) return;
    const playersToDestroy = [...this.values()];
    await Promise.all(playersToDestroy.map((p) => p.destroy("clear")));
    super.clear();
  }

  /**
   * Alias for clear() to gracefully destroy all players.
   */
  public async destroyAll(): Promise<void> {
    await this.clear();
  }

  /**
   * Returns all active players currently hosted on a specific node.
   */
  public filterByNode(nodeIdentifier: string): TPlayer[] {
    return [...this.values()].filter((p) => p.node.identifier === nodeIdentifier);
  }
}
