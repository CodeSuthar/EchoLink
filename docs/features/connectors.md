---
title: Discord Library Connectors
description: Plug-and-play connectors for Discord.js, Eris, Oceanic.js, Seyfert, and Discordeno in EchoLink.
---

# 🔌 Discord Library Connectors

EchoLink includes built-in **Connectors** for all major Discord library ecosystems. 

Connectors automatically bridge Discord gateway events and voice packet transmission to EchoLink without requiring manual `sendToShard` functions, `client.on("raw")` handlers, or manual `echolink.init()` calls.

---

## ⚡ Supported Connectors

| Library | Connector Class | Gateway Hook | Voice Send Mechanism |
| :--- | :--- | :--- | :--- |
| **Discord.js** (v14 & v13) | `Connectors.DiscordJS` | `client.on("raw")` | `guild.shard.send(payload)` |
| **Eris** | `Connectors.Eris` | `client.on("rawWS")` | `guild.shard.sendWS(op, d)` |
| **Oceanic.js** | `Connectors.OceanicJS` | `client.on("packet")` | `guild.shard.send(op, d)` |
| **Seyfert** | `Connectors.Seyfert` | `client.events.values.raw` | `client.gateway.send(shardId, payload)` |
| **Discordeno** | `Connectors.Discordeno` | `bot.events.raw` | `client.gateway.sendWebsocketMessage` |

---

## 🚀 Setup Comparison: With vs Without Connector

### Automated Setup (With Connector)

With a connector, `sendToShard`, raw voice packet listeners, and ready lifecycle initialization are handled automatically:

::: code-group

```javascript [JavaScript]
const { Client, GatewayIntentBits } = require("discord.js");
const { EchoLink, Connectors } = require("echolink.js");

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
});

// Pass connector: sendToShard, raw packets, and ready init are automatic!
const echolink = new EchoLink(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.DiscordJS(client),
});

client.login(process.env.DISCORD_TOKEN);
```

```typescript [TypeScript]
import { Client, GatewayIntentBits } from "discord.js";
import { EchoLink, Connectors, type ManagerOptions } from "echolink.js";

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
});

// Pass connector: sendToShard, raw packets, and ready init are automatic!
const options: ManagerOptions = {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.DiscordJS(client),
};

const echolink = new EchoLink(client, options);

client.login(process.env.DISCORD_TOKEN);
```

:::

### Manual Setup (Without Connector)

If you prefer full manual control over gateway routing and packet dispatching:

::: code-group

```javascript [JavaScript]
const { Client, GatewayIntentBits } = require("discord.js");
const { EchoLink } = require("echolink.js");

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
});

const echolink = new EchoLink(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  // Manual shard routing
  sendToShard: (guildId, payload) => {
    client.guilds.cache.get(guildId)?.shard.send(payload);
  },
});

// Manual raw gateway packet hook
client.on("raw", (data) => echolink.handleVoiceUpdate(data));

// Manual ready initialization
client.once("ready", () => echolink.init());

client.login(process.env.DISCORD_TOKEN);
```

```typescript [TypeScript]
import { Client, GatewayIntentBits } from "discord.js";
import { EchoLink, type ManagerOptions } from "echolink.js";

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
});

const options: ManagerOptions = {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  // Manual shard routing
  sendToShard: (guildId: string, payload: unknown) => {
    client.guilds.cache.get(guildId)?.shard.send(payload as any);
  },
};

const echolink = new EchoLink(client, options);

// Manual raw gateway packet hook
client.on("raw", (data: unknown) => echolink.handleVoiceUpdate(data));

// Manual ready initialization
client.once("ready", () => {
  echolink.init();
});

client.login(process.env.DISCORD_TOKEN);
```

:::

---

## 💻 Library Usage Examples

### 1. Discord.js v14

::: code-group

```javascript [JavaScript]
const { Client, GatewayIntentBits } = require("discord.js");
const { EchoLink, Connectors } = require("echolink.js");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
  ],
});

const echolink = new EchoLink(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.DiscordJS(client),
});

echolink.on("nodeConnect", (node) => {
  console.log(`[EchoLink] Audio node connected: ${node.identifier}`);
});

client.login(process.env.DISCORD_TOKEN);
```

```typescript [TypeScript]
import { Client, GatewayIntentBits } from "discord.js";
import { EchoLink, Connectors } from "echolink.js";

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
  ],
});

const echolink = new EchoLink(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.DiscordJS(client),
});

echolink.on("nodeConnect", (node) => {
  console.log(`[EchoLink] Audio node connected: ${node.identifier}`);
});

client.login(process.env.DISCORD_TOKEN);
```

:::

---

### 2. Eris

::: code-group

```javascript [JavaScript]
const Eris = require("eris");
const { EchoLink, Connectors } = require("echolink.js");

const client = new Eris("Bot YOUR_TOKEN", {
  intents: ["guilds", "guildVoiceStates"],
});

const echolink = new EchoLink(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.Eris(client),
});

client.connect();
```

```typescript [TypeScript]
import Eris from "eris";
import { EchoLink, Connectors } from "echolink.js";

const client = new Eris("Bot YOUR_TOKEN", {
  intents: ["guilds", "guildVoiceStates"],
});

const echolink = new EchoLink(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.Eris(client),
});

client.connect();
```

:::

---

### 3. Oceanic.js

::: code-group

```javascript [JavaScript]
const { Client } = require("oceanic.js");
const { EchoLink, Connectors } = require("echolink.js");

const client = new Client({
  auth: "Bot YOUR_TOKEN",
  gateway: {
    intents: ["GUILDS", "GUILD_VOICE_STATES"],
  },
});

const echolink = new EchoLink(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.OceanicJS(client),
});

client.connect();
```

```typescript [TypeScript]
import { Client } from "oceanic.js";
import { EchoLink, Connectors } from "echolink.js";

const client = new Client({
  auth: "Bot YOUR_TOKEN",
  gateway: {
    intents: ["GUILDS", "GUILD_VOICE_STATES"],
  },
});

const echolink = new EchoLink(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.OceanicJS(client),
});

client.connect();
```

:::

---

### 4. Discordeno

::: code-group

```javascript [JavaScript]
const { createBot } = require("@discordeno/bot");
const { EchoLink, Connectors } = require("echolink.js");

const bot = createBot({
  token: process.env.DISCORD_TOKEN,
  events: {},
});

const echolink = new EchoLink(bot, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.Discordeno(bot),
});
```

```typescript [TypeScript]
import { createBot } from "@discordeno/bot";
import { EchoLink, Connectors } from "echolink.js";

const bot = createBot({
  token: process.env.DISCORD_TOKEN!,
  events: {},
});

const echolink = new EchoLink(bot, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.Discordeno(bot),
});
```

:::

---

### 5. Dynamic Attachment (`manager.use()`)

If you instantiate your `EchoLink` manager before registering event hooks, you can attach the connector dynamically at any time using `manager.use()`:

::: code-group

```javascript [JavaScript]
const { EchoLink, Connectors } = require("echolink.js");

const echolink = new EchoLink(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
});

// Later in your application startup:
echolink.use(new Connectors.DiscordJS(client));
```

```typescript [TypeScript]
import { EchoLink, Connectors } from "echolink.js";

const echolink = new EchoLink(client, {
  nodes: [{ host: "localhost", port: 2333, password: "youshallnotpass" }],
});

// Later in your application startup:
echolink.use(new Connectors.DiscordJS(client));
```

:::

---

## 🛠️ Custom Connectors

To connect EchoLink to a custom Discord library or microservices gateway, extend the abstract `Connector` base class:

::: code-group

```javascript [JavaScript]
const { Connector } = require("echolink.js");

class CustomMicroserviceConnector extends Connector {
  constructor(ipcClient) {
    super(ipcClient);
  }

  listen(ipcClient) {
    // Listen for voice state and server packets from your gateway cluster
    ipcClient.on("gatewayPacket", (packet) => {
      this.manager.handleVoiceUpdate(packet);
    });

    // Auto-init manager when gateway cluster connects
    ipcClient.on("clusterReady", () => {
      this.manager.init();
    });
  }

  send(guildId, payload) {
    // Send voice state payload across your IPC/RabbitMQ bus
    this.client.publishVoicePayload(guildId, payload);
  }
}

module.exports = { CustomMicroserviceConnector };
```

```typescript [TypeScript]
import { Connector } from "echolink.js";

export class CustomMicroserviceConnector extends Connector {
  constructor(ipcClient: any) {
    super(ipcClient);
  }

  public listen(ipcClient: any): void {
    // Listen for voice state and server packets from your gateway cluster
    ipcClient.on("gatewayPacket", (packet: any) => {
      this.manager.handleVoiceUpdate(packet);
    });

    // Auto-init manager when gateway cluster connects
    ipcClient.on("clusterReady", () => {
      this.manager.init();
    });
  }

  public send(guildId: string, payload: any): void {
    // Send voice state payload across your IPC/RabbitMQ bus
    this.client.publishVoicePayload(guildId, payload);
  }
}
```

:::
