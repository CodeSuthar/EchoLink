---
title: Repository README
description: Direct synchronization of the root EchoLink repository README.
outline: deep
---

# EchoLink

> **EchoLink is a high-performance audio client for NodeLink and Lavalink, built to make music in your Discord bot effortless, modern, and reliable.**

[![npm version](https://img.shields.io/npm/v/echolink.js?style=flat-square)](https://www.npmjs.com/package/echolink.js)
[![npm downloads](https://img.shields.io/npm/dm/echolink.js?style=flat-square)](https://www.npmjs.com/package/echolink.js)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](https://github.com/CodeSuthar/EchoLink/blob/main/LICENSE)
[![GitHub Release](https://img.shields.io/github/v/release/CodeSuthar/EchoLink?style=flat-square)](https://github.com/CodeSuthar/EchoLink/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/CodeSuthar/EchoLink/ci.yml?branch=main&label=CI&style=flat-square)](https://github.com/CodeSuthar/EchoLink/actions/workflows/ci.yml)

> **Package Name Note:** The project and library are stylised as **EchoLink**, and the package is published on npm at [npmjs.com/package/echolink.js](https://www.npmjs.com/package/echolink.js) under the name **`echolink.js`**.

---

## Highlights

- ⚡ **NodeLink & Lavalink Support**: Connect to NodeLink or Lavalink audio servers with automatic protocol detection via `IamNodelink` headers and `/v4/info`.
- ⚖️ **Built-in FairPlay Queueing**: Prevents a single user from dominating the queue with large playlists by interleaving songs across all active requesters in a fair round-robin order.
- 🎯 **Clean, Developer-First API**: Streamlined architecture with both direct class access and built-in Access Hooks (`useEchoLink()`, `usePlayer()`, `useQueue()`, `useFilters()`, `useNodeManager()`, `usePlayerManager()`, `useNode()`).
- 🧩 **Deep Extensibility**: Supports custom Player, Queue, and Node class injection with full cross-class propagation through `player.manager` and `manager.players.get()`.
- 🎛️ **DSP Audio Filters**: 15-band Equalizer, Timescale (Nightcore, Vaporwave), Bass Boost, 8D, Tremolo, Vibrato, and automatic Equalizer-based Highpass fallback for vanilla Lavalink servers.
- 📜 **Feature Integrations**:
  - **Lyrics**: Native NodeLink `/loadlyrics` with automated fallback to LRCLIB.
  - **SponsorBlock**: Native server segmentation with automated fallback to the SponsorBlock API.
  - **Autoplay**: Recommendation resolution across YouTube Mix, Spotify, Deezer, and SoundCloud.
- 🛡️ **Production Reliability**: Throttled failover migration (max 5 concurrent migrations with backpressure) preventing socket exhaustion.
- 🪶 **Ultra Lightweight**: Zero runtime dependencies beyond `ws`.

---

## Requirements

- **Node.js:** `>= 20.0.0` (verified on Node.js 20, 22, and 24)
- **TypeScript:** `>= 5.0` *(optional — native `.d.ts` and `.d.cts` declarations included)*
- **Audio Server:** NodeLink `v2.x` or Lavalink `v4.x`

---

## Installation

Install **`echolink.js`** from [npm](https://www.npmjs.com/package/echolink.js) using your preferred package manager:

```bash
# npm
npm install echolink.js

# pnpm
pnpm add echolink.js

# Yarn
yarn add echolink.js

# Bun
bun add echolink.js
```

---

## Quickstart (Zero Boilerplate with Connectors)

EchoLink provides plug-and-play gateway connectors for **Discord.js**, **Oceanic.js**, **Discordeno**, and **Eris**. A connector completely automates shard packet sending, raw gateway event forwarding, and client ready initialization:

::: code-group

```javascript [JavaScript]
const { Client, GatewayIntentBits } = require("discord.js");
const { EchoLink, Connectors } = require("echolink.js");

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
});

// Initialize EchoLink with the DiscordJS connector
const manager = new EchoLink(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.DiscordJS(client),
});

manager.on("nodeConnect", (node) => {
  console.log(`Connected to audio node: ${node.identifier}`);
});

manager.on("trackStart", (player, track) => {
  console.log(`Started playing: ${track.title} in guild ${player.guildId}`);
});

client.login(process.env.DISCORD_TOKEN);
```

```typescript [TypeScript]
import { Client, GatewayIntentBits } from "discord.js";
import { EchoLink, Connectors, type Node, type Player, type ITrack, type ManagerOptions } from "echolink.js";

const client: Client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
});

// Initialize EchoLink with the DiscordJS connector
const options: ManagerOptions = {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.DiscordJS(client),
};

const manager: EchoLink = new EchoLink(client, options);

manager.on("nodeConnect", (node: Node) => {
  console.log(`Connected to audio node: ${node.identifier}`);
});

manager.on("trackStart", (player: Player, track: ITrack) => {
  console.log(`Started playing: ${track.info.title} in guild ${player.guildId}`);
});

client.login(process.env.DISCORD_TOKEN);
```

:::

*(Also supports `Connectors.OceanicJS(client)`, `Connectors.Discordeno(bot)`, `Connectors.Eris(client)`, and `Connectors.Seyfert(client)`).*


---

## Quickstart (Manual Shard Wiring)

::: code-group

```javascript [JavaScript]
const { Client, GatewayIntentBits } = require("discord.js");
const { EchoLink } = require("echolink.js");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

// Initialize EchoLink Manager
const manager = new EchoLink(client, {
  nodes: [
    {
      host: "localhost",
      port: 2333,
      password: "youshallnotpass",
      secure: false,
    },
  ],
  sendToShard: (guildId, payload) => {
    const guild = client.guilds.cache.get(guildId);
    guild?.shard.send(payload);
  },
});

// Pass Discord voice gateway dispatches to EchoLink
client.on("raw", (packet) => manager.handleVoiceUpdate(packet));

client.once("ready", () => {
  console.log(`Logged in as ${client.user?.tag}`);
  manager.init();
});

// EchoLink Lifecycle Events
manager.on("nodeConnect", (node) => {
  console.log(`Connected to audio node: ${node.identifier} (${node.isNodeLink ? "NodeLink" : "Lavalink"})`);
});

manager.on("trackStart", (player, track) => {
  console.log(`Started playing: ${track.title} in guild ${player.guildId}`);
});

manager.on("queueEnd", (player) => {
  console.log(`Queue finished for guild ${player.guildId}`);
});

client.login("YOUR_BOT_TOKEN");
```

```typescript [TypeScript]
import { Client, GatewayIntentBits } from "discord.js";
import { EchoLink, type ManagerOptions, type ITrack, type Node, type Player } from "echolink.js";

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

const options: ManagerOptions = {
  nodes: [
    {
      host: "localhost",
      port: 2333,
      password: "youshallnotpass",
      secure: false,
    },
  ],
  sendToShard: (guildId: string, payload: any) => {
    const guild = client.guilds.cache.get(guildId);
    guild?.shard.send(payload);
  },
};

const manager = new EchoLink(client, options);

client.on("raw", (packet: any) => manager.handleVoiceUpdate(packet));

client.once("ready", () => {
  console.log(`Logged in as ${client.user?.tag}`);
  manager.init();
});

manager.on("nodeConnect", (node: Node) => {
  console.log(`Connected to audio node: ${node.identifier} (${node.isNodeLink ? "NodeLink" : "Lavalink"})`);
});

manager.on("trackStart", (player: Player, track: ITrack) => {
  console.log(`Started playing: ${track.info.title} in guild ${player.guildId}`);
});

client.login(process.env.DISCORD_TOKEN);
```

:::


---

## Recommended Manager Access & Access Hooks

### Approach 1 — Export and Import the Manager Instance (Recommended)

The primary recommended approach is to initialize `EchoLink` once in a dedicated module, export the initialized instance, and import it wherever needed across your commands, events, and utilities:

::: code-group

```javascript [JavaScript]
// manager.js
const { EchoLink, Connectors } = require("echolink.js");
const { client } = require("./client");

const manager = new EchoLink(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.DiscordJS(client),
});

module.exports = { manager };
```

```javascript
// commands/play.js
const { manager } = require("../manager");

const player =
  manager.players.get(interaction.guildId) ??
  manager.createPlayer({
    guildId: interaction.guildId,
    voiceChannelId: interaction.member.voice.channelId,
    textChannelId: interaction.channelId,
  });
```

```typescript [TypeScript]
// manager.ts
import { EchoLink, Connectors } from "echolink.js";
import { client } from "./client.js";

export const manager = new EchoLink(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.DiscordJS(client),
});
```

:::

```typescript
// commands/play.ts
import { manager } from "../manager.js";

const player =
  manager.players.get(interaction.guildId!) ??
  manager.createPlayer({
    guildId: interaction.guildId!,
    voiceChannelId: interaction.member.voice.channelId!,
    textChannelId: interaction.channelId,
  });
```

### Approach 2 & 3 — Built-in Access Hooks (Convenience)

As an optional convenience layer, EchoLink provides framework-independent access and action hooks (`useEchoLink()`, `usePlayerManager()`, `usePlayer()`, `createPlayer()`, `destroyPlayer()`, `search()`, `useQueue()`, `useTrack()`, `useFilters()`, `useNodeManager()`, `useNode()`, `useLyrics()`, `useSponsorBlock()`). You can access core components in **three equivalent ways** returning the **exact same underlying objects**:

1. **Exported `EchoLink` instance (Recommended)**: `manager.players`, `manager.players.get(guildId)`, `manager.nodes`
2. **Direct convenience hook**: `usePlayerManager()`, `usePlayer(guildId)`, `useQueue(guildId)`, `useFilters(guildId)`, `useNodeManager()`
3. **Through `useEchoLink()`**: `useEchoLink().players`, `useEchoLink().players.get(guildId)`, `useEchoLink().nodes`

> **Not Recommended — Attaching to the Discord Client (`client.manager = manager`):**
> Attaching the Manager directly onto your Discord client (for example `client.manager = manager`) is **not recommended**, because it may introduce circular object references when EchoLink or its components already hold a reference to the client. This can lead to errors such as `TypeError: Converting circular structure to JSON` during `JSON.stringify()`, logging, debugging, object inspection, or persistence. Prefer exporting and importing `manager` (Approach 1) or using EchoLink's built-in hooks (Approaches 2 & 3).

::: code-group

```javascript [JavaScript]
const { manager } = require("./manager");
const {
  useEchoLink,
  usePlayerManager,
  usePlayer,
  createPlayer,
  destroyPlayer,
  search,
  useQueue,
  useFilters,
  useNodeManager,
} = require("echolink.js");

// Approach 1 (Recommended): Imported EchoLink instance
const playerManager = manager.players;
const player = playerManager.get(interaction.guildId) ?? manager.createPlayer({
  guildId: interaction.guildId,
  voiceChannelId: interaction.member.voice.channelId,
  textChannelId: interaction.channelId,
});

// Approach 2: Direct convenience hooks
const hookPlayerManager = usePlayerManager();
const hookPlayer = usePlayer(interaction.guildId);
const queue = useQueue(interaction.guildId);
const filters = useFilters(interaction.guildId);
const nodes = useNodeManager();

// Approach 3: Through useEchoLink() hook
const samePlayerManager = useEchoLink().players;
const samePlayer = samePlayerManager.get(interaction.guildId);
const sameNodes = useEchoLink().nodes;

// Hook-based actions
const res = await search("Never Gonna Give You Up", interaction.user);
if (res.firstTrack) queue?.add(res.firstTrack);
filters?.setNightcore(true);
await (hookPlayer ?? createPlayer({ guildId: interaction.guildId })).setFilters();
await destroyPlayer(interaction.guildId);
```

```typescript [TypeScript]
import { manager } from "./manager.js";
import {
  useEchoLink,
  usePlayerManager,
  usePlayer,
  createPlayer,
  destroyPlayer,
  search,
  useQueue,
  useFilters,
  useNodeManager,
  type EchoLink,
  type PlayerManager,
  type Player,
  type Queue,
  type Filters,
  type NodeManager,
  type SearchResult,
} from "echolink.js";

// Approach 1 (Recommended): Imported EchoLink instance
const playerManager: PlayerManager<Player> = manager.players;
const directPlayer: Player | undefined = playerManager.get(interaction.guildId!);

// Approach 2: Direct convenience hooks (strongly typed out of the box)
const hookPlayerManager: PlayerManager<Player> = usePlayerManager();
const player: Player =
  usePlayer(interaction.guildId!) ??
  createPlayer({
    guildId: interaction.guildId!,
    voiceChannelId: interaction.member.voice.channelId!,
    textChannelId: interaction.channelId,
  });
const queue: Queue | undefined = useQueue(interaction.guildId!);
const filters: Filters | undefined = useFilters(interaction.guildId!);
const nodes: NodeManager = useNodeManager();

// Approach 3: Through useEchoLink() hook
const activeEchoLink: EchoLink = useEchoLink();
const samePlayerManager: PlayerManager<Player> = activeEchoLink.players;
const samePlayer: Player | undefined = samePlayerManager.get(interaction.guildId!);

const res: SearchResult = await search("Never Gonna Give You Up", interaction.user);
if (res.firstTrack) queue?.add(res.firstTrack);
filters?.setNightcore(true);
await player.setFilters();
await destroyPlayer(interaction.guildId!);
```

:::

---

## Playing Tracks & Searching

::: code-group

```javascript [JavaScript]
// Search for tracks
const res = await manager.search("Never Gonna Give You Up", interaction.user);

if (res.isEmpty) {
  return interaction.reply("No songs found!");
}

const player = manager.createPlayer({
  guildId: interaction.guildId,
  voiceChannelId: interaction.member.voice.channelId,
  textChannelId: interaction.channelId,
});

await player.connect();

if (res.isPlaylist) {
  player.queue.add(res.tracks);
  await interaction.reply(`Queued playlist **${res.playlistInfo?.name}** with ${res.tracks.length} tracks.`);
} else if (res.firstTrack) {
  player.queue.add(res.firstTrack);
  await interaction.reply(`Queued **${res.firstTrack.title}**`);
}

if (!player.playing) {
  await player.play();
}
```

```typescript [TypeScript]
import type { SearchResult, Player } from "echolink.js";

// Search for tracks
const res: SearchResult = await manager.search("Never Gonna Give You Up", interaction.user);

if (res.isEmpty) {
  return interaction.reply("No songs found!");
}

const player: Player = manager.createPlayer({
  guildId: interaction.guildId!,
  voiceChannelId: interaction.member.voice.channelId!,
  textChannelId: interaction.channelId,
});

await player.connect();

if (res.isPlaylist) {
  player.queue.add(res.tracks);
  await interaction.reply(`Queued playlist **${res.playlistInfo?.name}** with ${res.tracks.length} tracks.`);
} else if (res.firstTrack) {
  player.queue.add(res.firstTrack);
  await interaction.reply(`Queued **${res.firstTrack.title}**`);
}

if (!player.playing) {
  await player.play();
}
```

:::

---

## Built-in FairPlay

In voice channels, when a user queues a 50-track playlist, other users are forced to wait hours for their single request to play. **FairPlay** solves this by dynamically interleaving tracks round-robin across different requesters while preserving each requester's chronological song order.

EchoLink's FairPlay behaves as a **persistent player mode**: once enabled, it maintains fair queue distribution continuously across all queue operations—adding tracks, queuing playlists, track removals, autoplay, and playback transitions.

```text
Original Queue:
  User A — Track 1
  User A — Track 2
  User A — Track 3
  User B — Track 1
  User B — Track 2
  User C — Track 1

FairPlay Queue:
  User A — Track 1
  User B — Track 1
  User C — Track 1
  User A — Track 2
  User B — Track 2
  User A — Track 3
```

### Persistent FairPlay Mode

::: code-group

```javascript [JavaScript]
// Enable persistent FairPlay mode
player.setFairPlay(true);

// Disable FairPlay mode (resumes standard FIFO)
player.setFairPlay(false);

// Or enable directly upon player creation
const player = manager.createPlayer({
  guildId: interaction.guildId,
  voiceChannelId: interaction.member.voice.channelId,
  fairPlay: true,
});
```

```typescript [TypeScript]
import type { Player } from "echolink.js";

// Enable persistent FairPlay mode
player.setFairPlay(true);

// Disable FairPlay mode (resumes standard FIFO)
player.setFairPlay(false);

// Or enable directly upon player creation
const player: Player = manager.createPlayer({
  guildId: interaction.guildId!,
  voiceChannelId: interaction.member.voice.channelId!,
  fairPlay: true,
});
```

:::

### Continuous Rotation & Playback Transitions

- When a track finishes and the next track begins, that requester rotates to the end of the active cycle.
- When new requesters arrive mid-queue, they are integrated into the active round without resetting previously waiting users.
- When tracks are removed via `player.queue.remove(index)`, the queue re-compacts in fair order.
- Currently playing tracks are never interrupted or modified.

### One-Time Reorganization

::: code-group

```javascript [JavaScript]
player.reorganizeFairPlay();
```

```typescript [TypeScript]
player.reorganizeFairPlay();
```

:::

### Requester Customization

EchoLink extracts requester information automatically from `track.userData.requester` (supporting Discord User objects, GuildMember objects, string IDs, or numbers). You can also provide custom resolution logic:

::: code-group

```javascript [JavaScript]
player.setFairPlay(true, {
  // Custom requester resolver (e.g. DJ roles or custom session IDs)
  getRequesterId: (track) => track.userData?.customRequesterId,
  // Custom fallback identifier for unassigned tracks
  fallbackRequesterId: "system",
});
```

```typescript [TypeScript]
import type { Track } from "echolink.js";

player.setFairPlay(true, {
  // Custom requester resolver (e.g. DJ roles or custom session IDs)
  getRequesterId: (track: Track): string | undefined => (track.userData as Record<string, any>)?.customRequesterId,
  // Custom fallback identifier for unassigned tracks
  fallbackRequesterId: "system",
});
```

:::

---

## DSP Audio Filters

EchoLink supports standard audio manipulation, built-in presets, and NodeLink-native DSP filters:

::: code-group

```javascript [JavaScript]
// Built-in presets
player.filters.setNightcore(true);
player.filters.setBassBoost("medium"); // "none" | "low" | "medium" | "high"
player.filters.set8D(true);
player.filters.setVaporwave(true);

// Apply custom 15-band equalizer
player.filters.setEqualizer([
  { band: 0, gain: 0.25 },
  { band: 1, gain: 0.15 },
]);

// Apply filters to server
await player.setFilters();
```

```typescript [TypeScript]
import type { EqualizerBand } from "echolink.js";

// Built-in presets
player.filters.setNightcore(true);
player.filters.setBassBoost("medium"); // "none" | "low" | "medium" | "high"
player.filters.set8D(true);
player.filters.setVaporwave(true);

// Apply custom 15-band equalizer
const bands: EqualizerBand[] = [
  { band: 0, gain: 0.25 },
  { band: 1, gain: 0.15 },
];
player.filters.setEqualizer(bands);

// Apply filters to server
await player.setFilters();
```

:::

> **Highpass Fallback**: When running on vanilla Lavalink nodes (which lack native highpass filters), EchoLink automatically approximates highpass filtering by attenuating lower equalizer bands, giving your bot feature parity across any host!

---

## Synchronized Lyrics

::: code-group

```javascript [JavaScript]
// Fetch lyrics for the currently playing track
const lyrics = await player.getLyrics();

if (lyrics && lyrics.syncedLyrics) {
  for (const line of lyrics.syncedLyrics) {
    console.log(`[${line.timestamp}ms] ${line.line}`);
  }
}
```

```typescript [TypeScript]
import type { LyricsResult } from "echolink.js";

// Fetch lyrics for the currently playing track
const lyrics: LyricsResult | null = await player.getLyrics();

if (lyrics && lyrics.syncedLyrics) {
  for (const line of lyrics.syncedLyrics) {
    console.log(`[${line.timestamp}ms] ${line.line}`);
  }
}
```

:::

---

## Player Lifecycle & Automation

EchoLink provides built-in player automation with dedicated events, structured machine-readable reasons, and independent timers for idle queues and empty voice channels:

::: code-group

```javascript [JavaScript]
const player = manager.createPlayer({
  guildId: interaction.guildId,
  voiceChannelId: interaction.member.voice.channelId,
  textChannelId: interaction.channelId,
  autoDestroyOnIdle: true,  // Destroy player after idle inactivity (default: true)
  idleTimeout: 180000,      // Inactivity timeout in ms (default: 3 minutes)
  autoDestroyOnEmpty: true, // Destroy player when voice channel is empty (default: true)
  emptyTimeout: 180000,     // Empty channel timeout in ms (default: 3 minutes)
  pauseOnEmpty: true,       // Auto-pause when voice channel has no listeners (default: true)
  resumeOnJoin: true,       // Auto-resume when listeners return (default: true)
  includeBots: false,       // Include other bots in voice occupancy check (default: false)
});

// Dedicated Lifecycle Events
manager.on("playerIdle", (player, payload) => {
  console.log(payload.message); // "Queue ended. Leaving voice channel in 3 minutes..."
});

manager.on("playerEmpty", (player, payload) => {
  console.log(payload.message); // "Voice channel is empty. Playback paused. Leaving in 3 minutes."
});

manager.on("playerNotEmpty", (player, payload) => {
  console.log(payload.message); // "A member joined the voice channel. Playback resumed."
});

manager.on("playerDisconnect", (player, payload) => {
  console.log(`Disconnected. Reason: ${payload.reason}`); // e.g., "externalDisconnect", "idleTimeout"
});
```

```typescript [TypeScript]
import type {
  Player,
  PlayerIdlePayload,
  PlayerEmptyPayload,
  PlayerNotEmptyPayload,
  PlayerDisconnectPayload,
} from "echolink.js";

const player: Player = manager.createPlayer({
  guildId: interaction.guildId!,
  voiceChannelId: interaction.member.voice.channelId!,
  textChannelId: interaction.channelId,
  autoDestroyOnIdle: true,  // Destroy player after idle inactivity (default: true)
  idleTimeout: 180000,      // Inactivity timeout in ms (default: 3 minutes)
  autoDestroyOnEmpty: true, // Destroy player when voice channel is empty (default: true)
  emptyTimeout: 180000,     // Empty channel timeout in ms (default: 3 minutes)
  pauseOnEmpty: true,       // Auto-pause when voice channel has no listeners (default: true)
  resumeOnJoin: true,       // Auto-resume when listeners return (default: true)
  includeBots: false,       // Include other bots in voice occupancy check (default: false)
});

// Dedicated Lifecycle Events
manager.on("playerIdle", (player: Player, payload: PlayerIdlePayload) => {
  console.log(payload.message); // "Queue ended. Leaving voice channel in 3 minutes..."
});

manager.on("playerEmpty", (player: Player, payload: PlayerEmptyPayload) => {
  console.log(payload.message); // "Voice channel is empty. Playback paused. Leaving in 3 minutes."
});

manager.on("playerNotEmpty", (player: Player, payload: PlayerNotEmptyPayload) => {
  console.log(payload.message); // "A member joined the voice channel. Playback resumed."
});

manager.on("playerDisconnect", (player: Player, payload: PlayerDisconnectPayload) => {
  console.log(`Disconnected. Reason: ${payload.reason}`); // e.g., "externalDisconnect", "idleTimeout"
});
```

:::

---

## Direct Class Extension

EchoLink publicly exports all core classes (`Manager`, `Player`, `Queue`, `Filters`, `Node`, `Track`). Developers can directly import and extend them using standard JavaScript and TypeScript inheritance:

::: code-group

```javascript [JavaScript]
const { EchoLink, Player } = require("echolink.js");

class CustomPlayer extends Player {
  totalTracksPlayed = 0;

  async play(track, options) {
    this.totalTracksPlayed++;
    console.log(`[Analytics] Guild ${this.guildId} started track #${this.totalTracksPlayed}`);
    return super.play(track, options);
  }

  announce() {
    console.log(`Player active in guild: ${this.guildId}`);
  }
}

const manager = new EchoLink(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  sendToShard: () => {},
  structures: {
    Player: CustomPlayer,
  },
});
```

```typescript [TypeScript]
import { EchoLink, Player, type PlayOptions } from "echolink.js";

class CustomPlayer extends Player {
  public totalTracksPlayed: number = 0;

  public override async play(track?: any, options?: PlayOptions): Promise<this> {
    this.totalTracksPlayed++;
    console.log(`[Analytics] Guild ${this.guildId} started track #${this.totalTracksPlayed}`);
    return super.play(track, options);
  }

  public announce(): void {
    console.log(`Player active in guild: ${this.guildId}`);
  }
}

const manager = new EchoLink<{ Player: typeof CustomPlayer }>(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  sendToShard: () => {},
  structures: {
    Player: CustomPlayer,
  },
});
```

:::


---

## License

EchoLink is licensed under the [Apache-2.0 License](https://github.com/CodeSuthar/EchoLink/blob/main/LICENSE).
