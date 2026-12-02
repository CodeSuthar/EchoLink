---
title: Manager Options
description: Detailed documentation for all configuration parameters available in ManagerOptions.
---

# ⚙️ Manager Options

When instantiating `EchoLink` (or `Manager`), you pass your required `client` instance as the first argument and a `ManagerOptions` configuration object as the second argument (`new EchoLink(client, options)`). This guide explains every available option.

::: code-group

```javascript [JavaScript]
const { EchoLink, Connectors } = require("echolink.js");
const { Client, GatewayIntentBits } = require("discord.js");

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates]
});

const echolink = new EchoLink(client, {
  nodes: [
    {
      identifier: "Primary Node",
      host: "localhost",
      port: 2333,
      password: "youshallnotpass",
      secure: false
    }
  ],
  connector: new Connectors.DiscordJS(client),
  defaultSearchPlatform: "ytsearch",
  autoDestroyOnIdle: true,
  idleTimeout: 180000,
  autoDestroyOnEmpty: true,
  emptyTimeout: 180000,
  pauseOnEmpty: true,
  resumeOnJoin: true,
  includeBots: false,
  selfDeaf: true
});
```

```typescript [TypeScript]
import { EchoLink, Connectors, type ManagerOptions } from "echolink.js";
import { Client, GatewayIntentBits } from "discord.js";

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates]
});

const options: ManagerOptions = {
  nodes: [
    {
      identifier: "Primary Node",
      host: "localhost",
      port: 2333,
      password: "youshallnotpass",
      secure: false
    }
  ],
  connector: new Connectors.DiscordJS(client),
  defaultSearchPlatform: "ytsearch",
  autoDestroyOnIdle: true,
  idleTimeout: 180000,
  autoDestroyOnEmpty: true,
  emptyTimeout: 180000,
  pauseOnEmpty: true,
  resumeOnJoin: true,
  includeBots: false,
  selfDeaf: true
};

const echolink = new EchoLink(client, options);
```

:::

---

## 📋 Comprehensive Options Reference

### `connector` *(Optional, Recommended)*
- **Type:** `Connector`
- **Description:** A library gateway connector instance (e.g. `new Connectors.DiscordJS(client)`, `new Connectors.Eris(client)`, `new Connectors.OceanicJS(client)`, `new Connectors.Discordeno(bot)`, `new Connectors.Seyfert(client)`). Automatically attaches event listeners (`raw`, `packet`, `ready`) and handles guild shard packet forwarding (`send`). When `connector` is provided, `sendToShard` is optional.

---

### `nodes` *(Required)*
- **Type:** `NodeConfig[]`
- **Description:** Array of audio server configurations. Each node requires:
  - `name` / `identifier` (`string`): Unique label for logging.
  - `host` (`string`): IP address or hostname.
  - `port` (`number`): Port number (e.g. `2333`).
  - `password` (`string`): Authorization password (e.g. `"youshallnotpass"`).
  - `secure` (`boolean`, optional): Whether SSL/WSS is enabled (default: `false`).

---

### `sendToShard` *(Required if no connector)*
- **Type:** `(guildId: string, payload: GuildShardPayload) => void`
- **Description:** Callback delivering gateway packets from EchoLink to Discord voice servers. Only required when not using a [`connector`](#connector-optional-recommended) (including auto-detection from the `client` argument).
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

---

### `client` *(First Constructor Argument — Required)*
- **Type:** `any`
- **Description:** Your Discord client instance is passed as the required first argument to `new EchoLink(client, options)` (rather than inside `ManagerOptions`). EchoLink uses it to resolve your bot's user ID automatically on `echolink.init()`, auto-detect supported connectors, and resolve `player.guild`, `player.voiceChannel`, and `player.textChannel`.

---

### `defaultSearchPlatform` *(Optional)*
- **Type:** `"ytsearch" | "ytmsearch" | "spsearch" | "scsearch" | "amsearch" | "dzsearch"`
- **Default:** `"ytsearch"`
- **Description:** Search engine prefix applied when a query is plain text without an explicit URL or prefix.

---

### `defaultFairPlay` *(Optional)*
- **Type:** `boolean`
- **Default:** `false`
- **Description:** Whether newly created players automatically activate FairPlay round-robin queue interleaving.

---

### `structures` *(Optional)*
- **Type:** `StructureConfig`
- **Default:** `{}`
- **Description:** Custom subclasses to replace standard EchoLink classes:
  - `Player?: typeof Player`
  - `Queue?: typeof Queue`
  - `Filters?: typeof Filters`
  - `Node?: typeof Node`

---

### `autoResume` *(Optional)*
- **Type:** `boolean`
- **Default:** `false`
- **Description:** Enables automatic session resumption on node reconnection.

---

### `resumeTimeout` *(Optional)*
- **Type:** `number`
- **Default:** `60`
- **Description:** Duration in seconds the audio node will keep sessions alive while disconnected.

---

### `autoSkip` *(Optional)*
- **Type:** `boolean`
- **Default:** `true`
- **Description:** Automatically advances to the next track when `trackEnd` is emitted with reason `"finished"`.

---

### `nodeSelectionStrategy` *(Optional)*
- **Type:** `NodeSelectionStrategy` (`"leastLoad" | "penalty" | "leastPlayers" | "playingPlayers" | "cpu" | "cpuSystem" | "cpuLavalink" | "memory" | "latency" | "uptime" | "roundRobin" | "random" | "priority" | "region" | ((nodes, context) => Node | undefined)`)
- **Default:** `"leastLoad"`
- **Description:** Configures how `NodeManager.getOptimalNode()` selects an audio node for new players and track searches.

---

### `nodeOptions` *(Optional)*
- **Type:** `NodeManagerOptions`
- **Description:** Cluster load-balancing and health filtering options:
  - `selectionStrategy?: NodeSelectionStrategy`
  - `avoidUnhealthyNodes?: boolean` *(default: `false`)*
  - `maxCpuLoad?: number` *(default: `80`)*
  - `maxMemoryUsage?: number` *(default: `90`)*

---

### `autoDestroyOnIdle` *(Optional)*
- **Type:** `boolean`
- **Default:** `true`
- **Description:** Automatically destroys the player when playback is idle and the queue is empty for longer than `idleTimeout`.

---

### `idleTimeout` *(Optional)*
- **Type:** `number`
- **Default:** `180000` (3 minutes)
- **Description:** Timeout in milliseconds before destroying an idle player.

---

### `autoDestroyOnEmpty` *(Optional)*
- **Type:** `boolean`
- **Default:** `true`
- **Description:** Automatically destroys the player when all human listeners leave the voice channel for longer than `emptyTimeout`.

---

### `emptyTimeout` *(Optional)*
- **Type:** `number`
- **Default:** `180000` (3 minutes)
- **Description:** Timeout in milliseconds before destroying a player left alone in a voice channel.

---

### `pauseOnEmpty` *(Optional)*
- **Type:** `boolean`
- **Default:** `true`
- **Description:** Automatically pauses playback when no human listeners remain in the voice channel.

---

### `resumeOnJoin` *(Optional)*
- **Type:** `boolean`
- **Default:** `true`
- **Description:** Automatically resumes playback when a listener joins a previously empty voice channel.

---

### `includeBots` *(Optional)*
- **Type:** `boolean`
- **Default:** `false`
- **Description:** Whether other bot accounts (excluding the bot itself) count as active listeners when evaluating voice channel occupancy (`updateVoiceChannelOccupancy`). Can be overridden per player.

---

### `selfDeaf` *(Optional)*
- **Type:** `boolean`
- **Default:** `true`
- **Description:** Whether the bot automatically self-deafens upon joining voice channels.

---

### `selfMute` *(Optional)*
- **Type:** `boolean`
- **Default:** `false`
- **Description:** Whether the bot self-mutes upon joining voice channels.
