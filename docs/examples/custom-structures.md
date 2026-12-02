---
title: Custom Class Extension Example
description: How to subclass Player and Queue to add custom analytics and database logging in EchoLink with JavaScript and TypeScript.
---

# 🧬 Custom Class Extension Example

This recipe demonstrates directly extending EchoLink's core `Player` and `Queue` classes using standard JavaScript and TypeScript inheritance, and registering them with the manager.

> **Package Name Note:** The project is stylised as **EchoLink**, and installed from npm as **`echolink.js`**.

---

## 🛠️ Step 1: Subclass `Player` Directly

Create your extended player class by directly subclassing `Player`:

::: code-group

```javascript [JavaScript]
const { Player } = require("echolink.js");

class ExtendedPlayer extends Player {
  constructor(manager, options) {
    super(manager, options);
    this.totalTracksPlayed = 0;
  }

  async play(trackOrOptions, maybeOptions) {
    this.totalTracksPlayed++;
    console.log(
      `[Analytics] Guild ${this.guildId} started track #${this.totalTracksPlayed}`
    );
    return super.play(trackOrOptions, maybeOptions);
  }

  getAnalyticsSummary() {
    return {
      guildId: this.guildId,
      tracksPlayed: this.totalTracksPlayed,
      volume: this.volume,
      filtersActive: this.filters.activeFilters.size > 0,
    };
  }
}

module.exports = { ExtendedPlayer };
```

```typescript [TypeScript]
import { Player, type PlayOptions } from "echolink.js";

export class ExtendedPlayer extends Player {
  public totalTracksPlayed: number = 0;

  public override async play(trackOrOptions?: any, maybeOptions?: PlayOptions): Promise<this> {
    this.totalTracksPlayed++;
    console.log(
      `[Analytics] Guild ${this.guildId} started track #${this.totalTracksPlayed}`
    );
    return super.play(trackOrOptions, maybeOptions);
  }

  public getAnalyticsSummary() {
    return {
      guildId: this.guildId,
      tracksPlayed: this.totalTracksPlayed,
      volume: this.volume,
      filtersActive: this.filters.activeFilters.size > 0,
    };
  }
}
```

:::

---

## 🛠️ Step 2: Register with EchoLink

Pass the subclass directly into the `structures` option of the manager:

::: code-group

```javascript [JavaScript]
const { EchoLink, Connectors } = require("echolink.js");
const { ExtendedPlayer } = require("./ExtendedPlayer.js");

const echolink = new EchoLink(client, {
  nodes: [
    {
      host: "localhost",
      port: 2333,
      password: "youshallnotpass",
    },
  ],
  connector: new Connectors.DiscordJS(client),
  structures: {
    Player: ExtendedPlayer,
  },
});
```

```typescript [TypeScript]
import { EchoLink, Connectors } from "echolink.js";
import { ExtendedPlayer } from "./ExtendedPlayer.js";

// TypeScript generic parameters propagate ExtendedPlayer methods to echolink.getPlayer()
const echolink = new EchoLink<{ Player: typeof ExtendedPlayer }>(client, {
  nodes: [
    {
      host: "localhost",
      port: 2333,
      password: "youshallnotpass",
    },
  ],
  connector: new Connectors.DiscordJS(client),
  structures: {
    Player: ExtendedPlayer,
  },
});
```

:::

---

## 🎯 Step 3: Access Custom Methods

Every player created or retrieved from `echolink.getPlayer()` or `usePlayer()` is an instance of `ExtendedPlayer`:

::: code-group

```javascript [JavaScript]
const { usePlayer } = require("echolink.js");

// Via Access Hook or existing Manager instance
const player = usePlayer(guildId) ?? echolink.getPlayer(guildId);
if (player) {
  const stats = player.getAnalyticsSummary();
  console.log(stats);
}
```

```typescript [TypeScript]
import { usePlayer } from "echolink.js";
import type { ExtendedPlayer } from "./ExtendedPlayer.js";

// Both return ExtendedPlayer | undefined with full autocomplete
const viaManager = echolink.getPlayer(guildId);
const viaHook = usePlayer<ExtendedPlayer>(guildId);

const player = viaHook ?? viaManager;
if (player) {
  const stats = player.getAnalyticsSummary();
  console.log(stats);
}
```

:::

