---
title: Quickstart Guide
description: Build a Discord music bot with EchoLink and Discord.js v14 in under 5 minutes.
---

# 🚀 Quickstart Guide

This guide walks you through setting up a complete music bot using **EchoLink** and **Discord.js v14**.

---

## 📋 Prerequisites

Before starting, ensure you have:
1. **Node.js 20.0.0 or higher** installed (`v22+` recommended).
2. A Discord Bot created in the [Discord Developer Portal](https://discord.com/developers/applications) with **Guilds** and **GuildVoiceStates** intents enabled.
3. A running **NodeLink** or **Lavalink v4** audio server (see [Audio Server Guide](./audio-servers.md)).

---

## 📦 Step 1: Install Dependencies

Initialize your project and install `echolink.js` and `discord.js` (`ws` is installed automatically as a dependency of `echolink.js`):

::: code-group
```bash [npm]
npm init -y
npm install echolink.js discord.js
```

```bash [pnpm]
pnpm init
pnpm add echolink.js discord.js
```

```bash [yarn]
yarn init -y
yarn add echolink.js discord.js
```

```bash [bun]
bun init -y
bun add echolink.js discord.js
```
:::

> **Package Name Note:** The project is stylised as **EchoLink**, and published on npm as **`echolink.js`**.

---

## 💻 Step 2: Create the Bot Script

Create an `index.js` file using standard JavaScript:

::: code-group
```javascript [JavaScript]
const { Client, GatewayIntentBits } = require("discord.js");
const { EchoLink } = require("echolink.js");

// 1. Initialize Discord Client with voice intents
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
  ],
});

// 2. Initialize EchoLink Manager
const echolink = new EchoLink(client, {
  nodes: [
    {
      name: "Main-NodeLink",
      host: "localhost",
      port: 2333,
      password: "youshallnotpass",
      secure: false,
    },
  ],
  defaultSearchPlatform: "ytsearch",
  sendToShard: (guildId, payload) => {
    const guild = client.guilds.cache.get(guildId);
    if (guild) guild.shard.send(payload);
  },
});

// 3. Forward Discord voice state packets to EchoLink
client.on("raw", (data) => {
  echolink.handleVoiceUpdate(data);
});

// 4. Attach EchoLink lifecycle events
echolink.on("nodeConnect", (node) => {
  console.log(`[EchoLink] Connected to audio node: ${node.identifier}`);
});

echolink.on("nodeError", (node, error) => {
  console.error(`[EchoLink] Error on node ${node.identifier}:`, error.message);
});

echolink.on("trackStart", (player, track) => {
  const channel = player.textChannel;
  if (channel) {
    channel.send(`🎶 Now playing: **${track.title}** by **${track.author}**`);
  }
});

echolink.on("queueEnd", (player) => {
  const channel = player.textChannel;
  if (channel) {
    channel.send("⏹️ Queue has concluded.");
  }
  player.destroy();
});

// 5. Ready event: Initialize EchoLink
client.once("ready", () => {
  console.log(`✅ Logged in as ${client.user.tag}`);
  echolink.init();
});

// 6. Handle Slash Commands
client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const { commandName, options, guildId, member } = interaction;

  if (commandName === "play") {
    const query = options.getString("query", true);

    const voiceChannel = member.voice?.channel;
    if (!voiceChannel) {
      return interaction.reply({
        content: "❌ You must be in a voice channel to play music!",
        ephemeral: true,
      });
    }

    await interaction.deferReply();

    // Search for track using EchoLink
    const res = await echolink.search(query, member.user);

    if (res.isEmpty) {
      return interaction.editReply("❌ No tracks found for that query!");
    }

    // Create or retrieve existing player
    let player = echolink.getPlayer(guildId);
    if (!player) {
      player = echolink.createPlayer({
        guildId: guildId,
        voiceChannelId: voiceChannel.id,
        textChannelId: interaction.channelId,
        volume: 80,
      });
      await player.connect();
    }

    // Handle playlist vs single track
    if (res.isPlaylist) {
      player.queue.add(res.tracks);
      await interaction.editReply(
        `📜 Added playlist **${res.playlistInfo?.name}** (${res.tracks.length} tracks) to the queue!`,
      );
    } else {
      const track = res.firstTrack;
      player.queue.add(track);
      await interaction.editReply(`🎵 Added **${track.title}** to the queue!`);
    }

    if (!player.playing && !player.paused) {
      await player.play();
    }
  }

  if (commandName === "stop") {
    const player = echolink.getPlayer(guildId);
    if (!player) {
      return interaction.reply({ content: "❌ No active player in this server!", ephemeral: true });
    }

    await player.stop(true); // stops and clears queue
    await interaction.reply("⏹️ Stopped playback and cleared the queue!");
  }

  if (commandName === "filter") {
    const player = echolink.getPlayer(guildId);
    if (!player) {
      return interaction.reply({ content: "❌ No active player in this server!", ephemeral: true });
    }

    const type = options.getString("preset", true);
    if (type === "bassboost") {
      player.filters.setBassBoost("high");
      await player.setFilters();
      await interaction.reply("🔊 Applied **Bassboost (High)** filter!");
    } else if (type === "nightcore") {
      player.filters.setNightcore(true);
      await player.setFilters();
      await interaction.reply("✨ Applied **Nightcore** filter!");
    } else if (type === "8d") {
      player.filters.set8D(true);
      await player.setFilters();
      await interaction.reply("🎧 Applied **8D Audio** filter!");
    } else if (type === "clear") {
      player.filters.clear();
      await player.setFilters();
      await interaction.reply("🧹 Cleared all active filters!");
    }
  }
});

// 7. Login to Discord
client.login(process.env.DISCORD_TOKEN);
```

```typescript [TypeScript]
import { Client, GatewayIntentBits, type ChatInputCommandInteraction } from "discord.js";
import { EchoLink, Connectors, type Track } from "echolink.js";

// 1. Initialize Discord Client
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
  ],
});

// 2. Initialize EchoLink with the DiscordJS connector (auto voice routing & ready handling)
const echolink = new EchoLink(client, {
  nodes: [
    {
      name: "Main-NodeLink",
      host: "localhost",
      port: 2333,
      password: "youshallnotpass",
      secure: false,
    },
  ],
  defaultSearchPlatform: "ytsearch",
  connector: new Connectors.DiscordJS(client),
});

// 3. Attach EchoLink lifecycle events
echolink.on("nodeConnect", (node) => {
  console.log(`[EchoLink] Connected to audio node: ${node.identifier}`);
});

echolink.on("nodeError", (node, error) => {
  console.error(`[EchoLink] Error on node ${node.identifier}:`, error.message);
});

echolink.on("trackStart", (player, track: Track) => {
  const channel = player.textChannel;
  if (channel) {
    channel.send(`🎶 Now playing: **${track.title}** by **${track.author}**`);
  }
});

echolink.on("queueEnd", (player) => {
  const channel = player.textChannel;
  if (channel) {
    channel.send("⏹️ Queue has concluded.");
  }
  player.destroy();
});

client.once("ready", () => {
  console.log(`✅ Logged in as ${client.user?.tag}`);
});

// 4. Handle Slash Commands
client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const { commandName, options, guildId, member } = interaction;

  if (commandName === "play") {
    const query = options.getString("query", true);
    const voiceChannel = (member as any)?.voice?.channel;
    if (!voiceChannel) {
      return interaction.reply({
        content: "❌ You must be in a voice channel to play music!",
        ephemeral: true,
      });
    }

    await interaction.deferReply();
    const res = await echolink.search(query, member?.user);

    if (res.isEmpty) {
      return interaction.editReply("❌ No tracks found for that query!");
    }

    let player = echolink.getPlayer(guildId!);
    if (!player) {
      player = echolink.createPlayer({
        guildId: guildId!,
        voiceChannelId: voiceChannel.id,
        textChannelId: interaction.channelId,
        volume: 80,
      });
      await player.connect();
    }

    if (res.isPlaylist) {
      player.queue.add(res.tracks);
      await interaction.editReply(
        `📜 Added playlist **${res.playlistInfo?.name}** (${res.tracks.length} tracks) to queue!`,
      );
    } else {
      const track = res.firstTrack!;
      player.queue.add(track);
      await interaction.editReply(`🎵 Added **${track.title}** to the queue!`);
    }

    if (!player.playing && !player.paused) {
      await player.play();
    }
  }
});

client.login(process.env.DISCORD_TOKEN);
```
:::

::: info Using EchoLink Across Separate Command Files
When splitting commands into separate files, export your initialized `EchoLink` instance from a dedicated module and import it wherever needed (primary recommended approach), or use EchoLink's built-in [Access & Action Hooks](/api/hooks.md) (`useEchoLink()`, `usePlayer()`, `createPlayer()`, `destroyPlayer()`, `search()`, `useQueue()`, `useTrack()`, `useFilters()`) as a convenience layer.

Attaching the Manager directly onto your Discord client (such as `client.manager = manager`) is **not recommended**, because it may introduce circular object references and issues during `JSON.stringify()`, logging, debugging, object inspection, or persistence.

::: code-group
```javascript [JavaScript (1 — Export / Import)]
const { manager } = require("../manager");

// Inside an external slash-command file:
async function pauseCommand(interaction) {
  const player = manager.players.get(interaction.guildId);
  if (!player) return interaction.reply("Nothing is playing right now.");

  await player.pause(true);
  return interaction.reply("⏸️ Paused playback.");
}
```
```typescript [TypeScript (1 — Export / Import)]
import { manager } from "../manager.js";
import type { ChatInputCommandInteraction } from "discord.js";
import type { Player } from "echolink.js";

// Inside an external slash-command file:
export async function pauseCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  const player: Player | undefined = manager.players.get(interaction.guildId!);

  if (!player) {
    await interaction.reply({ content: "Nothing is playing right now.", ephemeral: true });
    return;
  }

  await player.pause(true);
  await interaction.reply("⏸️ Paused playback.");
}
```
```javascript [JavaScript (2 — Direct Hook)]
const { usePlayer } = require("echolink.js");

async function pauseCommand(interaction) {
  const player = usePlayer(interaction.guild);
  if (!player) return interaction.reply("Nothing is playing right now.");

  await player.pause(true);
  return interaction.reply("⏸️ Paused playback.");
}
```
```typescript [TypeScript (2 — Direct Hook)]
import { usePlayer, type Player } from "echolink.js";
import type { ChatInputCommandInteraction } from "discord.js";

export async function pauseCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  const player: Player | undefined = interaction.guild
    ? usePlayer(interaction.guild)
    : undefined;

  if (!player) {
    await interaction.reply({ content: "Nothing is playing right now.", ephemeral: true });
    return;
  }

  await player.pause(true);
  await interaction.reply("⏸️ Paused playback.");
}
```
```javascript [JavaScript (3 — Via useEchoLink())]
const { useEchoLink } = require("echolink.js");

async function pauseCommand(interaction) {
  const player = useEchoLink().players.get(interaction.guildId);
  if (!player) return interaction.reply("Nothing is playing right now.");

  await player.pause(true);
  return interaction.reply("⏸️ Paused playback.");
}
```
```typescript [TypeScript (3 — Via useEchoLink())]
import { useEchoLink, type Player } from "echolink.js";
import type { ChatInputCommandInteraction } from "discord.js";

export async function pauseCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  const player: Player | undefined = useEchoLink().players.get(interaction.guildId!);

  if (!player) {
    await interaction.reply({ content: "Nothing is playing right now.", ephemeral: true });
    return;
  }

  await player.pause(true);
  await interaction.reply("⏸️ Paused playback.");
}
```
:::
:::

---

## ⚡ Step 3: Register Slash Commands

::: code-group
```javascript [JavaScript]
client.once("ready", async () => {
  await client.application.commands.set([
    {
      name: "play",
      description: "Play music from YouTube, Spotify, SoundCloud, etc.",
      options: [
        {
          name: "query",
          description: "Song title, YouTube URL, or Spotify link",
          type: 3, // STRING
          required: true,
        },
      ],
    },
    {
      name: "stop",
      description: "Stop music and clear the queue",
    },
    {
      name: "filter",
      description: "Apply real-time audio filters",
      options: [
        {
          name: "preset",
          description: "Filter preset to toggle",
          type: 3,
          required: true,
          choices: [
            { name: "Bassboost High", value: "bassboost" },
            { name: "Nightcore", value: "nightcore" },
            { name: "8D Surround", value: "8d" },
            { name: "Clear Filters", value: "clear" },
          ],
        },
      ],
    },
  ]);
  console.log("Slash commands registered!");
});
```
```typescript [TypeScript]
import { ApplicationCommandOptionType } from "discord.js";

client.once("ready", async () => {
  if (!client.application) return;

  await client.application.commands.set([
    {
      name: "play",
      description: "Play music from YouTube, Spotify, SoundCloud, etc.",
      options: [
        {
          name: "query",
          description: "Song title, YouTube URL, or Spotify link",
          type: ApplicationCommandOptionType.String,
          required: true,
        },
      ],
    },
    {
      name: "stop",
      description: "Stop music and clear the queue",
    },
    {
      name: "filter",
      description: "Apply real-time audio filters",
      options: [
        {
          name: "preset",
          description: "Filter preset to toggle",
          type: ApplicationCommandOptionType.String,
          required: true,
          choices: [
            { name: "Bassboost High", value: "bassboost" },
            { name: "Nightcore", value: "nightcore" },
            { name: "8D Surround", value: "8d" },
            { name: "Clear Filters", value: "clear" },
          ],
        },
      ],
    },
  ]);
  console.log("Slash commands registered!");
});
```
:::

---

## 🏃 Step 4: Run Your Bot

```bash
node index.js
```

---

## ⏭️ Next Step

Read the **[Audio Server Setup Guide](./audio-servers.md)** to configure NodeLink or Lavalink v4.
