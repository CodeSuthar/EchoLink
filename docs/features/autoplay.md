---
title: Smart Autoplay Engine
description: Continuous music playback powered by EchoLink's multi-tier recommendation engine.
---

# 🧠 Smart Autoplay Engine

EchoLink's **Smart Autoplay Engine** ([`AutoplayProvider`](/api/AutoplayProvider.md)) ensures music keeps flowing seamlessly when the queue runs out of songs. When `player.autoPlay` is enabled, EchoLink builds source-aware recommendation queries, filters out queued and recently played tracks, preserves requester metadata, and starts the next track automatically.

### 1. Tier 1: Source-Native Recommendations (`ytrec:`, `sprec:`, `dzrec:`, `amrec:`)
When connected to a NodeLink server, `AutoplayProvider` first tries source-specific recommendation prefixes (`ytrec:<id>` for YouTube/YouTube Music, `sprec:seed_tracks=<id>` / `sprec:<id>` for Spotify, `dzrec:<id>` for Deezer, and `amrec:<id>` for Apple Music).

### 2. Tier 2: YouTube Radio (`RD`) Mixes
For YouTube tracks, if `ytrec:` is unavailable (such as on vanilla Lavalink) or yields no unblocked candidates, `AutoplayProvider` falls back to YouTube Radio Mixes (`https://www.youtube.com/watch?v=<id>&list=RD<id>`).

### 3. Tier 3: Cleaned Title & Artist Search Fallbacks + History Deduplication
If recommendation endpoints fail or return only blocked tracks, `AutoplayProvider` strips suffixes like `(Official Video)` or `[MV]` and searches using `options.defaultSearchPlatform` (`cleanTitle + author`, `rawTitle + author`, `author`, or `scsearch:<author>` on SoundCloud), filtering out the previous track, active queue tracks, and the last 25 history tracks, then picks randomly from the top 5 candidates. See **[AutoplayProvider API Reference](/api/AutoplayProvider.md)** for full details.

---

## 💻 Enabling Autoplay

You can toggle autoplay on any active player:

::: code-group

```javascript [JavaScript]
const { echolink } = require("./manager");
const { usePlayer, useEchoLink } = require("echolink.js");

// Approach 1 (Recommended): Via exported EchoLink instance
const player = echolink.players.get(interaction.guildId);
const autoplay = echolink.autoplay;

// Approach 2 (Convenience): Direct Player hook / via useEchoLink()
const hookPlayer = usePlayer(interaction.guildId);
const samePlayer = useEchoLink().players.get(interaction.guildId);
const sameAutoplay = useEchoLink().autoplay;

// Enable / Disable Autoplay
(player ?? hookPlayer ?? samePlayer)?.setAutoPlay(true);
console.log(player?.autoPlay, autoplay === sameAutoplay);
```

```typescript [TypeScript]
import { echolink } from "./manager.js";
import { usePlayer, useEchoLink, type Player } from "echolink.js";

// Approach 1 (Recommended)
const player: Player | undefined = echolink.players.get(interaction.guildId!);
// Approach 2 (Direct Player hook / via useEchoLink())
const hookPlayer: Player | undefined = usePlayer(interaction.guildId!);
const samePlayer: Player | undefined = useEchoLink().players.get(interaction.guildId!);

const target = player ?? hookPlayer ?? samePlayer;
if (target) {
  target.setAutoPlay(true);
  console.log(target.autoPlay, echolink.autoplay === useEchoLink().autoplay);
}
```

:::

---

## 📡 Autoplay Lifecycle Event

When the autoplay engine queues a new track, EchoLink emits the `autoPlayed` event:

::: code-group

```javascript [JavaScript]
echolink.on("autoPlayed", (player, track, previousTrack) => {
  const channel = client.channels.cache.get(player.textChannelId);
  if (channel) {
    channel.send(`📻 Autoplay queued: **${track.title}** by **${track.author}**`);
  }
});
```

```typescript [TypeScript]
import type { Player, Track } from "echolink.js";

echolink.on("autoPlayed", (player: Player, track: Track, previousTrack: Track | null) => {
  const channel = client.channels.cache.get(player.textChannelId);
  if (channel && "send" in channel) {
    channel.send(`📻 Autoplay queued: **${track.title}** by **${track.author}**`);
  }
});
```

:::
