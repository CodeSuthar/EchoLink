---
title: PlayerManager API
description: Complete API reference for EchoLink's PlayerManager class, covering multi-guild player lifecycles, collection operations, access patterns, and custom subclass inference.
---

# 🗂️ PlayerManager API

`PlayerManager<TPlayer>` is EchoLink's guild player registry and lifecycle controller, automatically instantiated and exposed on every `EchoLink` instance at **`manager.players`**.

It extends `MiniMap<string, TPlayer>` (a functional `Map` extension), storing active [`Player`](/api/player.md) instances keyed by Discord `guildId`, routing newly created players to optimal audio nodes, applying custom subclass structures, and cleanly shutting down individual or all guild sessions.

---

## 🔗 Relationship with `EchoLink` & `Player`

- Every `EchoLink` instance creates a single `PlayerManager` during construction (`this.players = new PlayerManager(this)`) with a read-only `manager` back-reference pointing to that `EchoLink` instance.
- `EchoLink` convenience methods delegate directly to `manager.players`:
  - `echolink.createPlayer(options)` → `echolink.players.create(options)`
  - `echolink.getPlayer(guildId)` → `echolink.players.get(guildId)`
  - `echolink.destroyPlayer(guildId, reason)` → clears SponsorBlock state, then awaits `echolink.players.destroy(guildId, reason)`
- Do **not** instantiate `PlayerManager` manually to duplicate collections; always interact with the existing `PlayerManager` exposed on your `EchoLink` instance.

---

## 🧭 Accessing `PlayerManager` (All 3 Ways)

All three access patterns return the **exact same `PlayerManager` instance** (`===`):

::: code-group

```javascript [JavaScript]
// Approach 1 — Exported EchoLink Instance (Primary Recommended)
const { manager } = require("./manager");

const playerManager = manager.players;
const player = playerManager.get(interaction.guildId);

// Approach 2 — Direct Convenience Hook
const { usePlayerManager, usePlayer } = require("echolink.js");

const hookPlayerManager = usePlayerManager();
const samePlayer = hookPlayerManager.get(interaction.guildId);

// Approach 3 — Through useEchoLink() Hook
const { useEchoLink } = require("echolink.js");

const mgrPlayerManager = useEchoLink().players;
const alsoSamePlayer = mgrPlayerManager.get(interaction.guildId);

// Shorthand when you only need one guild's Player directly:
const directPlayer = usePlayer(interaction.guildId);
```

```typescript [TypeScript]
// Approach 1 — Exported EchoLink Instance (Primary Recommended)
import { manager } from "./manager.js";
import type { Player, PlayerManager } from "echolink.js";

const playerManager: PlayerManager<Player> = manager.players;
const player: Player | undefined = playerManager.get(interaction.guildId!);

// Approach 2 — Direct Convenience Hook
import { usePlayerManager, usePlayer } from "echolink.js";

const hookPlayerManager: PlayerManager<Player> = usePlayerManager();
const samePlayer: Player | undefined = hookPlayerManager.get(interaction.guildId!);

// Approach 3 — Through useEchoLink() Hook
import { useEchoLink } from "echolink.js";

const mgrPlayerManager: PlayerManager<Player> = useEchoLink().players;
const alsoSamePlayer: Player | undefined = mgrPlayerManager.get(interaction.guildId!);

// Shorthand when you only need one guild's Player directly:
const directPlayer: Player | undefined = usePlayer(interaction.guildId!);
```

:::

::: tip When to Use `usePlayer()` Directly
If a command only acts on a single guild (such as `/pause`, `/skip`, or `/volume`), calling `usePlayer(interaction.guildId)` (or `manager.players.get(interaction.guildId)`) is shorter and immediately guards against destroyed players by returning `undefined`. Retrieve `PlayerManager` when creating players, inspecting fleet metrics (`.playingPlayers`, `.idlePlayers`, `.pausedPlayers`), filtering by node, or iterating/clearing across guilds.
:::

---

## 🔑 Properties & Getters

| Property / Getter | Type | Description |
| :--- | :--- | :--- |
| `manager` | `IManager` | Read-only reference to the owning `EchoLink` instance. |
| `size` | `number` | Number of active guild players currently in the collection (inherited from `Map`). |
| `all` | `TPlayer[]` | Shallow array of all active players (`[...this.values()]`). |
| `toArray` | `TPlayer[]` | Alias getter returning `this.all`. |
| `playingPlayers` | `TPlayer[]` | Active players currently playing audio (`p.playing`). |
| `idlePlayers` | `TPlayer[]` | Active players not currently playing audio (`!p.playing`). |
| `pausedPlayers` | `TPlayer[]` | Active players currently paused (`p.paused`). |
| `players` | `this` | Self-reference returning the `PlayerManager` instance itself. |

::: code-group

```javascript [JavaScript]
const { manager } = require("./manager");
const { usePlayerManager, useEchoLink } = require("echolink.js");

const players = manager.players;
console.log({
  total: players.size,
  playing: players.playingPlayers.length,
  idle: players.idlePlayers.length,
  paused: players.pausedPlayers.length,
});

// Identical via Approach 2 or Approach 3
const sameTotals = usePlayerManager().all.length === useEchoLink().players.toArray.length;
```

```typescript [TypeScript]
import { manager } from "./manager.js";
import { usePlayerManager, useEchoLink, type Player } from "echolink.js";

const players = manager.players;
const activePlaying: Player[] = players.playingPlayers;
const activeIdle: Player[] = usePlayerManager().idlePlayers;
const activePaused: Player[] = useEchoLink().players.pausedPlayers;

console.log(players.size, activePlaying.length, activeIdle.length, activePaused.length);
```

:::

---

## 🛠️ Methods

### `create(options)`

Creates a new guild `Player` or returns the existing one if a player is already registered for `options.guildId`.

- **Parameters:** `options: PlayerCreateOptions`
  - `guildId: string` (*required*) — Discord guild ID.
  - `voiceChannelId?: string` — Target voice channel ID.
  - `textChannelId?: string` — Target text channel ID.
  - `volume?: number` — Initial playback volume (`0` to `1000`).
  - `node?: string` — Specific node identifier to pin the player to (`manager.nodes.get(options.node)`).
  - `region?: string` / `nodeStrategy?: NodeSelectionStrategy` — Node routing hints passed to `nodes.getOptimalNode(...)`.
  - Plus any [`PlayerLifecycleOptions`](/reference/types.md#playerlifecycleoptions), `fairPlay`, `fairPlayOptions`, `client`, or custom `data`.
- **Returns:** `TPlayer`
- **Existing Player Behavior:** If a player already exists for `options.guildId`, updates its `voiceChannelId` or `textChannelId` if new non-empty values were supplied and returns the existing instance without emitting `"playerCreate"` again.
- **Events Emitted:** `"playerCreate"` `(player)` on `EchoLink` when a new player is created.

::: code-group

```javascript [JavaScript]
const { manager } = require("./manager");
const { usePlayerManager, useEchoLink } = require("echolink.js");

const createOpts = {
  guildId: interaction.guildId,
  voiceChannelId: interaction.member.voice.channelId,
  textChannelId: interaction.channelId,
  volume: 85,
};

// Approach 1 (Recommended)
const player = manager.players.create(createOpts);

// Approach 2 (Direct Hook)
const samePlayer = usePlayerManager().create(createOpts);

// Approach 3 (Via useEchoLink())
const alsoSame = useEchoLink().players.create(createOpts);
```

```typescript [TypeScript]
import { manager } from "./manager.js";
import { usePlayerManager, useEchoLink, type Player, type PlayerCreateOptions } from "echolink.js";

const createOpts: PlayerCreateOptions = {
  guildId: interaction.guildId!,
  voiceChannelId: interaction.member.voice.channelId!,
  textChannelId: interaction.channelId,
  volume: 85,
};

// Approach 1 (Recommended)
const player: Player = manager.players.create(createOpts);

// Approach 2 (Direct Hook)
const samePlayer: Player = usePlayerManager().create(createOpts);

// Approach 3 (Via useEchoLink())
const alsoSame: Player = useEchoLink().players.create(createOpts);
```

:::

---

### `destroy(guildId, reason?)`

Gracefully destroys the player for `guildId` (`await player.destroy(reason)`) and deletes it from the collection.

- **Parameters:**
  - `guildId: string`
  - `reason?: string` (default: `"destroyed"`)
- **Returns:** `Promise<boolean>` — `true` if a player existed and was destroyed; `false` otherwise.

> **Note:** `echolink.destroyPlayer(guildId, reason)` clears cached SponsorBlock segments on `manager.sponsorBlock` before invoking `players.destroy(guildId, reason)`. Call `manager.destroyPlayer()` (or `destroyPlayer()` hook) if you use SponsorBlock.

::: code-group

```javascript [JavaScript]
const { manager } = require("./manager");
const { usePlayerManager, useEchoLink } = require("echolink.js");

// Approach 1 (Recommended)
await manager.players.destroy(interaction.guildId, "manual");

// Approach 2 (Direct Hook)
await usePlayerManager().destroy(interaction.guildId, "manual");

// Approach 3 (Via useEchoLink())
await useEchoLink().players.destroy(interaction.guildId, "manual");
```

```typescript [TypeScript]
import { manager } from "./manager.js";
import { usePlayerManager, useEchoLink } from "echolink.js";

// Approach 1 (Recommended)
const removed1: boolean = await manager.players.destroy(interaction.guildId!, "manual");

// Approach 2 (Direct Hook)
const removed2: boolean = await usePlayerManager().destroy(interaction.guildId!, "manual");

// Approach 3 (Via useEchoLink())
const removed3: boolean = await useEchoLink().players.destroy(interaction.guildId!, "manual");
```

:::

---

### `clear()` & `destroyAll()`

Gracefully destroys **all** active guild players concurrently (`await Promise.all(players.map(p => p.destroy("clear")))`) and clears the map. `destroyAll()` is an async alias for `clear()`.

- **Returns:** `Promise<void>`

::: code-group

```javascript [JavaScript]
const { manager } = require("./manager");
const { usePlayerManager, useEchoLink } = require("echolink.js");

// Shut down all active guild players cleanly
await manager.players.destroyAll();
// Equivalent: await usePlayerManager().clear();
// Equivalent: await useEchoLink().players.destroyAll();
```

```typescript [TypeScript]
import { manager } from "./manager.js";
import { usePlayerManager, useEchoLink } from "echolink.js";

await manager.players.destroyAll();
await usePlayerManager().clear();
await useEchoLink().players.destroyAll();
```

:::

---

### `filterByNode(nodeIdentifier)`

Returns all active players currently assigned to a specific audio node identifier (`p.node.identifier === nodeIdentifier`).

- **Parameters:** `nodeIdentifier: string`
- **Returns:** `TPlayer[]`

::: code-group

```javascript [JavaScript]
const { manager } = require("./manager");
const { usePlayerManager, useEchoLink } = require("echolink.js");

const nodePlayers = manager.players.filterByNode("NodeLink-US-East");
const sameViaHook = usePlayerManager().filterByNode("NodeLink-US-East");
const sameViaEchoLink = useEchoLink().players.filterByNode("NodeLink-US-East");
```

```typescript [TypeScript]
import { manager } from "./manager.js";
import { usePlayerManager, useEchoLink, type Player } from "echolink.js";

const nodePlayers: Player[] = manager.players.filterByNode("NodeLink-US-East");
const sameViaHook: Player[] = usePlayerManager().filterByNode("NodeLink-US-East");
const sameViaEchoLink: Player[] = useEchoLink().players.filterByNode("NodeLink-US-East");
```

:::

---

### Collection Operations (`Map` & `MiniMap`)

Because `PlayerManager` extends `MiniMap<string, TPlayer>` (which extends `Map<string, TPlayer>`), all standard map and functional helper methods are available directly:

| Method | Signature | Description |
| :--- | :--- | :--- |
| `get` | `get(guildId: string): TPlayer \| undefined` | Retrieves a player by guild ID without creating one. |
| `has` | `has(guildId: string): boolean` | Checks if a guild has an entry in the collection. |
| `set` | `set(guildId: string, player: TPlayer): this` | Registers a player entry by guild ID. |
| `delete` | `delete(guildId: string): boolean` | Removes a map entry **without** calling `player.destroy()`. |
| `filter` | `filter(predicate): MiniMap<string, TPlayer>` | Returns a filtered `MiniMap` of matching players. |
| `find` | `find(predicate): TPlayer \| undefined` | Finds the first player matching a predicate. |
| `map` | `map<T>(transformer): T[]` | Transforms all entries into an array. |
| `some` / `every` | `(predicate): boolean` | Boolean predicates across active players. |
| `first` / `last` | `(): TPlayer \| undefined` | Returns the first or last registered player. |
| `toJSON` | `(): Record<string, TPlayer>` | Plain object keyed by guild ID. |
| Standard `Map` iterators | `keys()`, `values()`, `entries()`, `forEach()` | Standard `Map` iteration APIs. |

> **Important:** Calling `playerManager.delete(guildId)` only removes the map entry and does **not** disconnect voice or destroy the remote player. Always use `playerManager.destroy(guildId)` or `player.destroy()` for full cleanup.

---

## 🧩 Custom Classes & TypeScript Inference

When you register custom subclasses in `options.structures` (`Player`, `Queue`, `Filters`) or via `Structure.extend(...)`, `PlayerManager` instantiates your custom classes automatically and preserves their TypeScript types across all 3 access approaches:

::: code-group

```javascript [JavaScript]
const { EchoLink, Player } = require("echolink.js");

class CustomPlayer extends Player {
  customBadge() {
    return `[Guild ${this.guildId}]`;
  }
}

const manager = new EchoLink(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  structures: { Player: CustomPlayer },
});

const player = manager.players.create({ guildId: "123" });
console.log(player.customBadge());
```

```typescript [TypeScript]
import {
  EchoLink,
  Player,
  useEchoLink,
  usePlayerManager,
  type PlayerManager,
} from "echolink.js";

class CustomPlayer extends Player {
  public customBadge(): string {
    return `[Guild ${this.guildId}]`;
  }
}

// Generic parameter propagates CustomPlayer to manager.players automatically
export const manager = new EchoLink<{ Player: typeof CustomPlayer }>(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  structures: { Player: CustomPlayer },
});

// Approach 1 — Exported EchoLink instance
const p1: CustomPlayer = manager.players.create({ guildId: "123" });

// Approach 2 — Direct hook with explicit generic (or global EchoLinkCustomTypes augmentation)
const p2: CustomPlayer | undefined = usePlayerManager<PlayerManager<CustomPlayer>>().get("123");

// Approach 3 — Through useEchoLink()
const p3: CustomPlayer | undefined = useEchoLink<typeof manager>().players.get("123");
```

:::

For zero-generic inference across files via module augmentation (`EchoLinkCustomTypes`), see **[TypeScript & Type Safety](/features/typescript.md)**.

---

## ⚠️ Validation Errors & Limitations

| Condition | Error Thrown | Details |
| :--- | :--- | :--- |
| Invalid or empty `options.guildId` | `TypeError` | `EchoLink PlayerManager: PlayerCreateOptions#guildId must be a non-empty string.` |
| Invalid `options.voiceChannelId` | `TypeError` | Thrown if provided as empty string or non-string (`PlayerCreateOptions#voiceChannelId`). |
| Invalid `options.textChannelId` | `TypeError` | Thrown if provided as empty string or non-string (`PlayerCreateOptions#textChannelId`). |
| Out-of-range `options.volume` | `TypeError` | Must be a number between `0` and `1000`. |
| No connected/eligible node found | `Error` | `EchoLink PlayerManager: No audio nodes are currently connected to host guild [<guildId>].` |
| Hooks called without active `EchoLink` | `Error` | `usePlayerManager()` and `useEchoLink()` throw until an `EchoLink` instance is constructed (and after `destroy()`). |

---

## 🔍 Next Steps

- Review **[Access Hooks](/api/hooks.md)** for `usePlayer()`, `useEchoLink()`, `useQueue()`, `useFilters()`, and `useNodeManager()`.
- Read **[Player API](/api/player.md)** for full per-guild playback, voice, timer, and filter methods.
