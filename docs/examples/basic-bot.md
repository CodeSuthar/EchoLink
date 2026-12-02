---
title: Complete Music Bot Example
description: A complete, production-ready Discord music bot built with JavaScript, Discord.js v14, and EchoLink.
---

# 🤖 Complete Music Bot Example

Here is a complete, production-ready JavaScript implementation of a Discord music bot featuring slash commands, audio searching, voice error recovery, and interactive embeds.

> **Package Name Note:** The library is stylised as **EchoLink**, and installed from npm as **`echolink.js`**.

---

## 📁 Complete Bot Script

::: code-group
```javascript [JavaScript]
const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require("discord.js");
const { EchoLink, Connectors } = require("echolink.js");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
  ],
});

// Initialize EchoLink
const echolink = new EchoLink(client, {
  nodes: [
    {
      name: "NodeLink-Primary",
      host: process.env.NODELINK_HOST || "localhost",
      port: Number(process.env.NODELINK_PORT) || 2333,
      password: process.env.NODELINK_PASSWORD || "youshallnotpass",
      secure: false,
    },
  ],
  defaultSearchPlatform: "ytsearch",
  sendToShard: (guildId, payload) => {
    const guild = client.guilds.cache.get(guildId);
    if (guild) guild.shard.send(payload);
  },
});

// Pass raw Discord gateway events to EchoLink
client.on("raw", (data) => {
  echolink.handleVoiceUpdate(data);
});

// Audio lifecycle events
echolink.on("nodeConnect", (node) => {
  console.log(`[EchoLink] Connected to node: ${node.identifier}`);
});

echolink.on("trackStart", (player, track) => {
  const channel = player.textChannel;
  if (!channel) return;

  const embed = new EmbedBuilder()
    .setTitle("🎶 Now Playing")
    .setDescription(`[${track.title}](${track.uri})\nBy: **${track.author}**`)
    .setThumbnail(track.artworkUrl || null)
    .setColor(0x00d26a)
    .setFooter({
      text: `Duration: ${formatTime(track.duration)}`,
    });

  channel.send({ embeds: [embed] });
});

echolink.on("queueEnd", (player) => {
  const channel = player.textChannel;
  if (channel) {
    channel.send("⏹️ The queue has concluded.");
  }
});

// Bot ready: Register Slash Commands and Initialize EchoLink
client.once("ready", async () => {
  console.log(`✅ Logged in as ${client.user.tag}`);
  await echolink.init();

  // Register commands
  await client.application.commands.set([
    {
      name: "play",
      description: "Play music from YouTube, Spotify, etc.",
      options: [
        {
          name: "query",
          description: "Song title or URL",
          type: 3, // STRING
          required: true,
        },
      ],
    },
    { name: "pause", description: "Pause playback" },
    { name: "resume", description: "Resume playback" },
    { name: "skip", description: "Skip current song" },
    { name: "stop", description: "Stop music and clear queue" },
    { name: "queue", description: "View the song queue" },
  ]);
  console.log("Slash commands registered!");
});

// Interaction handler
client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const { commandName, guildId, member } = interaction;
  const voiceChannel = member.voice?.channel;

  if (commandName === "play") {
    if (!voiceChannel) {
      return interaction.reply({
        content: "❌ You must be in a voice channel!",
        ephemeral: true,
      });
    }

    await interaction.deferReply();
    const query = interaction.options.getString("query", true);
    const res = await echolink.search(query, interaction.user);

    if (!res || !res.tracks.length) {
      return interaction.editReply("❌ No tracks found for that query!");
    }

    let player = echolink.getPlayer(guildId);
    if (!player) {
      player = echolink.createPlayer({
        guildId: guildId,
        voiceChannelId: voiceChannel.id,
        textChannelId: interaction.channelId,
        volume: 100,
      });
      await player.connect();
    }

    if (res.isPlaylist) {
      player.queue.add(res.tracks);
      await interaction.editReply(
        `📜 Added playlist **${res.playlistInfo?.name}** (${res.tracks.length} tracks) to queue!`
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

  if (commandName === "skip") {
    // Primary approach: use your exported/scoped Manager instance directly
    const player = echolink.players.get(guildId);
    if (!player) return interaction.reply("❌ No active player!");

    await player.skip();
    await interaction.reply("⏭️ Skipped current track!");
  }

  if (commandName === "pause") {
    // Optional convenience hook (returns the exact same Player instance)
    const { usePlayer } = require("echolink.js");
    const player = usePlayer(guildId);
    if (!player) return interaction.reply("❌ No active player!");

    await player.pause(true);
    await interaction.reply("⏸️ Paused playback.");
  }

  if (commandName === "resume") {
    const player = echolink.players.get(guildId);
    if (!player) return interaction.reply("❌ No active player!");

    await player.resume();
    await interaction.reply("▶️ Resumed playback.");
  }

  if (commandName === "stop") {
    const player = echolink.players.get(guildId);
    if (!player) return interaction.reply("❌ No active player!");

    await player.stop(true);
    await interaction.reply("⏹️ Stopped playback and cleared queue.");
  }

  if (commandName === "queue") {
    const player = echolink.players.get(guildId);
    const queue = player?.queue;
    if (!player || !queue || (!player.current && queue.isEmpty)) {
      return interaction.reply("Queue is currently empty!");
    }

    const current = player.current ? `**Now Playing:** ${player.current.title}\n\n` : "";
    const upcoming = queue.all
      .slice(0, 10)
      .map((t, i) => `\`${i + 1}.\` ${t.title} - \`${formatTime(t.duration)}\``)
      .join("\n");

    const embed = new EmbedBuilder()
      .setTitle(`📜 Queue for ${interaction.guild?.name}`)
      .setDescription(`${current}**Upcoming Tracks (${queue.size}):**\n${upcoming || "No more tracks in queue."}`)
      .setColor(0x00d26a);

    await interaction.reply({ embeds: [embed] });
  }
});

function formatTime(ms) {
  if (!ms) return "00:00";
  const s = Math.floor((ms / 1000) % 60);
  const m = Math.floor((ms / (1000 * 60)) % 60);
  const h = Math.floor(ms / (1000 * 60 * 60));
  return h > 0
    ? `${h}:${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`
    : `${m}:${s < 10 ? "0" : ""}${s}`;
}

client.login(process.env.DISCORD_TOKEN);
```

```typescript [TypeScript]
import {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type ChatInputCommandInteraction,
  type ButtonInteraction,
} from "discord.js";
import { EchoLink, Connectors, type Track, type Player } from "echolink.js";

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
  ],
});

// Initialize EchoLink with Connector
const echolink = new EchoLink(client, {
  nodes: [
    {
      name: "NodeLink-Primary",
      host: process.env.NODELINK_HOST || "localhost",
      port: Number(process.env.NODELINK_PORT) || 2333,
      password: process.env.NODELINK_PASSWORD || "youshallnotpass",
      secure: false,
    },
  ],
  defaultSearchPlatform: "ytsearch",
  connector: new Connectors.DiscordJS(client),
});

// EchoLink Lifecycle Events
echolink.on("nodeConnect", (node) => {
  console.log(`[EchoLink] Connected to audio node: ${node.identifier}`);
});

echolink.on("trackStart", async (player: Player, track: Track) => {
  const channel = player.textChannel;
  if (!channel) return;

  const embed = new EmbedBuilder()
    .setColor(0x00d26a)
    .setTitle("🎶 Now Playing")
    .setDescription(`**[${track.title}](${track.uri})**`)
    .addFields([
      { name: "Artist", value: track.author || "Unknown", inline: true },
      { name: "Duration", value: `${Math.floor(track.duration / 1000)}s`, inline: true },
    ]);

  if (track.artworkUrl) {
    embed.setThumbnail(track.artworkUrl);
  }

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("btn_pause").setLabel("Pause / Resume").setStyle(ButtonStyle.Primary).setEmoji("⏯️"),
    new ButtonBuilder().setCustomId("btn_skip").setLabel("Skip").setStyle(ButtonStyle.Secondary).setEmoji("⏭️"),
    new ButtonBuilder().setCustomId("btn_stop").setLabel("Stop").setStyle(ButtonStyle.Danger).setEmoji("⏹️"),
  );

  await (channel as any).send({ embeds: [embed], components: [row] });
});

client.once("ready", () => {
  console.log(`✅ Logged in as ${client.user?.tag}`);
});

client.login(process.env.DISCORD_TOKEN);
```
:::

> **Note:** When splitting commands into separate files, export and import your initialized `EchoLink` Manager instance (recommended) or use EchoLink's built-in [Access & Action Hooks](/api/hooks.md) (`useEchoLink()`, `usePlayer()`, `createPlayer()`, `destroyPlayer()`, `search()`, `useQueue()`, `useTrack()`, `useFilters()`). Attaching the Manager directly onto your Discord client (for example `client.manager = echolink`) is not recommended because it may introduce circular object references (`TypeError: Converting circular structure to JSON`).
