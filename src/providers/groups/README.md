# EchoLink Player Groups (`GroupProvider`)

`GroupProvider` (`src/providers/groups/GroupProvider.ts`) manages multi-guild player groups for synchronized playback control across multiple Discord servers.

---

## Architecture & How It Works

Every EchoLink `Manager` initializes a dedicated `GroupProvider` instance at `manager.groups`:

```ts
export interface GroupState {
  id: string;
  guildIds: string[];
}
```

`GroupProvider` supports two execution modes depending on the primary node (`manager.nodes.first()`):

1. **NodeLink Native Mode**:
   - When `primaryNode?.isNodeLink` is `true` and `primaryNode.sessionId` is present:
     - `createGroup(groupId, guildIds)` dispatches `POST /sessions/{sessionId}/groups` with `{ id: groupId, guildIds }` and returns `{ id: groupId, guildIds }`.
     - `deleteGroup(groupId)` dispatches `DELETE /sessions/{sessionId}/groups/{groupId}` and clears any local fallback entry.
2. **Client-Side Fallback Mode**:
   - When the primary node is not a NodeLink session (such as vanilla Lavalink), or if the NodeLink group endpoint request throws:
     - `createGroup(groupId, guildIds)` stores deduplicated `guildIds` (`new Set(guildIds)`) in an internal `clientGroups` `Map<string, Set<string>>` and returns `{ id: groupId, guildIds: [...set] }`.
     - Group control methods (`pauseGroup`, `setGroupVolume`, `seekGroup`) resolve active players via `manager.getPlayer(guildId)` for each guild ID stored in `clientGroups` and execute operations concurrently via `Promise.allSettled(...)`.

> **Important Note on Current Control Methods**:
> `pauseGroup(groupId, paused)`, `setGroupVolume(groupId, volume)`, and `seekGroup(groupId, positionMs)` look up guild IDs from the local `clientGroups` map via `getGroupPlayers(groupId)`. On non-NodeLink nodes, `createGroup` populates `clientGroups` automatically.

---

## Public API Reference

- **`createGroup(groupId: string, guildIds: string[]): Promise<GroupState>`**
  Creates or updates a multi-guild group on the active NodeLink session (if available) or records deduplicated `guildIds` in client-side fallback state.
- **`pauseGroup(groupId: string, paused = true): Promise<void>`**
  Calls `player.pause(paused)` across active players tracked in `clientGroups` for `groupId` using `Promise.allSettled`.
- **`setGroupVolume(groupId: string, volume: number): Promise<void>`**
  Calls `player.setVolume(volume)` across active players tracked in `clientGroups` for `groupId` using `Promise.allSettled`.
- **`seekGroup(groupId: string, positionMs: number): Promise<void>`**
  Calls `player.seek(positionMs)` across active players tracked in `clientGroups` for `groupId` using `Promise.allSettled`.
- **`deleteGroup(groupId: string): Promise<void>`**
  Deletes the group from NodeLink (when connected to a NodeLink session) and removes `groupId` from `clientGroups`.

---

## Usage Examples

### Approach 1: Exported Manager (Recommended)

```js
// groupsController.js
import { manager } from "./manager.js";

export async function createListeningParty(groupId, guildIds) {
  return await manager.groups.createGroup(groupId, guildIds);
}

export async function pauseListeningParty(groupId) {
  await manager.groups.pauseGroup(groupId, true);
}

export async function setPartyVolume(groupId, volume) {
  await manager.groups.setGroupVolume(groupId, volume);
}

export async function seekParty(groupId, positionMs) {
  await manager.groups.seekGroup(groupId, positionMs);
}

export async function endListeningParty(groupId) {
  await manager.groups.deleteGroup(groupId);
}
```

### Approach 2 — Through `useEchoLink()` Hook (Convenience)

```js
import { useEchoLink } from "echolink.js";

const groups = useEchoLink().groups;
await groups.createGroup("party-1", ["guild-a", "guild-b"]);
await groups.setGroupVolume("party-1", 75);
await groups.seekGroup("party-1", 30_000);
await groups.pauseGroup("party-1", true);
await groups.deleteGroup("party-1");
```

---

## TypeScript Types

```ts
import { manager } from "./manager.js";
import { type GroupProvider, type GroupState, useEchoLink } from "echolink.js";

const groups: GroupProvider = manager.groups;
const sameGroups: GroupProvider = useEchoLink().groups;
const state: GroupState = await groups.createGroup("sync-room", ["guild-1", "guild-2"]);
```
