---
title: EchoLink Overview
description: Overview of EchoLink's purpose, design philosophy, and core features.
---

# 🚀 EchoLink Overview

**EchoLink** (published on npm as [`echolink.js`](https://www.npmjs.com/package/echolink.js)) is a robust, lightweight audio client designed for **Discord.js v14** bots streaming audio through **NodeLink** or **Lavalink v4**.

It provides a clean, modern JavaScript & TypeScript API that simplifies audio playback, handles voice state negotiation automatically, offers built-in audio filter presets, and includes FairPlay round-robin queue distribution.

---

## 🌟 Core Features

### 1. NodeLink & Lavalink Support
EchoLink connects directly to NodeLink or Lavalink audio servers:
- Protocol detection via `IamNodelink` headers and `/v4/info`.
- Native support for NodeLink's `ytrec:` recommendation endpoint for autoplay.
- Built-in synchronized LRCLIB lyrics streaming.
- Built-in SponsorBlock segment skipping.
- Full backwards compatibility with Lavalink v4 nodes.

### 2. FairPlay Round-Robin Queueing
In community Discord voice channels, a single user often queues a 50-song playlist, forcing other users to wait hours. 

EchoLink includes **FairPlay**, a round-robin queue ordering mode that dynamically interleaves tracks across different requesters so that every listener in the voice channel gets an equal turn.

```mermaid
flowchart TD
    subgraph Standard_Queue ["Standard FIFO Queue"]
        S1["User A — Song 1"] --> S2["User A — Song 2"] --> S3["User A — Song 3"] --> S4["User B — Song 1"]
    end

    subgraph FairPlay_Queue ["FairPlay Interleaved Queue"]
        F1["User A — Song 1"] --> F2["User B — Song 1"] --> F3["User A — Song 2"] --> F4["User A — Song 3"]
    end
```

### 3. Real-Time DSP Audio Filters
Configure audio effects, equalizer bands, and built-in presets without manual frequency calculations:

::: code-group
```javascript [JavaScript]
// Enable built-in presets
player.filters.setBassBoost("high");
player.filters.set8D(true);
player.filters.setNightcore(true);

// Commit changes to the audio server
await player.setFilters();
```
```typescript [TypeScript]
import type { BassBoostLevel } from "echolink.js";

// Enable built-in presets
const level: BassBoostLevel = "high";
player.filters.setBassBoost(level);
player.filters.set8D(true);
player.filters.setNightcore(true);

// Commit changes to the audio server
await player.setFilters();
```
:::

### 4. Streamlined Voice Connection
EchoLink inspects your Discord client, resolves the guild's voice adapter, dispatches raw gateway events, and maintains voice states with minimal configuration:

::: code-group
```javascript [JavaScript]
// Creating and joining a player
const player = echolink.createPlayer({
  guildId: interaction.guildId,
  voiceChannelId: interaction.member.voice.channel.id,
  textChannelId: interaction.channelId,
});

await player.connect();
```
```typescript [TypeScript]
import type { Player, PlayerCreateOptions } from "echolink.js";

// Creating and joining a player
const playerOptions: PlayerCreateOptions = {
  guildId: interaction.guildId,
  voiceChannelId: interaction.member.voice.channel.id,
  textChannelId: interaction.channelId,
};

const player: Player = echolink.createPlayer(playerOptions);
await player.connect();
```
:::

### 5. Flexible Component Access (All 3 Ways)
The primary recommended approach is exporting your initialized `EchoLink` instance from a dedicated module and importing it across your commands, events, and utilities (`manager.players`, `manager.nodes`). As convenience alternatives, you can also use EchoLink's direct hooks (`usePlayerManager()`, `usePlayer()`, `useQueue()`, `useFilters()`, `useNodeManager()`, `useNode()`) or traverse from `useEchoLink()`. All three ways return the exact same underlying instances:

::: code-group
```javascript [JavaScript]
const { manager } = require("./manager");
const { useEchoLink, usePlayerManager, usePlayer, useQueue } = require("echolink.js");

// Approach 1 (Recommended): Import exported EchoLink instance
const playerManager = manager.players;
const directPlayer = playerManager.get(interaction.guildId);
const directQueue = directPlayer?.queue;

// Approach 2 (Convenience): Direct hooks
const hookPlayerManager = usePlayerManager();
const player = usePlayer(interaction.guildId);
const queue = useQueue(interaction.guildId);

// Approach 3 (Convenience): Through useEchoLink()
const samePlayerManager = useEchoLink().players;
const samePlayer = samePlayerManager.get(interaction.guildId);
const sameQueue = samePlayer?.queue;
```
```typescript [TypeScript]
import { manager } from "./manager.js";
import {
  useEchoLink,
  usePlayerManager,
  usePlayer,
  useQueue,
  type PlayerManager,
  type Player,
  type Queue,
} from "echolink.js";

// Approach 1 (Recommended): Import exported EchoLink instance
const playerManager: PlayerManager<Player> = manager.players;
const directPlayer: Player | undefined = playerManager.get(interaction.guildId!);
const directQueue: Queue | undefined = directPlayer?.queue;

// Approach 2 (Convenience): Direct hooks
const hookPlayerManager: PlayerManager<Player> = usePlayerManager();
const player: Player | undefined = usePlayer(interaction.guildId!);
const queue: Queue | undefined = useQueue(interaction.guildId!);

// Approach 3 (Convenience): Through useEchoLink()
const samePlayerManager: PlayerManager<Player> = useEchoLink().players;
const samePlayer: Player | undefined = samePlayerManager.get(interaction.guildId!);
const sameQueue: Queue | undefined = samePlayer?.queue;
```
:::

> **Not Recommended:** Attaching the Manager instance directly to your Discord client using `client.manager = manager` is not recommended, as it may introduce circular object references and cause `JSON.stringify()` or inspection errors. Prefer exporting and importing `manager` or using EchoLink's [Access Hooks](/api/hooks.md).

### 6. Extensible Class Architecture
When you need custom properties, database synchronization, or custom logging on your players or queues, you can directly subclass EchoLink's exported classes:

::: code-group

```javascript [JavaScript]
const { EchoLink, Player, Connectors } = require("echolink.js");

class CustomPlayer extends Player {
  constructor(manager, options) {
    super(manager, options);
    this.playsCount = 0;
  }
  
  async play(trackOrOptions, maybeOptions) {
    this.playsCount++;
    return super.play(trackOrOptions, maybeOptions);
  }
}

// Pass your custom class directly into ManagerOptions
const manager = new EchoLink(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.DiscordJS(client),
  structures: {
    Player: CustomPlayer,
  },
});
```

```typescript [TypeScript]
import { EchoLink, Player, Connectors, type PlayOptions } from "echolink.js";

class CustomPlayer extends Player {
  public playsCount: number = 0;
  
  public override async play(trackOrOptions?: any, maybeOptions?: PlayOptions): Promise<this> {
    this.playsCount++;
    return super.play(trackOrOptions, maybeOptions);
  }
}

// Pass your custom class directly into ManagerOptions with full type propagation
const manager = new EchoLink<{ Player: typeof CustomPlayer }>(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.DiscordJS(client),
  structures: {
    Player: CustomPlayer,
  },
});
```

:::

---

## 📋 Feature Summary

| Feature | Supported in EchoLink |
| :--- | :---: |
| **NodeLink Support** | ✅ Yes (Native) |
| **Lavalink v4 Compatibility** | ✅ Yes |
| **FairPlay Round-Robin Queue** | ✅ Built-in |
| **Audio Filter Presets (Bass Boost, Nightcore, 8D, etc.)** | ✅ Built-in |
| **15-Band Equalizer** | ✅ Built-in |
| **Equalizer Highpass Fallback (Vanilla Lavalink)** | ✅ Built-in |
| **Synchronized Lyrics (LRCLIB & NodeLink)** | ✅ Built-in |
| **SponsorBlock Segment Skipping** | ✅ Built-in |
| **Smart Autoplay Engine** | ✅ Built-in |
| **Custom Structure Injection** | ✅ Built-in |
| **TypeScript Generics & Strict Typing** | ✅ Full Support |

---

## ⏭️ Next Steps

- Follow the **[Quickstart Guide](./quickstart.md)** to build your first bot.
- Learn about setting up audio servers in **[NodeLink vs Lavalink](./audio-servers.md)**.
- Explore the **[API Reference](/api/manager.md)** for detailed method signatures.
