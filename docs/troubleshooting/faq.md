---
title: Frequently Asked Questions
description: Frequently asked questions about EchoLink features, configuration, and troubleshooting.
---

# ❓ Frequently Asked Questions (FAQ)

### What features does EchoLink offer?
EchoLink provides native support for NodeLink and Lavalink v4, automated voice connection and state handling, FairPlay round-robin queue distribution, real-time DSP audio filters, 15-band equalizer support, synchronized lyrics via LRCLIB and NodeLink, SponsorBlock segment skipping, and full TypeScript type definitions.

### Can I use both NodeLink and Lavalink v4?
Yes. EchoLink natively supports both NodeLink and Lavalink v4 servers. You can define either or both in `options.nodes`.

### What is FairPlay, and how does it work?
FairPlay prevents a single listener from dominating the voice channel queue with a large playlist. It groups requested songs by requester ID and round-robin interleaves them so that every listener in the voice channel gets an equal turn. You can toggle it per player with `player.setFairPlay(boolean)` or configure it as the default via `defaultFairPlay: true` in manager options.

### Can I run multiple audio nodes for load balancing?
Yes. Define multiple nodes in `options.nodes`. EchoLink continuously monitors node health and uses a penalty scoring function (based on player count, CPU usage, and frame drop metrics) to route player and search requests to the healthiest node.

### How do I play Spotify or Apple Music links?
Pass the URL directly to `echolink.search(url, user)`. On NodeLink, source loaders resolve track metadata and stream audio automatically. On Lavalink v4, ensure appropriate source plugins (such as LavaSrc) are configured on your server.

### How do I access EchoLink from separate command files? Should I set `client.manager = manager`?
The **recommended approach** is to initialize your `Manager` in a dedicated module, export the initialized instance, and import it into your command files. You can also use EchoLink's built-in [Access Hooks](/api/hooks.md) (`useEchoLink()`, `usePlayer()`, `useQueue()`, `useFilters()`, `useNodeManager()`, `usePlayerManager()`, `useNode()`) as a convenient alternative — both return the exact same underlying objects.

Attaching the Manager directly to your Discord client (`client.manager = manager`) is **not recommended**, because it may introduce circular object references when components already reference the client, causing `TypeError: Converting circular structure to JSON` during `JSON.stringify()`, logging, debugging, object inspection, or persistence.

::: code-group
```javascript [JavaScript (1 — Exported EchoLink)]
// commands/play.js
const { manager } = require("../manager");

const playerManager = manager.players;
const player = playerManager.get(interaction.guildId);
const queue = player?.queue;
```
```typescript [TypeScript (1 — Exported EchoLink)]
// commands/play.ts
import { manager } from "../manager.js";
import type { Player, PlayerManager, Queue } from "echolink.js";

const playerManager: PlayerManager<Player> = manager.players;
const player: Player | undefined = playerManager.get(interaction.guildId!);
const queue: Queue | undefined = player?.queue;
```
```javascript [JavaScript (2 — Direct Hooks)]
const { usePlayerManager, usePlayer, useQueue } = require("echolink.js");

const playerManager = usePlayerManager();
const player = usePlayer(interaction.guildId);
const queue = useQueue(interaction.guildId);
```
```typescript [TypeScript (2 — Direct Hooks)]
import { usePlayerManager, usePlayer, useQueue, type PlayerManager, type Player, type Queue } from "echolink.js";

const playerManager: PlayerManager<Player> = usePlayerManager();
const player: Player | undefined = usePlayer(interaction.guildId!);
const queue: Queue | undefined = useQueue(interaction.guildId!);
```
```javascript [JavaScript (3 — Via useEchoLink())]
const { useEchoLink } = require("echolink.js");

const playerManager = useEchoLink().players;
const player = playerManager.get(interaction.guildId);
const queue = player?.queue;
```
```typescript [TypeScript (3 — Via useEchoLink())]
import { useEchoLink, type EchoLink, type PlayerManager, type Player, type Queue } from "echolink.js";

const echolink: EchoLink = useEchoLink();
const playerManager: PlayerManager<Player> = echolink.players;
const player: Player | undefined = playerManager.get(interaction.guildId!);
const queue: Queue | undefined = player?.queue;
```
:::

### Does EchoLink work with Discord.js sharding?
Yes. EchoLink's `sendToShard` callback receives the `guildId` and gateway payload, allowing you to route voice packets through your Discord.js `ShardingManager`:

::: code-group
```javascript [JavaScript]
sendToShard: (guildId, payload) => {
  const guild = client.guilds.cache.get(guildId);
  if (guild) guild.shard.send(payload);
}
```
```typescript [TypeScript]
sendToShard: (guildId: string, payload: unknown) => {
  const guild = client.guilds.cache.get(guildId);
  if (guild) guild.shard.send(payload);
}
```
:::
