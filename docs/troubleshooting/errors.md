---
title: Error Solutions Guide
description: Troubleshooting common runtime errors, connection refusals, and missing Discord permissions.
---

# 🩺 Error Solutions Guide

This guide covers common issues and their immediate solutions when developing with EchoLink.

---

## 🔴 `Error: options.nodes must be an array of Node configurations`

### Cause
You instantiated `new EchoLink()` without passing a valid `nodes` array.

### Solution
Ensure `options.nodes` contains at least one node object:

::: code-group
```javascript [JavaScript]
const { EchoLink, Connectors } = require("echolink.js");

const echolink = new EchoLink(client, {
  nodes: [
    {
      identifier: "Main",
      host: "localhost",
      port: 2333,
      password: "youshallnotpass",
    },
  ],
  connector: new Connectors.DiscordJS(client),
});
```
```typescript [TypeScript]
import { EchoLink, Connectors, type ManagerOptions } from "echolink.js";

const options: ManagerOptions = {
  nodes: [
    {
      identifier: "Main",
      host: "localhost",
      port: 2333,
      password: "youshallnotpass",
    },
  ],
  connector: new Connectors.DiscordJS(client),
};

const echolink = new EchoLink(client, options);
```
:::

---

## 🔴 `ECONNREFUSED 127.0.0.1:2333`

### Cause
EchoLink cannot connect to your NodeLink or Lavalink server because it is not running or the port is blocked.

### Solution
1. Verify NodeLink or Lavalink is running:
   ```bash
   curl http://127.0.0.1:2333/version
   ```
2. Verify the `port` and `password` in your node configuration match your server configuration.
3. If using Docker, ensure port forwarding `-p 2333:2333` is configured.

---

## 🔴 `EchoLink search: No audio nodes are currently connected`

### Cause
`echolink.search()` was called before any audio node established an authenticated WebSocket connection.

### Solution
Wait for the `nodeConnect` event or ensure `echolink.init()` was called after the bot logged in:

::: code-group
```javascript [JavaScript]
client.once("ready", async () => {
  await echolink.init();
});

echolink.on("nodeConnect", (node) => {
  console.log(`Node ${node.identifier} is ready for searches!`);
});
```
```typescript [TypeScript]
import type { Node } from "echolink.js";

client.once("ready", async () => {
  await echolink.init();
});

echolink.on("nodeConnect", (node: Node) => {
  console.log(`Node ${node.identifier} is ready for searches!`);
});
```
:::

---

## 🔴 `Player has no active session`

### Cause
Attempting to call `player.play()` before the audio node has established a session or before `player.connect()` completed voice negotiation.

### Solution
Always ensure you `await player.connect()` before calling `player.play()`:

::: code-group
```javascript [JavaScript]
const player = echolink.createPlayer({
  guildId: interaction.guildId,
  voiceChannel: voiceChannel.id,
  textChannel: interaction.channelId,
});

await player.connect();
await player.play();
```
```typescript [TypeScript]
import type { Player, PlayerCreateOptions } from "echolink.js";

const playerOptions: PlayerCreateOptions = {
  guildId: interaction.guildId,
  voiceChannel: voiceChannel.id,
  textChannel: interaction.channelId,
};

const player: Player = echolink.createPlayer(playerOptions);

await player.connect();
await player.play();
```
:::

---

## 🔴 Bot Joins Voice Channel But No Audio Plays

### Cause
Missing Discord Gateway voice packets. EchoLink requires raw gateway voice updates to establish the WebRTC voice handshake with Discord (if not using an automated connector).

### Solution
Ensure you have hooked `client.on("raw")` to forward packets:

::: code-group
```javascript [JavaScript]
client.on("raw", (data) => {
  echolink.handleVoiceUpdate(data);
});
```
```typescript [TypeScript]
client.on("raw", (data: unknown) => {
  echolink.handleVoiceUpdate(data);
});
```
:::
And verify that **`GatewayIntentBits.GuildVoiceStates`** is enabled in your Discord `Client` intents!
