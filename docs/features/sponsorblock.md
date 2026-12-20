---
title: SponsorBlock Integration
description: Automated skipping of non-music segments, sponsorships, intros, and music video dialogues.
---

# 🛡️ SponsorBlock Integration

Many music videos on YouTube contain extended sketches, dialogues, sponsorship segments, and channel intros before or after the actual music.

EchoLink integrates directly with **NodeLink's native SponsorBlock API** (`GET`/`PATCH`/`POST`/`DELETE .../sponsorblock`) and falls back to `sponsor.ajay.app` on non-NodeLink servers, automatically detecting and seeking past non-music segments so your Discord listeners experience continuous, uninterrupted music.

---

## 🚀 Enabling SponsorBlock

You can enable SponsorBlock for an active player by calling `player.setSponsorBlock()` with either an array of category identifiers or a full `SponsorBlockConfig` object (`categories`, `actionTypes`, `skipMarginMs`):

::: code-group

```javascript [JavaScript]
const { usePlayer } = require("echolink.js");

// Via Access Hook (or echolink.getPlayer(interaction.guildId))
const player = usePlayer(interaction.guildId);

// Skip sponsors, non-music video scenes, intros, and outros
await player?.setSponsorBlock({
  enabled: true,
  categories: ["sponsor", "music_offtopic", "intro", "outro", "selfpromo"],
  actionTypes: ["skip", "mute"],
  skipMarginMs: 250,
});
```

```typescript [TypeScript]
import { usePlayer, type Player, type SponsorBlockCategory } from "echolink.js";

// Via Access Hook or echolink.getPlayer(interaction.guildId!)
const player: Player | undefined = usePlayer(interaction.guildId!);

if (player) {
  const categories: SponsorBlockCategory[] = [
    "sponsor",
    "music_offtopic",
    "intro",
    "outro",
    "selfpromo",
  ];
  await player.setSponsorBlock({ enabled: true, categories, actionTypes: ["skip"] });
}
```

:::

---

## 🏷️ Supported Segment Categories

| Category | Description | Recommended for Music |
| :--- | :--- | :---: |
| `music_offtopic` | Non-music sections in music videos (dialogue, acting, skits) | **Yes (Highly)** |
| `sponsor` | Paid sponsorships or affiliate promotions | **Yes** |
| `intro` | Channel animated logo or visual intro sequence | **Yes** |
| `outro` | Subscribe reminders, credits, or end cards | **Yes** |
| `selfpromo` | Unpaid self-promotion of merch, social media, or other projects | **Yes** |
| `interaction` | Reminders to like, comment, or hit notification bell | Optional |
| `preview` | Teaser clips of what is coming up in the video | Optional |
| `filler` | Pure filler audio or dead silence | Optional |

---

## 📡 Live Skip Notification

When a segment is detected and skipped during playback, EchoLink emits the `sponsorBlockSkip` event:

::: code-group

```javascript [JavaScript]
echolink.on("sponsorBlockSkip", (player, segment) => {
  console.log(
    `[SponsorBlock] Skipped ${segment.category} from ${segment.start}s to ${segment.end}s in guild ${player.guildId}`
  );
});
```

```typescript [TypeScript]
import type { Player, SponsorBlockSegment } from "echolink.js";

echolink.on("sponsorBlockSkip", (player: Player, segment: SponsorBlockSegment) => {
  console.log(
    `[SponsorBlock] Skipped ${segment.category} from ${segment.start}s to ${segment.end}s in guild ${player.guildId}`
  );
});
```

:::
