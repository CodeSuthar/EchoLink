import type { IManager } from "../typings/contracts.ts";
import type { GuildResolvable } from "./types.ts";

const registeredManagers = new Set<IManager>();
let primaryManager: IManager | null = null;

/**
 * Registers an EchoLink Manager instance in the hooks context.
 * Multiple concurrent instances are supported; the first active instance
 * automatically binds as the default target for zero-argument hooks unless overridden.
 */
export function registerManager(manager: IManager, setAsDefault?: boolean): void {
  registeredManagers.add(manager);
  if (!primaryManager || setAsDefault === true) {
    primaryManager = manager;
  }
}

/**
 * Sets or promotes a registered EchoLink instance as the default hook binding.
 */
export function setPrimaryManager(manager: IManager): void {
  if (!registeredManagers.has(manager)) {
    registeredManagers.add(manager);
  }
  primaryManager = manager;
}

/**
 * Returns all currently registered active EchoLink instances.
 */
export function getRegisteredManagers(): IManager[] {
  return [...registeredManagers];
}

/**
 * Unregisters an EchoLink instance upon destruction and promotes the next active instance if any.
 */
export function unregisterManager(manager: IManager): void {
  registeredManagers.delete(manager);
  if (primaryManager === manager) {
    primaryManager = registeredManagers.values().next().value ?? null;
  }
}

/**
 * Retrieves the currently bound primary EchoLink Manager instance.
 */
export function getActiveManager(explicitManager?: IManager): IManager {
  const target = explicitManager ?? primaryManager;
  if (!target) {
    throw new Error(
      "EchoLink Hooks: No active Manager instance is registered. Instantiate EchoLink before calling EchoLink hooks.",
    );
  }
  return target;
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
