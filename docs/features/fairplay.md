---
title: FairPlay In-Depth
description: Guide to EchoLink's FairPlay round-robin queue distribution mode, configuration, and event handling.
---

# ⚖️ FairPlay In-Depth

When a user queues a 50-track playlist in a voice channel, other listeners must wait until all 50 tracks have finished before their requested song plays.

**FairPlay** is an optional queue ordering mode in EchoLink that interleaves songs across all active requesters in round-robin fashion, ensuring that every user gets an equal turn to hear their songs.

---

## 🔬 How FairPlay Reorders the Queue

### Example Scenario
Three users in a voice channel add songs:
- **Sarah** queues 4 tracks: $S_1, S_2, S_3, S_4$
- **Alex** queues 2 tracks: $A_1, A_2$
- **Liam** queues 1 track: $L_1$

### Standard FIFO Queue
```text
Queue: [S1] -> [S2] -> [S3] -> [S4] -> [A1] -> [A2] -> [L1]
```
- Alex and Liam must wait through all 4 of Sarah's songs.

### FairPlay Interleaved Queue
```text
Queue: [S1] -> [A1] -> [L1] -> [S2] -> [A2] -> [S3] -> [S4]
```
- **Round 1:** Sarah gets $S_1$, Alex gets $A_1$, Liam gets $L_1$.
- **Round 2:** Sarah gets $S_2$, Alex gets $A_2$.
- **Round 3:** Sarah gets $S_3$.
- **Round 4:** Sarah gets $S_4$.

All tracks remain in the queue in chronological order per requester, but playback rotates across requesters.

---

## 🎛️ Configuring FairPlay

### 1. Toggle on Player (Persistent Mode)

You can toggle FairPlay on any player:

::: code-group

```javascript [JavaScript]
const { usePlayer } = require("echolink.js");

// Retrieve the player via Access Hook (or echolink.getPlayer(guildId))
const player = usePlayer(guildId);

// Enable FairPlay persistent mode
player?.setFairPlay(true);

// Disable FairPlay (resumes standard FIFO)
player?.setFairPlay(false);

// Check active status
if (player?.fairPlay) {
  interaction.reply("⚖️ FairPlay is active: tracks will be interleaved across requesters.");
}
```

```typescript [TypeScript]
import { usePlayer, type Player } from "echolink.js";

const player: Player | undefined = usePlayer(guildId);

if (player) {
  // Enable FairPlay persistent mode
  player.setFairPlay(true);

  // Disable FairPlay (resumes standard FIFO)
  player.setFairPlay(false);

  // Check active status
  if (player.fairPlay) {
    await interaction.reply("⚖️ FairPlay is active: tracks will be interleaved across requesters.");
  }
}
```

:::

### 2. Enable Globally via ManagerOptions

To make FairPlay the default for all newly created players:

::: code-group

```javascript [JavaScript]
const { EchoLink } = require("echolink.js");

const echolink = new EchoLink(client, {
  nodes: [/* ... */],
  defaultFairPlay: true,
});
```

```typescript [TypeScript]
import { EchoLink, type ManagerOptions } from "echolink.js";

const options: ManagerOptions = {
  nodes: [/* ... */],
  defaultFairPlay: true,
};

const echolink = new EchoLink(client, options);
```

:::

### 3. One-Time Reorganization

If you only want to reorganize the current queue without keeping persistent mode enabled:

::: code-group

```javascript [JavaScript]
player.reorganizeFairPlay();
```

```typescript [TypeScript]
player.reorganizeFairPlay();
```

:::

---

## 🛡️ Requester Resolution

FairPlay groups tracks based on requester identity. When searching for tracks, pass the Discord `User` or `GuildMember`:

::: code-group

```javascript [JavaScript]
// Pass the user object as the 2nd argument
const res = await echolink.search(query, interaction.user);
```

```typescript [TypeScript]
import type { SearchResult } from "echolink.js";

// Pass the user object as the 2nd argument
const res: SearchResult = await echolink.search(query, interaction.user);
```

:::

You can also customize requester extraction:

::: code-group

```javascript [JavaScript]
player.setFairPlay(true, {
  // Custom resolver returning a string identifier
  getRequesterId: (track) => track.userData?.customRequesterId,
  // Fallback identifier if no requester is found
  fallbackRequesterId: "anonymous",
});
```

```typescript [TypeScript]
import type { Track, FairPlayOptions } from "echolink.js";

const fairPlayOptions: FairPlayOptions = {
  // Custom resolver returning a string identifier
  getRequesterId: (track: Track): string | undefined => {
    return (track.userData as Record<string, string> | undefined)?.customRequesterId;
  },
  // Fallback identifier if no requester is found
  fallbackRequesterId: "anonymous",
};

player.setFairPlay(true, fairPlayOptions);
```

:::

---

## 📡 Events

EchoLink emits dedicated events when FairPlay modifies queue order or changes mode:

::: code-group

```javascript [JavaScript]
echolink.on("fairPlayModeChange", (player, enabled) => {
  console.log(`FairPlay set to ${enabled} in guild ${player.guildId}`);
});

echolink.on("fairPlayFairInterleave", (player, tracks) => {
  console.log(`Queue reordered for guild ${player.guildId} (${tracks.length} tracks).`);
});
```

```typescript [TypeScript]
import type { Player, Track } from "echolink.js";

echolink.on("fairPlayModeChange", (player: Player, enabled: boolean) => {
  console.log(`FairPlay set to ${enabled} in guild ${player.guildId}`);
});

echolink.on("fairPlayFairInterleave", (player: Player, tracks: Track[]) => {
  console.log(`Queue reordered for guild ${player.guildId} (${tracks.length} tracks).`);
});
```

:::
