---
title: Class Extension & Structure Customization
description: How to directly access, subclass, and extend EchoLink's core classes using standard JavaScript and TypeScript inheritance.
---

# 🧬 Class Extension & Structure Customization

EchoLink publicly exports all core classes directly from the package root:
- **`EchoLink`**
- **`PlayerManager`**
- **`NodeManager`**
- **`Player`**
- **`Queue`**
- **`Filters`**
- **`Node`**
- **`Track`**
- **`SearchResult`**

You can directly import or require any class, assign it to a variable, instantiate it, or extend it using standard JavaScript and TypeScript class syntax, and register your custom subclasses via `ManagerOptions.structures`.

---

## 🏗️ Direct Class Imports & Extension

To create custom functionality, custom tracking, or database persistence, simply subclass the exported classes:

::: code-group

```javascript [JavaScript]
const { EchoLink, Player, Queue } = require("echolink.js");

// 1. Extend the Player class
class CustomPlayer extends Player {
  constructor(manager, options) {
    super(manager, options);
    this.totalPlays = 0;
  }

  async play(trackOrOptions, maybeOptions) {
    this.totalPlays++;
    console.log(`[Playback] Guild ${this.guildId} started track #${this.totalPlays}`);
    return super.play(trackOrOptions, maybeOptions);
  }

  getCustomInfo() {
    return {
      guildId: this.guildId,
      totalPlays: this.totalPlays,
      volume: this.volume,
    };
  }
}

// 2. Extend the EchoLink class
class CustomEchoLink extends EchoLink {
  constructor(client, options) {
    super(client, options);
    console.log("[CustomEchoLink] Initialized with custom routing");
  }

  getPlayingGuildCount() {
    return this.players.playingPlayers.length;
  }
}

module.exports = { CustomPlayer, CustomEchoLink };
```

```typescript [TypeScript]
import { EchoLink, Player, Queue, type PlayOptions, type ManagerOptions } from "echolink.js";

// 1. Extend the Player class
export class CustomPlayer extends Player {
  public totalPlays: number = 0;

  public override async play(trackOrOptions?: any, maybeOptions?: PlayOptions): Promise<this> {
    this.totalPlays++;
    console.log(`[Playback] Guild ${this.guildId} started track #${this.totalPlays}`);
    return super.play(trackOrOptions, maybeOptions);
  }

  public getCustomInfo() {
    return {
      guildId: this.guildId,
      totalPlays: this.totalPlays,
      volume: this.volume,
    };
  }
}

// 2. Extend the EchoLink class
export class CustomEchoLink extends EchoLink<{ Player: typeof CustomPlayer }> {
  constructor(client: any, options: ManagerOptions<{ Player: typeof CustomPlayer }>) {
    super(client, options);
    console.log("[CustomEchoLink] Initialized with custom routing");
  }

  public getPlayingGuildCount(): number {
    return this.players.playingPlayers.length;
  }
}
```

:::

---

## ⚙️ Registering Custom Classes via `structures`

When instantiating `EchoLink`, pass your custom class into the `structures` configuration option. EchoLink will then automatically instantiate your custom subclass whenever a player or queue is created:

::: code-group

```javascript [JavaScript]
const { EchoLink, Connectors } = require("echolink.js");
const { CustomPlayer } = require("./CustomPlayer.js");

const manager = new EchoLink(client, {
  nodes: [
    {
      host: "localhost",
      port: 2333,
      password: "youshallnotpass",
    },
  ],
  connector: new Connectors.DiscordJS(client),
  structures: {
    Player: CustomPlayer,
  },
});

// manager.getPlayer() returns your CustomPlayer instance
const player = manager.getPlayer("guild_id");
if (player) {
  console.log(player.getCustomInfo());
}
```

```typescript [TypeScript]
import { EchoLink, Connectors } from "echolink.js";
import { CustomPlayer } from "./CustomPlayer.js";

// Generics propagate CustomPlayer types to manager.getPlayer() and player events
const manager = new EchoLink<{ Player: typeof CustomPlayer }>(client, {
  nodes: [
    {
      host: "localhost",
      port: 2333,
      password: "youshallnotpass",
    },
  ],
  connector: new Connectors.DiscordJS(client),
  structures: {
    Player: CustomPlayer,
  },
});

// player is automatically typed as CustomPlayer with autocomplete
const player = manager.getPlayer("guild_id");
if (player) {
  console.log(player.getCustomInfo());
}
```

:::

### Accessing Extended Classes (All 3 Ways)

Whether you import your exported `EchoLink` instance or use [Access Hooks](/api/hooks.md), your extended subclasses preserve their types cleanly:

::: code-group
```javascript [JavaScript]
const { manager } = require("./manager");
const { useEchoLink, usePlayer, usePlayerManager } = require("echolink.js");

// Approach 1 (Recommended): Exported EchoLink instance
const player = manager.players.get("guild_id");

// Approach 2 (Convenience): Direct hooks
const hookPlayer = usePlayer("guild_id");
const hookPlayers = usePlayerManager();

// Approach 3 (Convenience): Through useEchoLink()
const samePlayer = useEchoLink().players.get("guild_id");
console.log(player?.getCustomInfo(), hookPlayer === samePlayer, hookPlayers === manager.players);
```
```typescript [TypeScript]
import { manager } from "./manager.js";
import { useEchoLink, usePlayer, usePlayerManager, type PlayerManager } from "echolink.js";
import type { CustomEchoLink, CustomPlayer } from "./CustomPlayer.js";

// Approach 1 (Recommended): Exported EchoLink instance
const player: CustomPlayer | undefined = manager.players.get("guild_id");

// Approach 2 (Convenience): Direct hooks with generics (or EchoLinkCustomTypes augmentation)
const hookPlayer = usePlayer<CustomPlayer>("guild_id");
const hookPlayers = usePlayerManager<PlayerManager<CustomPlayer>>();

// Approach 3 (Convenience): Through useEchoLink()
const samePlayer = useEchoLink<CustomEchoLink>().players.get("guild_id");
```
:::

### Supported Structure Keys
- `Player`: Custom subclass for per-guild audio players.
- `Queue`: Custom subclass for track queues.
- `Filters`: Custom subclass for DSP filter engines.
- `Node`: Custom subclass for audio streaming nodes.

