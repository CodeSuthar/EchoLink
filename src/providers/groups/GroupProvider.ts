/**
 * EchoLink - Player Group Provider
 *
 * Implements multi-guild player grouping and synchronized playback:
 * - Native: Interacts with NodeLink /groups API endpoints.
 * - Client Fallback: Orchestrates parallel player calls across group members
 *   via Promise.allSettled() for vanilla Lavalink clusters.
 */

import type { IManager, IPlayer } from "../../typings/contracts.ts";

export interface GroupState {
  id: string;
  guildIds: string[];
}

export class GroupProvider {
  private readonly manager: IManager;
  private readonly clientGroups = new Map<string, Set<string>>();

  constructor(manager: IManager) {
    this.manager = manager;
  }

  /** Creates or updates a group of players */
  public async createGroup(groupId: string, guildIds: string[]): Promise<GroupState> {
    const primaryNode = (this.manager as unknown as { nodes: { first: Function } }).nodes.first();

    if (primaryNode?.isNodeLink && primaryNode.sessionId) {
      try {
        await primaryNode.rest.request(`/sessions/${primaryNode.sessionId}/groups`, {
          method: "POST",
          body: JSON.stringify({ id: groupId, guildIds }),
        });
        return { id: groupId, guildIds };
      } catch {}
    }

    // Client fallback
    const set = new Set(guildIds);
    this.clientGroups.set(groupId, set);
    return { id: groupId, guildIds: [...set] };
  }

  /** Synchronously pauses all players in a group */
  public async pauseGroup(groupId: string, paused = true): Promise<void> {
    const players = this.getGroupPlayers(groupId);
    await Promise.allSettled(players.map((p) => p.pause(paused)));
  }

  /** Synchronously sets volume for all players in a group */
  public async setGroupVolume(groupId: string, volume: number): Promise<void> {
    const players = this.getGroupPlayers(groupId);
    await Promise.allSettled(players.map((p) => p.setVolume(volume)));
  }

  /** Synchronously seeks all players in a group */
  public async seekGroup(groupId: string, positionMs: number): Promise<void> {
    const players = this.getGroupPlayers(groupId);
    await Promise.allSettled(players.map((p) => p.seek(positionMs)));
  }

  /** Deletes a group */
  public async deleteGroup(groupId: string): Promise<void> {
    const primaryNode = (this.manager as unknown as { nodes: { first: Function } }).nodes.first();

    if (primaryNode?.isNodeLink && primaryNode.sessionId) {
      try {
        await primaryNode.rest.request(`/sessions/${primaryNode.sessionId}/groups/${groupId}`, {
          method: "DELETE",
        });
      } catch {}
    }

    this.clientGroups.delete(groupId);
  }

  private getGroupPlayers(groupId: string): IPlayer[] {
    const guildIds = this.clientGroups.get(groupId);
    if (!guildIds) return [];

    const result: IPlayer[] = [];
    for (const guildId of guildIds) {
      const p = this.manager.getPlayer(guildId);
      if (p) result.push(p);
    }
    return result;
  }
}
