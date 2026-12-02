import type { IManager } from "../typings/contracts.ts";
import type { GuildResolvable } from "./types.ts";

let activeManager: IManager | null = null;

/**
 * Ensures no other active EchoLink Manager instance is currently running.
 */
export function assertNoActiveManager(): void {
  if (activeManager !== null) {
    throw new Error(
      "EchoLink Manager: Only one active EchoLink instance can run at a time. Call await manager.destroy() before creating a new instance.",
    );
  }
}

/**
 * Registers the sole active Manager instance for EchoLink access hooks.
 * Called internally by the Manager constructor.
 */
export function registerManager(manager: IManager): void {
  assertNoActiveManager();
  activeManager = manager;
}

/**
 * Unregisters the active Manager instance so hooks never hold stale references
 * and a new Manager instance can be constructed afterwards.
 * Called internally by `Manager.destroy()`.
 */
export function unregisterManager(manager: IManager): void {
  if (activeManager === manager) {
    activeManager = null;
  }
}

/**
 * Retrieves the currently running active Manager instance.
 */
export function getActiveManager(): IManager {
  if (!activeManager) {
    throw new Error(
      "EchoLink Hooks: No active Manager instance is registered. Instantiate EchoLink before calling EchoLink hooks.",
    );
  }
  return activeManager;
}

/**
 * Extracts a normalized guild ID string from a guild ID or compatible guild object.
 */
export function resolveGuildId(guildOrId: GuildResolvable): string | null {
  if (typeof guildOrId === "string") {
    const trimmed = guildOrId.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  if (!guildOrId || typeof guildOrId !== "object") {
    return null;
  }

  const rawId = guildOrId.guildId ?? guildOrId.guild?.id ?? guildOrId.id;
  if (rawId === undefined || rawId === null) {
    return null;
  }

  const guildId = String(rawId).trim();
  return guildId.length > 0 ? guildId : null;
}
