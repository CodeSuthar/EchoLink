---
title: GroupProvider API
description: API reference for EchoLink's GroupProvider, managing multi-guild player groups across NodeLink native group sessions and client-side fallback orchestration.
---

# 👥 GroupProvider API

`GroupProvider` manages multi-guild player groups for synchronized playback control across multiple Discord servers. Every `EchoLink` instance instantiates a dedicated `GroupProvider` at **`manager.groups`**.

---

## 📦 Exported Types

```ts
export interface GroupState {
  id: string;
  guildIds: string[];
}
```

---

## 🧭 Accessing `GroupProvider`

Both approaches return the **exact same `GroupProvider` instance** (`===`):

::: code-group

```javascript [JavaScript]
// Approach 1 — Exported EchoLink Instance (Primary Recommended)
const { manager } = require("./manager");
const groups = manager.groups;

// Approach 2 — Through useEchoLink() Hook (Convenience)
const { useEchoLink } = require("echolink.js");
const echoLinkGroups = useEchoLink().groups;

console.log(groups === echoLinkGroups); // true
```

```typescript [TypeScript]
// Approach 1 — Exported EchoLink Instance (Primary Recommended)
import { manager } from "./manager.js";
import type { GroupProvider } from "echolink.js";

const groups: GroupProvider = manager.groups;

// Approach 2 — Through useEchoLink() Hook (Convenience)
import { useEchoLink } from "echolink.js";
const echoLinkGroups: GroupProvider = useEchoLink().groups;
```

:::

---

## ⚡ Execution Modes (NodeLink Native vs Client Fallback)

`GroupProvider` inspects the primary node (`manager.nodes.first()`):

1. **NodeLink Native Mode** (`primaryNode?.isNodeLink && primaryNode.sessionId`):
   - `createGroup(groupId, guildIds)` dispatches `POST /sessions/${sessionId}/groups` with `{ id: groupId, guildIds }` and returns `{ id: groupId, guildIds }`.
   - `deleteGroup(groupId)` dispatches `DELETE /sessions/${sessionId}/groups/${groupId}` and clears any local fallback record.
2. **Client-Side Fallback Mode**:
   - When the primary node is not a NodeLink session (such as vanilla Lavalink), or if the NodeLink request throws:
   - `createGroup(groupId, guildIds)` stores deduplicated `guildIds` (`new Set(guildIds)`) in `clientGroups` (`Map<string, Set<string>>`) and returns `{ id: groupId, guildIds: [...set] }`.
   - Playback control helpers (`pauseGroup`, `setGroupVolume`, `seekGroup`) resolve active guild players via `manager.getPlayer(guildId)` from `clientGroups` and execute player methods concurrently via `Promise.allSettled(...)`.

> **Implementation Note:** `pauseGroup`, `setGroupVolume`, and `seekGroup` obtain guild IDs from the local `clientGroups` map populated during client-side group creation (when `primaryNode` is not NodeLink or when the NodeLink group request falls back). Missing or uninitialized players are safely skipped without throwing.

---

## 🛠️ Public Methods

### `createGroup(groupId, guildIds)`

Creates or updates a multi-guild group.

- **Parameters:**
  - `groupId: string` — Unique group identifier.
  - `guildIds: string[]` — Guild IDs belonging to the group.
- **Returns:** `Promise<GroupState>`

### `pauseGroup(groupId, paused?)`

Pauses or resumes all tracked players in the group concurrently (`player.pause(paused)`).

- **Parameters:**
  - `groupId: string`
  - `paused: boolean = true`
- **Returns:** `Promise<void>`

### `setGroupVolume(groupId, volume)`

Updates playback volume across all tracked players in the group concurrently (`player.setVolume(volume)`).

- **Parameters:**
  - `groupId: string`
  - `volume: number`
- **Returns:** `Promise<void>`

### `seekGroup(groupId, positionMs)`

Seeks all tracked players in the group concurrently (`player.seek(positionMs)`).

- **Parameters:**
  - `groupId: string`
  - `positionMs: number`
- **Returns:** `Promise<void>`

### `deleteGroup(groupId)`

Deletes the group from NodeLink (when connected to a NodeLink session) and removes `groupId` from `clientGroups`.

- **Parameters:** `groupId: string`
- **Returns:** `Promise<void>`

---

## 💻 Usage Example

::: code-group

```javascript [JavaScript]
const { manager } = require("./manager");
const { useEchoLink } = require("echolink.js");

const guilds = ["111111111111111111", "222222222222222222"];

// Approach 1 — Exported EchoLink instance (Recommended)
await manager.groups.createGroup("event-stage", guilds);
await manager.groups.setGroupVolume("event-stage", 75);
await manager.groups.seekGroup("event-stage", 30_000);
await manager.groups.pauseGroup("event-stage", true);

// Approach 2 — Through useEchoLink() (Convenience)
await useEchoLink().groups.pauseGroup("event-stage", false);
await useEchoLink().groups.deleteGroup("event-stage");
```

```typescript [TypeScript]
import { manager } from "./manager.js";
import { useEchoLink, type GroupState } from "echolink.js";

const guilds: string[] = ["111111111111111111", "222222222222222222"];

// Approach 1 — Exported EchoLink instance (Recommended)
const state: GroupState = await manager.groups.createGroup("event-stage", guilds);
await manager.groups.setGroupVolume(state.id, 75);
await manager.groups.seekGroup(state.id, 30_000);
await manager.groups.pauseGroup(state.id, true);

// Approach 2 — Through useEchoLink() (Convenience)
await useEchoLink().groups.pauseGroup(state.id, false);
await useEchoLink().groups.deleteGroup(state.id);
```

:::

---

## 🔗 See Also

- **[Player Groups Guide](/features/groups.md)** for synchronized listening room overview.
- **[Access Hooks](/api/hooks.md)** for `useEchoLink()` and `usePlayer()`.
