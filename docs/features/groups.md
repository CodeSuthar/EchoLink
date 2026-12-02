---
title: Player Groups
description: Coordinate synchronized multi-guild playback across servers using EchoLink's GroupProvider.
---

# 👥 Player Groups (`GroupProvider`)

EchoLink's **`GroupProvider`** lets you group multiple Discord guild players under a shared `groupId` and control them together — ideal for multi-server stages, watch parties, or synchronized radio channels.

For full method signatures and return types, see the **[GroupProvider API Reference](/api/GroupProvider.md)**.

---

## ⚡ NodeLink Native & Client Fallback

`GroupProvider` works seamlessly on both audio server backends:

- **NodeLink**: Dispatches `createGroup` (`POST /sessions/{sessionId}/groups`) and `deleteGroup` (`DELETE /sessions/{sessionId}/groups/{groupId}`) directly to your active NodeLink session.
- **Lavalink / Fallback**: Maintains deduplicated guild IDs locally in `clientGroups` (`Map<string, Set<string>>`) and broadcasts `pauseGroup()`, `setGroupVolume()`, and `seekGroup()` concurrently across active guild players via `Promise.allSettled()`.

---

## 💻 Managing Groups

::: code-group

```javascript [JavaScript]
const { manager } = require("./manager");
const { useEchoLink } = require("echolink.js");

const stageGuilds = ["guild-id-1", "guild-id-2"];

// Approach 1 (Recommended) — Exported EchoLink instance
await manager.groups.createGroup("community-stage", stageGuilds);
await manager.groups.setGroupVolume("community-stage", 80);
await manager.groups.seekGroup("community-stage", 45_000);
await manager.groups.pauseGroup("community-stage", true);

// Approach 2 (Convenience) — Through useEchoLink()
await useEchoLink().groups.pauseGroup("community-stage", false);
await useEchoLink().groups.deleteGroup("community-stage");
```

```typescript [TypeScript]
import { manager } from "./manager.js";
import { useEchoLink, type GroupState } from "echolink.js";

const stageGuilds: string[] = ["guild-id-1", "guild-id-2"];

// Approach 1 (Recommended) — Exported EchoLink instance
const state: GroupState = await manager.groups.createGroup("community-stage", stageGuilds);
await manager.groups.setGroupVolume(state.id, 80);
await manager.groups.seekGroup(state.id, 45_000);
await manager.groups.pauseGroup(state.id, true);

// Approach 2 (Convenience) — Through useEchoLink()
await useEchoLink().groups.pauseGroup(state.id, false);
await useEchoLink().groups.deleteGroup(state.id);
```

:::

---

## 📚 Summary of Group Operations

| Method | Behavior |
| :--- | :--- |
| `createGroup(groupId, guildIds)` | Registers a group on NodeLink (when connected) or stores deduplicated guild IDs in `clientGroups` and returns `GroupState`. |
| `pauseGroup(groupId, paused = true)` | Pauses or resumes all active players registered in `clientGroups` for `groupId`. |
| `setGroupVolume(groupId, volume)` | Sets playback volume across all active players registered in `clientGroups` for `groupId`. |
| `seekGroup(groupId, positionMs)` | Seeks all active players registered in `clientGroups` for `groupId` to `positionMs`. |
| `deleteGroup(groupId)` | Deletes the group from NodeLink (when connected) and removes `groupId` from `clientGroups`. |
