---
title: Access Hooks
description: Built-in framework-independent access hooks for retrieving existing Manager, Player, Queue, Filters, NodeManager, PlayerManager, and Node instances without mutating your Discord client.
---

# 🪝 Access Hooks

EchoLink supports accessing your `EchoLink` instance and its components through **three equivalent ways**, all returning the **exact same underlying object references**:

1. **Approach 1 — Export and Import the `EchoLink` Instance (Recommended)**: Initialize `new EchoLink(options)` once in a dedicated module, export it, and import it directly (`manager.players`, `manager.players.get(guildId)`, `manager.nodes`).
2. **Approach 2 — Direct Convenience Hooks**: Call `usePlayerManager()`, `usePlayer(guildId)`, `useQueue(guildId)`, `useFilters(guildId)`, `useNodeManager()`, `useNode(id)`, and companion hooks anywhere without passing imports.
3. **Approach 3 — Through `useEchoLink()`**: Retrieve the active `EchoLink` instance with `useEchoLink()` and traverse its API (`useEchoLink().players`, `useEchoLink().players.get(guildId)`, `useEchoLink().nodes`).

::: tip Recommended Architecture
Exporting and importing your `EchoLink` instance is the **primary recommended approach**. Hooks are an optional convenience layer built over EchoLink's existing class API.
:::

::: tip Cycle-Free Client Attachment (`client.manager = manager`)
Because EchoLink's core (`EchoLink`, `Player`, `Queue`, `Filters`, `Node`) is **strictly client-free** and connectors store `#client` inside ES private fields (`#connector`), attaching `client.manager = manager` is **completely safe** in `v1.1.0` and introduces **zero circular object references** during `JSON.stringify()`, logging, debugging, or object inspection.

You can freely choose **module exports**, **`client.manager = manager`**, or EchoLink's **Access Hooks** (`useEchoLink()`, `createHooks(manager)`, `usePlayer()`, etc.) depending on your bot's architecture.
:::

---

## 📋 Available Hooks Overview

| Hook | Parameters | Return Type | Purpose |
| :--- | :--- | :--- | :--- |
| `useEchoLink()` | *None* | `EchoLink` | Retrieves the active `EchoLink` instance. |
| `usePlayer(guildOrId)` | `guildOrId: GuildResolvable` | `Player \| undefined` | Retrieves an existing guild `Player` by ID or guild object. |
| `createPlayer(options)` | `options: PlayerCreateOptions` | `Player` | Creates (or returns existing) guild `Player` on the active `EchoLink` instance. |
| `destroyPlayer(guildOrId, reason?)` | `guildOrId: GuildResolvable`, `reason?: string` | `Promise<boolean>` | Destroys a guild `Player`, clears SponsorBlock state, and frees resources. |
| `search(query, requester?)` | `query: string \| SearchQueryOptions`, `requester?: unknown` | `Promise<SearchResult>` | Searches tracks, playlists, or URLs via the active `EchoLink` instance. |
| `useQueue(guildOrId)` | `guildOrId: GuildResolvable` | `Queue \| undefined` | Retrieves an existing guild `Queue` (`player?.queue`). |
| `useTrack(guildOrId)` | `guildOrId: GuildResolvable` | `ITrack \| null \| undefined` | Retrieves the currently playing track (`player?.current`). |
| `useFilters(guildOrId)` | `guildOrId: GuildResolvable` | `Filters \| undefined` | Retrieves an existing guild `Filters` controller (`player?.filters`). |
| `usePlayerManager()` | *None* | `PlayerManager<Player>` | Retrieves `manager.players` ([`PlayerManager API`](/api/PlayerManager.md)). |
| `useNodeManager()` | *None* | `NodeManager` | Retrieves `manager.nodes`. |
| `useNode(identifier)` | `identifier: string` | `Node \| undefined` | Retrieves a registered audio `Node` by identifier. |
| `useLyrics()` | *None* | `LyricsProvider` | Retrieves `manager.lyrics`. |
| `useSponsorBlock()` | *None* | `SponsorBlockProvider` | Retrieves `manager.sponsorBlock`. |

> Accessor hooks (`useEchoLink`, `usePlayer`, `useQueue`, etc.) never create new `Manager` or `Player` instances. Use `createPlayer(options)` (or `manager.createPlayer(options)`) when you explicitly want to create a player. EchoLink enforces a **single active `Manager` instance** at a time, so hooks never need a client or manager selector parameter.

---

## 🔀 Comparing Access Patterns (3 Ways for Every Component)

Every component retrieved through hooks is identical by reference (`===`) to the instance retrieved through your exported `EchoLink` instance:

::: code-group

```javascript [JavaScript]
const { manager } = require("./manager");
const {
  useEchoLink,
  usePlayerManager,
  usePlayer,
  useQueue,
  useFilters,
  useNodeManager,
} = require("echolink.js");

// Approach 1 (Primary Recommended): Export & Import EchoLink Instance
const directPlayerManager = manager.players;
const directPlayer = directPlayerManager.get(interaction.guildId);
const directQueue = directPlayer?.queue;
const directFilters = directPlayer?.filters;
const directNodes = manager.nodes;

// Approach 2 (Convenience): Direct Access Hooks
const hookPlayerManager = usePlayerManager();
const player = usePlayer(interaction.guildId); // or usePlayer(interaction.guild)
const queue = useQueue(interaction.guildId);
const filters = useFilters(interaction.guildId);
const nodes = useNodeManager();

// Approach 3 (Convenience): Through useEchoLink() Hook
const activeManager = useEchoLink();
const samePlayerManager = activeManager.players;
const samePlayer = samePlayerManager.get(interaction.guildId);
const sameQueue = samePlayer?.queue;
const sameFilters = samePlayer?.filters;
const sameNodes = activeManager.nodes;
```

```typescript [TypeScript]
import { manager } from "./manager.js";
import {
  useEchoLink,
  usePlayerManager,
  usePlayer,
  useQueue,
  useFilters,
  useNodeManager,
  type EchoLink,
  type PlayerManager,
  type Player,
  type Queue,
  type Filters,
  type NodeManager,
} from "echolink.js";

// Approach 1 (Primary Recommended): Export & Import EchoLink Instance
const directPlayerManager: PlayerManager<Player> = manager.players;
const directPlayer: Player | undefined = directPlayerManager.get(interaction.guildId!);
const directQueue: Queue | undefined = directPlayer?.queue;
const directFilters: Filters | undefined = directPlayer?.filters;
const directNodes: NodeManager = manager.nodes;

// Approach 2 (Convenience): Direct Access Hooks (strongly typed with zero generics required)
const hookPlayerManager: PlayerManager<Player> = usePlayerManager();
const player: Player | undefined = usePlayer(interaction.guildId!);
const queue: Queue | undefined = useQueue(interaction.guildId!);
const filters: Filters | undefined = useFilters(interaction.guildId!);
const nodes: NodeManager = useNodeManager();

// Approach 3 (Convenience): Through useEchoLink() Hook
const activeManager: EchoLink = useEchoLink();
const samePlayerManager: PlayerManager<Player> = activeManager.players;
const samePlayer: Player | undefined = samePlayerManager.get(interaction.guildId!);
const sameQueue: Queue | undefined = samePlayer?.queue;
const sameFilters: Filters | undefined = samePlayer?.filters;
const sameNodes: NodeManager = activeManager.nodes;
```

:::

---

## 🔍 Hook Reference

### `useEchoLink()`

Retrieves the currently active `EchoLink` instance registered by `new EchoLink(options)`.

- **Parameters:** *None*
- **Returns:** `TEchoLink` (defaults to `EchoLink`).
- **Behavior & Errors:**
  - Works even before `manager.init()` completes (`manager.initiated === false`).
  - Throws an `Error` if no active `EchoLink` instance has been instantiated (or after `await manager.destroy()`).
  - EchoLink enforces a single active `EchoLink` instance per process — attempting to construct a second `EchoLink` instance while one is active throws an `Error` until `await manager.destroy()` is called on the existing instance.

---

### `usePlayer(guildOrId)`

Retrieves an active `Player` for a guild without creating a new player.

- **Parameters:**
  - `guildOrId` (`string | GuildObjectLike`): Guild ID string, Discord guild object (`{ id }`, including `bigint` IDs in Discordeno), or interaction/voice-state object (`{ guildId }` or `{ guild: { id } }`).
- **Returns:** `TPlayer | undefined` (defaults to `Player | undefined`). Returns `undefined` when no player exists for that guild or after the player is destroyed.

::: code-group

```javascript [JavaScript]
const { usePlayer } = require("echolink.js");

// By guild ID string
const playerById = usePlayer(interaction.guildId);

// By Discord guild object (auto-resolves guild.id)
const playerByGuild = usePlayer(interaction.guild);

if (!playerByGuild) {
  return interaction.reply("No active player in this server.");
}

await playerByGuild.skip();
```

```typescript [TypeScript]
import { usePlayer, type Player } from "echolink.js";
import type { ChatInputCommandInteraction } from "discord.js";

export async function handleSkip(interaction: ChatInputCommandInteraction): Promise<void> {
  const player: Player | undefined = interaction.guild
    ? usePlayer(interaction.guild)
    : undefined;

  if (!player) {
    await interaction.reply({ content: "No active player in this server.", ephemeral: true });
    return;
  }

  await player.skip();
  await interaction.reply("Skipped the current track.");
}
```

:::

---

### `useQueue(guildOrId)`

Retrieves the active `Queue` belonging to a guild's `Player` (`usePlayer(guildOrId)?.queue`).

- **Parameters:** `guildOrId: GuildResolvable`.
- **Returns:** `TQueue | undefined` (defaults to `Queue | undefined`). Returns `undefined` if no player exists for that guild.

::: code-group

```javascript [JavaScript]
const { useQueue } = require("echolink.js");

const queue = useQueue(interaction.guildId);
if (!queue || queue.isEmpty) {
  return interaction.reply("The upcoming queue is empty.");
}

queue.shuffle();
await interaction.reply(`Shuffled ${queue.size} upcoming tracks.`);
```

```typescript [TypeScript]
import { useQueue, type Queue } from "echolink.js";

const queue: Queue | undefined = interaction.guildId
  ? useQueue(interaction.guildId)
  : undefined;

if (queue && !queue.isEmpty) {
  queue.shuffle();
  console.log(`Remaining queue duration: ${queue.remainingDuration}ms`);
}
```

:::

---

### `useFilters(guildOrId)`

Retrieves the active `Filters` controller belonging to a guild's `Player` (`usePlayer(guildOrId)?.filters`).

- **Parameters:** `guildOrId: GuildResolvable`.
- **Returns:** `TFilters | undefined` (defaults to `Filters | undefined`).

::: code-group

```javascript [JavaScript]
const { usePlayer, useFilters } = require("echolink.js");

const filters = useFilters(interaction.guildId);
const player = usePlayer(interaction.guildId);

if (filters && player) {
  filters.setNightcore(true);
  await player.setFilters();
}
```

```typescript [TypeScript]
import { useFilters, usePlayer, type Filters, type Player } from "echolink.js";

const filters: Filters | undefined = useFilters(interaction.guildId!);
const player: Player | undefined = usePlayer(interaction.guildId!);

if (filters && player) {
  filters.setBassBoost("medium");
  await player.setFilters();
}
```

:::

---

### `usePlayerManager()` & `useNodeManager()`

Retrieves `manager.players` ([`PlayerManager`](/api/PlayerManager.md)) or `manager.nodes` ([`NodeManager`](/api/nodes.md)) directly from the active `EchoLink` instance. See **[PlayerManager API](/api/PlayerManager.md)** for full `PlayerManager` methods and collection helpers.

::: code-group

```javascript [JavaScript]
const { manager } = require("./manager");
const { usePlayerManager, useNodeManager, useEchoLink } = require("echolink.js");

// Approach 1 (Recommended): Exported EchoLink instance
const players = manager.players;
const nodeManager = manager.nodes;

// Approach 2 (Convenience): Direct hooks
const hookPlayers = usePlayerManager();
const hookNodes = useNodeManager();

// Approach 3 (Convenience): Through useEchoLink()
const samePlayers = useEchoLink().players;
const sameNodes = useEchoLink().nodes;

console.log(`Active playing guilds: ${players.playingPlayers.length}`);
nodeManager.setStrategy("latency");
```

```typescript [TypeScript]
import { manager } from "./manager.js";
import {
  usePlayerManager,
  useNodeManager,
  useEchoLink,
  type PlayerManager,
  type NodeManager,
  type Player,
} from "echolink.js";

// Approach 1 (Recommended): Exported EchoLink instance
const players: PlayerManager<Player> = manager.players;
const nodeManager: NodeManager = manager.nodes;

// Approach 2 (Convenience): Direct hooks
const hookPlayers: PlayerManager<Player> = usePlayerManager();
const hookNodes: NodeManager = useNodeManager();

// Approach 3 (Convenience): Through useEchoLink()
const samePlayers: PlayerManager<Player> = useEchoLink().players;
const sameNodes: NodeManager = useEchoLink().nodes;

const activeCount: number = players.playingPlayers.length;
nodeManager.setStrategy("leastLoad");
```

:::

---

### `useNode(identifier)`

Retrieves a specific registered audio `Node` by its `identifier` string (`nodeManager.get(identifier)`).

- **Parameters:** `identifier: string`.
- **Returns:** `TNode | undefined` (defaults to `Node | undefined`).

::: code-group

```javascript [JavaScript]
const { useNode } = require("echolink.js");

const primaryNode = useNode("Main-NodeLink");
if (primaryNode?.connected) {
  console.log(`Ping: ${primaryNode.latency}ms`);
}
```

```typescript [TypeScript]
import { useNode, type Node } from "echolink.js";

const primaryNode: Node | undefined = useNode("Main-NodeLink");
if (primaryNode?.connected) {
  console.log(`Server is NodeLink: ${primaryNode.isNodeLink}`);
}
```

:::

---

### `createPlayer(options)`

Creates or retrieves an active `Player` for a guild via `useEchoLink().createPlayer(options)`.

- **Parameters:** `options: PlayerCreateOptions`.
- **Returns:** `TPlayer` (defaults to `Player`).

::: code-group

```javascript [JavaScript]
const { createPlayer, usePlayer, search } = require("echolink.js");

const res = await search("lofi beats", interaction.user);
const player =
  usePlayer(interaction.guildId) ??
  createPlayer({
    guildId: interaction.guildId,
    voiceChannelId: interaction.member.voice.channelId,
    textChannelId: interaction.channelId,
  });

await player.connect();
if (res.firstTrack) player.queue.add(res.firstTrack);
if (!player.playing) await player.play();
```

```typescript [TypeScript]
import { createPlayer, usePlayer, search, type Player, type SearchResult } from "echolink.js";

const res: SearchResult = await search("lofi beats", interaction.user);
const player: Player =
  usePlayer(interaction.guildId!) ??
  createPlayer({
    guildId: interaction.guildId!,
    voiceChannelId: interaction.member.voice.channelId!,
    textChannelId: interaction.channelId,
  });

await player.connect();
if (res.firstTrack) player.queue.add(res.firstTrack);
if (!player.playing) await player.play();
```

:::

---

### `destroyPlayer(guildOrId, reason?)`

Destroys an active guild `Player`, disconnects voice, frees server resources, and clears SponsorBlock state (`useEchoLink().destroyPlayer(guildId, reason)`).

- **Parameters:** `guildOrId: GuildResolvable`, `reason?: string` (default: `"destroyed"`).
- **Returns:** `Promise<boolean>` (`true` if a player was found and destroyed, `false` otherwise).

::: code-group

```javascript [JavaScript]
const { destroyPlayer } = require("echolink.js");

const destroyed = await destroyPlayer(interaction.guild);
await interaction.reply(destroyed ? "⏹️ Player stopped and disconnected." : "No active player.");
```

```typescript [TypeScript]
import { destroyPlayer } from "echolink.js";

const destroyed: boolean = interaction.guild
  ? await destroyPlayer(interaction.guild)
  : false;
```

:::

---

### `search(query, requester?)`

Searches for tracks, playlists, or direct URLs through the optimal connected audio node (`useEchoLink().search(query, requester)`).

- **Parameters:** `query: string | SearchQueryOptions`, `requester?: unknown`.
- **Returns:** `Promise<SearchResult>`.

---

### `useTrack(guildOrId)`

Retrieves the currently playing track for a guild (`usePlayer(guildOrId)?.current`). Pass `useTrack<Track>(guildId)` to access `Track` getters such as `.title` and `.artworkUrl`.

- **Parameters:** `guildOrId: GuildResolvable`.
- **Returns:** `TTrack | null | undefined` (defaults to `ITrack | null | undefined`).

---

### `useLyrics()` & `useSponsorBlock()`

Retrieve the active `EchoLink` instance's lyrics and SponsorBlock providers (`manager.lyrics`, `manager.sponsorBlock`). For [`AutoplayProvider`](/api/AutoplayProvider.md) and [`GroupProvider`](/api/GroupProvider.md), access them directly via `manager.autoplay` / `manager.groups` or `useEchoLink().autoplay` / `useEchoLink().groups`:

::: code-group

```javascript [JavaScript]
const { manager } = require("./manager");
const {
  useEchoLink,
  usePlayer,
  useTrack,
  useLyrics,
  useSponsorBlock,
} = require("echolink.js");

const player = usePlayer(interaction.guildId) ?? manager.players.get(interaction.guildId);
const track = useTrack(interaction.guildId);

// 1. Recommended (Exported EchoLink instance)
const directLyrics = player && track ? await manager.lyrics.getLyrics(player, track) : null;
await manager.groups.createGroup("event-stage", [guildA, guildB]);

// 2. Convenience (Direct provider hooks)
const hookLyrics = player && track ? await useLyrics().getLyrics(player, track) : null;
const sponsorBlock = useSponsorBlock();

// 3. Convenience (Through useEchoLink())
const sameGroups = useEchoLink().groups;
const sameAutoplay = useEchoLink().autoplay;
```

```typescript [TypeScript]
import { manager } from "./manager.js";
import {
  useEchoLink,
  usePlayer,
  useTrack,
  useLyrics,
  useSponsorBlock,
  type Track,
  type LyricsResult,
} from "echolink.js";

const player = usePlayer(interaction.guildId!) ?? manager.players.get(interaction.guildId!);
const track: Track | null | undefined = useTrack<Track>(interaction.guildId!);

// 1. Recommended (Exported EchoLink instance)
const directLyrics: LyricsResult | null =
  player && track ? await manager.lyrics.getLyrics(player, track) : null;
await manager.groups.createGroup("event-stage", [guildA, guildB]);

// 2. Convenience (Direct provider hooks)
const hookLyrics: LyricsResult | null =
  player && track ? await useLyrics().getLyrics(player, track) : null;
const sponsorBlock = useSponsorBlock();

// 3. Convenience (Through useEchoLink())
const echolink = useEchoLink();
const sameGroups = echolink.groups;
const sameAutoplay = echolink.autoplay;
```

:::

---

## 🔀 Multi-Instance Support & Scoped Hooks

EchoLink supports **multiple concurrent `EchoLink` instances** in the same process while binding zero-argument hooks (`useEchoLink()`, `usePlayer()`, etc.) automatically to the primary active instance (promotable via `isDefaultInstance: true` or automatically upon `destroy()`):

::: code-group

```javascript [JavaScript]
const { EchoLink, createHooks, useEchoLink } = require("echolink.js");

const manager = new EchoLink(options);
console.log(useEchoLink() === manager); // true

// For multi-bot or isolated test clusters, create instance-scoped hooks:
const secondManager = new EchoLink(otherOptions);
const { usePlayer: useSecondPlayer } = createHooks(secondManager);

await manager.destroy();
// Remaining live manager is automatically promoted as default
console.log(useEchoLink() === secondManager); // true
```

```typescript [TypeScript]
import { EchoLink, createHooks, useEchoLink } from "echolink.js";

const manager = new EchoLink(options);
console.log(useEchoLink() === manager); // true

// Instance-scoped hooks bind directly without relying on global primary state:
const secondManager = new EchoLink(otherOptions);
const { usePlayer: useSecondPlayer } = createHooks(secondManager);

await manager.destroy();
console.log(useEchoLink() === secondManager); // true
```

:::

---

## 🧩 Custom Extended Classes & TypeScript Inference

Hooks preserve custom subclass types cleanly across `Player`, `Queue`, `Filters`, `Node`, `PlayerManager`, and `EchoLink`:

::: code-group

```javascript [JavaScript]
const { manager } = require("./manager");
const { useEchoLink, usePlayer, usePlayerManager } = require("echolink.js");

// Approach 1 (Recommended): Exported EchoLink instance
const player = manager.players.get(interaction.guildId);
player?.customHelper();

// Approach 2 (Convenience): Direct hooks return registered subclasses at runtime
const hookPlayer = usePlayer(interaction.guildId);
const players = usePlayerManager();
hookPlayer?.customHelper();

// Approach 3 (Convenience): Through useEchoLink()
const mgr = useEchoLink();
const samePlayer = mgr.players.get(interaction.guildId);
samePlayer?.customHelper();
```

```typescript [TypeScript]
import { useEchoLink, usePlayer, usePlayerManager, type PlayerManager } from "echolink.js";
import type { CustomEchoLink, CustomPlayer, CustomQueue } from "./structures";

// Option A: Explicit generic parameter on any hook call
const manager = useEchoLink<CustomEchoLink>();
const playerManager = usePlayerManager<PlayerManager<CustomPlayer>>();
const player = usePlayer<CustomPlayer>(interaction.guildId!);
player?.customHelper();

// Option B: Register globally once via module augmentation (zero generics needed anywhere!)
declare module "echolink.js" {
  interface EchoLinkCustomTypes {
    EchoLink: CustomEchoLink;
    Player: CustomPlayer;
    Queue: CustomQueue;
  }
}

// Now useEchoLink(), usePlayerManager(), usePlayer(), player.manager, and player.queue infer automatically:
const typedManager = useEchoLink();            // CustomEchoLink
const typedPlayers = usePlayerManager();       // PlayerManager<CustomPlayer>
const typedPlayer = usePlayer("123456");       // CustomPlayer | undefined
const parentMgr = typedPlayer?.manager;        // CustomEchoLink | undefined
```

:::
