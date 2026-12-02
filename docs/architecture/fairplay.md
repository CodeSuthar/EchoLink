---
title: FairPlay Architecture
description: The algorithmic foundations and behavior behind EchoLink's FairPlay round-robin queue.
---

# ⚖️ FairPlay Architecture

In community voice channels, when a user adds an entire 50-track playlist or queues many songs in a row, other users must wait until all those songs play.

EchoLink addresses this with **FairPlay**, a round-robin queue ordering mode that dynamically interleaves tracks across different requesters so everyone gets an equal turn to listen to their music.

---

## 🔍 How Round-Robin Interleaving Works

Consider three users in a voice channel: Alice, Bob, and Charlie.
- Alice queues 4 tracks: $A_1, A_2, A_3, A_4$
- Bob queues 2 tracks: $B_1, B_2$
- Charlie queues 1 track: $C_1$

### Standard FIFO Queue:
$$A_1 \to A_2 \to A_3 \to A_4 \to B_1 \to B_2 \to C_1$$
*Result: Bob and Charlie must wait through all of Alice's tracks before their first song plays.*

### FairPlay Queue:
$$A_1 \to B_1 \to C_1 \to A_2 \to B_2 \to A_3 \to A_4$$
*Result: Every user gets their first song played in round 1, then subsequent rounds play remaining tracks in request order. No songs are deleted.*

---

## ⚙️ How the Algorithm Works

When a new track or playlist is added to a FairPlay-enabled queue, EchoLink executes the distribution logic (`distributeFairPlay`):

```mermaid
flowchart TD
    Add[Tracks in Queue with Requester IDs] --> Group[Group Tracks by Requester ID]
    Group --> Slices[Preserve Chronological Order per User]
    Slices --> Interleave[Interleave 1 Track from each Requester in Round-Robin]
    Interleave --> Flat[Flatten Ordered FairPlay Queue]
    Flat --> Emit[Emit fairPlayFairInterleave Event]
```

### Algorithm Details

1. Tracks are grouped by `requesterId` (resolved automatically from `track.userData.requester` or custom resolver).
2. Each requester's songs remain in the exact order they were submitted.
3. The queue cycles through each requester, taking one track from each user per round until all tracks are placed.
4. Active playback transitions rotate the current requester to the end of the next round so fairness persists continuously.

---

## 💻 Enabling FairPlay in Code

### Option 1: Per-Player (Persistent Mode)

::: code-group

```javascript [JavaScript]
const player = echolink.getPlayer(guildId);

// Enable persistent FairPlay mode
player.setFairPlay(true);

// Check if active
console.log(`FairPlay is active: ${player.fairPlay}`);

// Disable FairPlay mode (resumes standard FIFO)
player.setFairPlay(false);
```

```typescript [TypeScript]
import type { Player } from "echolink.js";

const player: Player | undefined = echolink.getPlayer(guildId);

if (player) {
  // Enable persistent FairPlay mode
  player.setFairPlay(true);

  // Check if active
  console.log(`FairPlay is active: ${player.fairPlay}`);

  // Disable FairPlay mode (resumes standard FIFO)
  player.setFairPlay(false);
}
```

:::

### Option 2: Global Default via ManagerOptions

::: code-group

```javascript [JavaScript]
const { EchoLink } = require("echolink.js");

const echolink = new EchoLink(client, {
  nodes: [/* ... */],
  defaultFairPlay: true, // Newly created players start with FairPlay enabled
});
```

```typescript [TypeScript]
import { EchoLink, type ManagerOptions } from "echolink.js";

const options: ManagerOptions = {
  nodes: [/* ... */],
  defaultFairPlay: true, // Newly created players start with FairPlay enabled
};

const echolink = new EchoLink(client, options);
```

:::

### Option 3: One-Time Queue Reorganization

::: code-group

```javascript [JavaScript]
// Reorganizes the current queue once without turning on persistent mode
player.reorganizeFairPlay();
```

```typescript [TypeScript]
// Reorganizes the current queue once without turning on persistent mode
player.reorganizeFairPlay();
```

:::

---

## 📡 Lifecycle Events

When FairPlay interleaves or changes mode, EchoLink emits dedicated events:

::: code-group

```javascript [JavaScript]
echolink.on("fairPlayModeChange", (player, enabled) => {
  console.log(`[FairPlay] Mode changed to ${enabled} in guild ${player.guildId}`);
});

echolink.on("fairPlayFairInterleave", (player, tracks) => {
  console.log(`[FairPlay] Interleaved ${tracks.length} tracks in guild ${player.guildId}`);
});
```

```typescript [TypeScript]
import type { Player, Track } from "echolink.js";

echolink.on("fairPlayModeChange", (player: Player, enabled: boolean) => {
  console.log(`[FairPlay] Mode changed to ${enabled} in guild ${player.guildId}`);
});

echolink.on("fairPlayFairInterleave", (player: Player, tracks: Track[]) => {
  console.log(`[FairPlay] Interleaved ${tracks.length} tracks in guild ${player.guildId}`);
});
```

:::

---

## ⏭️ Next Step

Explore all lifecycle events across nodes, players, and queues in **[Events & Lifecycle](./events.md)**.
