---
title: Synchronized Lyrics
description: How to retrieve time-stamped and synchronized lyrics via LRCLIB and NodeLink in EchoLink.
---

# 📝 Synchronized Lyrics

EchoLink includes a built-in lyrics engine supporting **NodeLink's native `/loadlyrics`** endpoint with automated fallback to the **LRCLIB API** on vanilla Lavalink nodes.

---

## ⚡ Fetching Lyrics

You can fetch lyrics directly from an active `Player`:

::: code-group

```javascript [JavaScript]
const { usePlayer } = require("echolink.js");

// Via Access Hook (or echolink.getPlayer(interaction.guildId))
const player = usePlayer(interaction.guildId);
if (!player || !player.current) {
  return interaction.reply("❌ Nothing is currently playing!");
}

await interaction.deferReply();

// Fetch lyrics for currently playing song
const lyrics = await player.getLyrics();

if (!lyrics || !lyrics.syncedLyrics?.length) {
  return interaction.editReply("❌ No synchronized lyrics found for this song.");
}
```

```typescript [TypeScript]
import { usePlayer, type Player, type LyricsResult } from "echolink.js";

// Via Access Hook (or echolink.getPlayer(interaction.guildId!))
const player: Player | undefined = usePlayer(interaction.guildId!);
if (!player || !player.current) {
  return interaction.reply("❌ Nothing is currently playing!");
}

await interaction.deferReply();

// Fetch lyrics for currently playing song
const lyrics: LyricsResult | null = await player.getLyrics();

if (!lyrics || !lyrics.syncedLyrics?.length) {
  return interaction.editReply("❌ No synchronized lyrics found for this song.");
}
```

:::

---

## 📊 Lyrics Data Structure

The returned `lyrics` object follows this structure:

```json
{
  "title": "Song Title",
  "artist": "Artist Name",
  "plainLyrics": "Full text lyrics...",
  "syncedLyrics": [
    { "line": "First line of the song", "timestamp": 12450 },
    { "line": "Second line of the song", "timestamp": 15890 }
  ]
}
```

---

## 🎤 Synchronized Lyrics Viewer Recipe

::: code-group

```javascript [JavaScript]
client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== "lyrics") return;

  const player = echolink.getPlayer(interaction.guildId);
  if (!player?.current) return interaction.reply("Nothing playing!");

  await interaction.deferReply();
  const lyrics = await player.getLyrics();

  if (!lyrics?.syncedLyrics?.length) {
    if (lyrics?.plainLyrics) {
      return interaction.editReply({
        embeds: [
          {
            title: `🎤 ${lyrics.title} — ${lyrics.artist}`,
            description: lyrics.plainLyrics.slice(0, 4000),
            color: 0x00d26a,
          },
        ],
      });
    }
    return interaction.editReply("No lyrics available for this song.");
  }

  // Find the current line matching the player's playback position
  const currentLineIndex = lyrics.syncedLyrics.findIndex(
    (line, i) =>
      player.position >= line.timestamp &&
      (i === lyrics.syncedLyrics.length - 1 || player.position < lyrics.syncedLyrics[i + 1].timestamp)
  );

  const prev = lyrics.syncedLyrics[currentLineIndex - 1]?.line ?? "";
  const current = lyrics.syncedLyrics[currentLineIndex]?.line ?? "🎶 ...";
  const next = lyrics.syncedLyrics[currentLineIndex + 1]?.line ?? "";

  await interaction.editReply({
    embeds: [
      {
        title: `🎤 ${lyrics.title} — ${lyrics.artist}`,
        description: `*${prev}*\n\n**▶️ ${current}**\n\n*${next}*`,
        color: 0x00d26a,
      },
    ],
  });
});
```

```typescript [TypeScript]
import type { ChatInputCommandInteraction } from "discord.js";
import type { Player, LyricsResult } from "echolink.js";

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== "lyrics") return;

  const player: Player | undefined = echolink.getPlayer(interaction.guildId!);
  if (!player?.current) {
    return interaction.reply({ content: "Nothing playing!", ephemeral: true });
  }

  await interaction.deferReply();
  const lyrics: LyricsResult | null = await player.getLyrics();

  if (!lyrics?.syncedLyrics?.length) {
    if (lyrics?.plainLyrics) {
      return interaction.editReply({
        embeds: [
          {
            title: `🎤 ${lyrics.title} — ${lyrics.artist}`,
            description: lyrics.plainLyrics.slice(0, 4000),
            color: 0x00d26a,
          },
        ],
      });
    }
    return interaction.editReply("No lyrics available for this song.");
  }

  // Find the current line matching the player's playback position
  const currentLineIndex = lyrics.syncedLyrics.findIndex(
    (line, i) =>
      player.position >= line.timestamp &&
      (i === lyrics.syncedLyrics.length - 1 || player.position < lyrics.syncedLyrics[i + 1].timestamp)
  );

  const prev = lyrics.syncedLyrics[currentLineIndex - 1]?.line ?? "";
  const current = lyrics.syncedLyrics[currentLineIndex]?.line ?? "🎶 ...";
  const next = lyrics.syncedLyrics[currentLineIndex + 1]?.line ?? "";

  await interaction.editReply({
    embeds: [
      {
        title: `🎤 ${lyrics.title} — ${lyrics.artist}`,
        description: `*${prev}*\n\n**▶️ ${current}**\n\n*${next}*`,
        color: 0x00d26a,
      },
    ],
  });
});
```

:::
