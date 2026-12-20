---
title: EchoLink Client API
description: Comprehensive API documentation for the primary EchoLink orchestrator class.
---

# 📚 EchoLink Client API

`EchoLink` is the primary exported orchestration class. It manages audio node connections ([`NodeManager`](/api/nodes.md)), routes Discord voice gateway packets, exposes active player lifecycles at `manager.players` ([`PlayerManager`](/api/PlayerManager.md)), and provides high-level search and track resolution methods.

::: info Accessing EchoLink Across Commands & Modules
EchoLink's core is **strictly client-free** (`new EchoLink({ nodes, clientId, send, connector })`) and holds zero internal references to your Discord client. You can export `manager` from a shared module, attach `client.manager = manager` safely without circular references, or use EchoLink's built-in [Access Hooks](/api/hooks.md) (`useEchoLink()`, `usePlayer()`, `useQueue()`, `useFilters()`, `useMixer()`, `useVoiceReceiver()`, `createHooks(manager)`).
:::

::: code-group

```javascript [JavaScript]
const { EchoLink } = require("echolink.js");
const { DiscordJS } = require("echolink.js/connectors");
```

```typescript [TypeScript]
import { EchoLink, type EchoLinkOptions } from "echolink.js";
import { DiscordJS } from "echolink.js/connectors";
```

:::

---

## 🏗️ Constructor

::: code-group

```javascript [JavaScript]
const echolink = new EchoLink({
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new DiscordJS(client),
});
```

```typescript [TypeScript]
const echolink = new EchoLink({
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new DiscordJS(client),
});
```

:::

### Signature

`new EchoLink(options)` — initializes the strictly client-free audio manager from [`EchoLinkOptions`](#options-echolinkoptions).

### Options (`EchoLinkOptions`)

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `nodes` | `NodeConfig[]` | *Required* | Array of audio node connection configurations. |
| `clientId` | `string \| null` | `null` | Bot's Discord user ID (automatically populated by a connector or `manager.init(clientId)`). |
| `send` | `(guildId, payload) => void` | *Auto-wired by connector* | Callback dispatching Discord gateway OP 4 voice payloads to the target guild shard. |
| `connector` | `Connector` | `undefined` | Optional Discord library adapter (`echolink.js/connectors` or `Connectors.*`) stored privately without coupling core structures. |
| `isDefaultInstance` | `boolean` | `false` | Promotes this instance as the default primary target for zero-argument Access Hooks when running multiple managers. |
| `defaultSearchPlatform` | `string` | `"ytsearch"` | Default search prefix used when queries lack a URL or platform prefix. |
| `defaultFairPlay` | `boolean` | `false` | Whether newly created players enable FairPlay queue interleaving by default. |
| `structures` | `object` | `{}` | Custom subclass injections for `Player`, `Queue`, `Filters`, or `Node`. |
| `autoResume` | `boolean` | `false` | Enables automatic session resumption on node reconnection. |
| `resumeTimeout` | `number` | `60` | Node session resumption timeout in seconds. |
| `autoSkip` | `boolean` | `true` | Automatically advances to the next track when playback ends or fails. |
| `nodeSelectionStrategy` | `NodeSelectionStrategy` | `"leastLoad"` | Strategy for selecting optimal audio nodes (`"leastLoad"`, `"roundRobin"`, `"latency"`, `"region"`, custom callback, etc.). |
| `nodeOptions` | `NodeManagerOptions` | `undefined` | Cluster node selection and unhealthy-node avoidance settings. |
| `autoDestroyOnIdle` | `boolean` | `true` | Automatically destroys player when queue is empty and playback is idle. |
| `idleTimeout` | `number` | `180000` | Inactivity destruction delay in milliseconds (default: 3 minutes). |
| `autoDestroyOnEmpty` | `boolean` | `true` | Automatically destroys player when voice channel is deserted. |
| `emptyTimeout` | `number` | `180000` | Empty channel destruction delay in milliseconds (default: 3 minutes). |
| `pauseOnEmpty` | `boolean` | `true` | Automatically pauses playback when listeners leave voice channel. |
| `resumeOnJoin` | `boolean` | `true` | Automatically resumes playback when a listener rejoins. |
| `includeBots` | `boolean` | `false` | Include other bot accounts (excluding self) when evaluating voice occupancy. |
| `selfDeaf` | `boolean` | `true` | Automatically self-deafens the bot on voice join. |
| `selfMute` | `boolean` | `false` | Automatically self-mutes the bot on voice join. |

---

## 🔑 Properties

| Property | Type | Description |
| :--- | :--- | :--- |
| `nodes` | `NodeManager` | Cluster manager containing all registered `Node` instances. |
| `players` | `PlayerManager<TPlayer>` | Collection manager storing all active `Player` instances indexed by guild ID. |
| `lyrics` | `LyricsProvider` | Built-in LRCLIB and NodeLink lyrics extraction provider. |
| `sponsorBlock` | `SponsorBlockProvider` | SponsorBlock segment skip controller. |
| `groups` | `GroupProvider` | Guild group audio sharing controller. |
| `autoplay` | `AutoplayProvider` | Smart autoplay recommendation engine. |
| `clientId` | `string \| null` | The bot user's Discord ID. |
| `initiated` | `boolean` | Whether `init()` has been called. |

---

## 🛠️ Methods

### `use(connector): this`
Attaches a Discord gateway connector instance dynamically at runtime (`echolink.js/connectors`). The connector is stored privately, forwards voice state/server raw packets, populates `clientId` + calls `init()`, and provides shard payload dispatching.

::: code-group

```javascript [JavaScript]
const { EchoLink, Connectors } = require("echolink.js");

const echolink = new EchoLink({
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }]
});

// Attach connector dynamically
echolink.use(new Connectors.DiscordJS(client));
```

```typescript [TypeScript]
import { EchoLink, Connectors } from "echolink.js";

const echolink = new EchoLink({
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }]
});

// Attach connector dynamically
echolink.use(new Connectors.DiscordJS(client));
```

:::

---

### `init(): Promise<this>`
Initializes the manager, automatically resolves the bot user ID from `client`, and connects all configured audio nodes. (Note: built-in connectors call `init()` automatically on client ready; calling it again is safe and idempotent.)

::: code-group
```javascript [JavaScript]
client.once("ready", () => {
  echolink.init();
});
```
```typescript [TypeScript]
client.once("ready", () => {
  echolink.init();
});
```
:::

---

### `search(query, requester)`
Searches for tracks across configured audio nodes using the optimal least-load node. Automatically detects direct URLs (YouTube, Spotify, SoundCloud, Apple Music, Deezer, etc.) or prefixes the default search platform.

::: code-group
```javascript [JavaScript]
const res = await echolink.search("never gonna give you up", interaction.user);

console.log(res.loadType); // "track" | "playlist" | "search" | "empty" | "error"
console.log(res.tracks);   // Array of Track instances
```
```typescript [TypeScript]
import type { SearchResult } from "echolink.js";

const res: SearchResult = await echolink.search("never gonna give you up", interaction.user);

console.log(res.loadType); // "track" | "playlist" | "search" | "empty" | "error"
console.log(res.tracks);   // Array of Track instances
```
:::

---

### `createPlayer(options)`
Creates or returns an active `Player` for the specified guild.

::: code-group
```javascript [JavaScript]
const player = echolink.createPlayer({
  guildId: interaction.guildId,
  voiceChannelId: interaction.member.voice.channel.id,
  textChannelId: interaction.channelId,
  volume: 80,
  selfDeaf: true,
});
```
```typescript [TypeScript]
import type { Player, PlayerCreateOptions } from "echolink.js";

const playerOptions: PlayerCreateOptions = {
  guildId: interaction.guildId!,
  voiceChannelId: interaction.member.voice.channel.id,
  textChannelId: interaction.channelId,
  volume: 80,
  selfDeaf: true,
};

const player: Player = echolink.createPlayer(playerOptions);
```
:::

#### `PlayerCreateOptions`

| Option | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `guildId` | `string` | **Yes** | Target Discord guild ID. |
| `voiceChannelId` | `string \| null` | No | Voice channel ID to join. |
| `textChannelId` | `string \| null` | No | Default text channel ID for announcements. |
| `node` | `string` | No | Specific node identifier to force player onto (defaults to optimal node). |
| `region` | `string` | No | Preferred node voice region identifier. |
| `nodeStrategy` | `NodeSelectionStrategy` | No | Per-player node selection strategy override. |
| `volume` | `number` | No | Initial player volume (0–1000, default: `100`). |
| `selfDeaf` | `boolean` | No | Whether the bot deafens itself upon joining (default: `true`). |
| `selfMute` | `boolean` | No | Whether the bot mutes itself upon joining (default: `false`). |
| `fairPlay` | `boolean` | No | Enable FairPlay round-robin queue (default: `false`). |
| `fairPlayOptions` | `FairPlayOptions` | No | Custom requester extraction & fallback options for FairPlay. |
| `autoLeave` | `boolean` | No | Legacy alias mapped to `autoDestroyOnIdle` if unset. |
| `autoDestroyOnIdle` | `boolean` | No | Override manager `autoDestroyOnIdle`. |
| `idleTimeout` | `number` | No | Override manager `idleTimeout` in ms. |
| `autoDestroyOnEmpty` | `boolean` | No | Override manager `autoDestroyOnEmpty`. |
| `emptyTimeout` | `number` | No | Override manager `emptyTimeout` in ms. |
| `pauseOnEmpty` | `boolean` | No | Override manager `pauseOnEmpty`. |
| `resumeOnJoin` | `boolean` | No | Override manager `resumeOnJoin`. |
| `includeBots` | `boolean` | No | Override manager `includeBots`. |
| `data` | `Record<string, unknown>` | No | Initial metadata merged into `player.customData`. |
| `client` | `any` | No | Override client reference attached to this player. |

---

### `getPlayer(guildId)`
Retrieves an active `Player` instance for the specified guild ID. Equivalent to `echolink.players.get(guildId)` or `usePlayer(guildId)`.

::: code-group
```javascript [JavaScript]
const { usePlayer } = require("echolink.js");

// Via Manager instance
const player = echolink.getPlayer(interaction.guildId);
await player?.pause();

// Or via Access Hook
const hookedPlayer = usePlayer(interaction.guildId);
await hookedPlayer?.pause();
```
```typescript [TypeScript]
import { usePlayer, type Player } from "echolink.js";

// Via Manager instance
const player: Player | undefined = echolink.getPlayer(interaction.guildId!);
await player?.pause();

// Or via Access Hook
const hookedPlayer: Player | undefined = usePlayer(interaction.guildId!);
await hookedPlayer?.pause();
```
:::

---

### `destroyPlayer(guildId, reason)`
Destroys the player, clears server audio state, and disconnects from the voice channel.

::: code-group
```javascript [JavaScript]
await echolink.destroyPlayer(interaction.guildId);
```
```typescript [TypeScript]
await echolink.destroyPlayer(interaction.guildId!);
```
:::

---

### `handleVoiceUpdate(packet)` / `packetUpdate(packet)`
Universal voice gateway packet handler (`packetUpdate` is an alias for `handleVoiceUpdate`). Accepts raw Discord gateway packets (`client.on("raw")`), voice state updates, or voice server updates.

::: code-group
```javascript [JavaScript]
// Discord.js v14 raw gateway hook (when not using Connectors)
client.on("raw", (packet) => {
  echolink.handleVoiceUpdate(packet);
});
```
```typescript [TypeScript]
// Discord.js v14 raw gateway hook (when not using Connectors)
client.on("raw", (packet: unknown) => {
  echolink.handleVoiceUpdate(packet);
});
```
:::

---

### `handleVoiceStateUpdate(oldState, newState?)`
Forwards high-level `voiceStateUpdate` events from Discord libraries when operating without a built-in connector.

::: code-group
```javascript [JavaScript]
client.on("voiceStateUpdate", (oldState, newState) => {
  echolink.handleVoiceStateUpdate(oldState, newState);
});
```
```typescript [TypeScript]
client.on("voiceStateUpdate", (oldState, newState) => {
  echolink.handleVoiceStateUpdate(oldState, newState);
});
```
:::

---

### `sendToShard(guildId, payload)`
Forwards an OP 4 / gateway voice payload to the configured shard sender or connector.

---

### `destroy()`
Gracefully destroys all active players, disconnects all audio nodes, cleans up connector listeners, and unregisters the manager from EchoLink hooks.

::: code-group
```javascript [JavaScript]
await echolink.destroy();
```
```typescript [TypeScript]
await echolink.destroy();
```
:::
