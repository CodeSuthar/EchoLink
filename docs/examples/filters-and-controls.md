---
title: Advanced Filter Controls Example
description: Building interactive Discord buttons and select menus to control real-time DSP audio filters in EchoLink.
---

# 🎛️ Advanced Filter Controls Example

This recipe demonstrates building an interactive Discord select menu that allows voice channel listeners to toggle DSP audio filters in real-time using either an explicit `player` reference or EchoLink's built-in `usePlayer()` / `useFilters()` hooks.

---

## 🎨 Interactive Filter Menu Implementation

::: code-group

```javascript [JavaScript]
const {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require("discord.js");

/**
 * Send an interactive audio filter selection menu
 * @param {import("discord.js").ChatInputCommandInteraction} interaction
 * @param {import("echolink.js").Player} player
 */
async function sendFilterMenu(interaction, player) {
  const select = new StringSelectMenuBuilder()
    .setCustomId("filter_select")
    .setPlaceholder("⚡ Select an audio filter preset...")
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel("Bassboost High")
        .setDescription("Maximum low-end sub-bass boost")
        .setValue("bassboost_high")
        .setEmoji("🔊"),
      new StringSelectMenuOptionBuilder()
        .setLabel("8D Surround Sound")
        .setDescription("Spherical rotating audio")
        .setValue("8d")
        .setEmoji("🎧"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Nightcore")
        .setDescription("Speed and pitch acceleration")
        .setValue("nightcore")
        .setEmoji("✨"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Vaporwave")
        .setDescription("Pitched-down, slowed aesthetic")
        .setValue("vaporwave")
        .setEmoji("🌊"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Reset / Clear Filters")
        .setDescription("Restores original studio balance")
        .setValue("clear")
        .setEmoji("🧹")
    );

  const row = new ActionRowBuilder().addComponents(select);

  await interaction.reply({
    content: "🎛️ **Audio DSP Filter Station**\nSelect a preset below to transform playback in real-time:",
    components: [row],
  });
}

/**
 * Handle filter selection events
 * @param {import("discord.js").StringSelectMenuInteraction} interaction
 * @param {import("echolink.js").Player} player
 */
async function handleFilterSelection(interaction, player) {
  const selection = interaction.values[0];
  await interaction.deferUpdate();

  switch (selection) {
    case "bassboost_high":
      player.filters.setBassBoost("high");
      await player.setFilters();
      await interaction.editReply({
        content: "🔊 **Bassboost (High)** active! Sub-bass amplified.",
      });
      break;

    case "8d":
      player.filters.set8D(true);
      await player.setFilters();
      await interaction.editReply({
        content: "🎧 **8D Audio** active! Use headphones for spatial panning.",
      });
      break;

    case "nightcore":
      player.filters.setNightcore(true);
      await player.setFilters();
      await interaction.editReply({
        content: "✨ **Nightcore** active! Tempo and pitch boosted.",
      });
      break;

    case "vaporwave":
      player.filters.setVaporwave(true);
      await player.setFilters();
      await interaction.editReply({
        content: "🌊 **Vaporwave** active! Tempo and pitch slowed down.",
      });
      break;

    case "clear":
      player.filters.clear();
      await player.setFilters();
      await interaction.editReply({
        content: "🧹 All filters cleared. Flat studio balance restored.",
      });
      break;
  }
}

module.exports = { sendFilterMenu, handleFilterSelection };
```

```typescript [TypeScript]
import {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  type ChatInputCommandInteraction,
  type StringSelectMenuInteraction,
} from "discord.js";
import type { Player } from "echolink.js";

export async function sendFilterMenu(
  interaction: ChatInputCommandInteraction,
  player: Player
): Promise<void> {
  const select = new StringSelectMenuBuilder()
    .setCustomId("filter_select")
    .setPlaceholder("⚡ Select an audio filter preset...")
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel("Bassboost High")
        .setDescription("Maximum low-end sub-bass boost")
        .setValue("bassboost_high")
        .setEmoji("🔊"),
      new StringSelectMenuOptionBuilder()
        .setLabel("8D Surround Sound")
        .setDescription("Spherical rotating audio")
        .setValue("8d")
        .setEmoji("🎧"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Nightcore")
        .setDescription("Speed and pitch acceleration")
        .setValue("nightcore")
        .setEmoji("✨"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Vaporwave")
        .setDescription("Pitched-down, slowed aesthetic")
        .setValue("vaporwave")
        .setEmoji("🌊"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Reset / Clear Filters")
        .setDescription("Restores original studio balance")
        .setValue("clear")
        .setEmoji("🧹")
    );

  const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select);

  await interaction.reply({
    content: "🎛️ **Audio DSP Filter Station**\nSelect a preset below to transform playback in real-time:",
    components: [row],
  });
}

export async function handleFilterSelection(
  interaction: StringSelectMenuInteraction,
  player: Player
): Promise<void> {
  const selection = interaction.values[0];
  await interaction.deferUpdate();

  switch (selection) {
    case "bassboost_high":
      player.filters.setBassBoost("high");
      await player.setFilters();
      await interaction.editReply({
        content: "🔊 **Bassboost (High)** active! Sub-bass amplified.",
      });
      break;

    case "8d":
      player.filters.set8D(true);
      await player.setFilters();
      await interaction.editReply({
        content: "🎧 **8D Audio** active! Use headphones for spatial panning.",
      });
      break;

    case "nightcore":
      player.filters.setNightcore(true);
      await player.setFilters();
      await interaction.editReply({
        content: "✨ **Nightcore** active! Tempo and pitch boosted.",
      });
      break;

    case "vaporwave":
      player.filters.setVaporwave(true);
      await player.setFilters();
      await interaction.editReply({
        content: "🌊 **Vaporwave** active! Tempo and pitch slowed down.",
      });
      break;

    case "clear":
      player.filters.clear();
      await player.setFilters();
      await interaction.editReply({
        content: "🧹 All filters cleared. Flat studio balance restored.",
      });
      break;
  }
}
```

:::
