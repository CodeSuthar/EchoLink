---
title: TypeScript & Type Safety
description: End-to-end type safety, generic parameters, and Intellisense integration in EchoLink.
---

# 💎 TypeScript & Type Safety

EchoLink is written from the ground up in modern **TypeScript (strict mode)**. Every event payload, option dictionary, track data object, and method parameter is strongly typed with deep generic inference.

---

## 🎯 Generics & Structure Inference

When instantiating `EchoLink` with custom structures, the manager type signature automatically propagates your custom subclass typings across the entire application:

::: code-group
```javascript [JavaScript]
const { EchoLink, Player } = require("echolink.js");

// 1. Define custom Player subclass
class MyGuildPlayer extends Player {
  constructor(manager, options) {
    super(manager, options);
    this.djRoleId = null;
    this.totalPlayCount = 0;
  }

  setDjRole(roleId) {
    this.djRoleId = roleId;
  }
}

// 2. Instantiate EchoLink with custom structure configuration
const echolink = new EchoLink(client, {
  nodes: [/* ... */],
  sendToShard: (guildId, payload) => { /* ... */ },
  structures: {
    Player: MyGuildPlayer,
  },
});

// 3. getPlayer() returns the active instance
const player = echolink.getPlayer("123456789");
if (player) {
  player.setDjRole("987654321");
  console.log(player.totalPlayCount);
}
```
```typescript [TypeScript]
import { EchoLink, Player, type PlayerCreateOptions } from "echolink.js";

// 1. Define custom Player subclass
class MyGuildPlayer extends Player {
  public djRoleId: string | null = null;
  public totalPlayCount = 0;

  public setDjRole(roleId: string): void {
    this.djRoleId = roleId;
  }
}

// 2. Instantiate EchoLink with custom structure configuration
const echolink = new EchoLink<{ Player: typeof MyGuildPlayer }>(client, {
  nodes: [/* ... */],
  sendToShard: (guildId: string, payload: unknown) => { /* ... */ },
  structures: {
    Player: MyGuildPlayer,
  },
});

// 3. getPlayer() is automatically typed as MyGuildPlayer!
const player: MyGuildPlayer | undefined = echolink.getPlayer("123456789");
if (player) {
  player.setDjRole("987654321"); // Fully typed with autocomplete!
  console.log(player.totalPlayCount);
}
```
:::

---

## 🏷️ Custom Requester & UserData Typing

Tracks can carry strongly typed `requester` and `userData` payloads:

::: code-group
```javascript [JavaScript]
const { Track } = require("echolink.js");

const track = res.tracks[0];

track.userData = {
  requestedInVoiceName: "Lounge 1",
  isPriorityVip: true,
};

console.log(track.requester?.username);
console.log(track.userData.isPriorityVip);
```
```typescript [TypeScript]
import type { Track } from "echolink.js";
import type { User } from "discord.js";

interface CustomTrackMetadata {
  requestedInVoiceName: string;
  isPriorityVip: boolean;
}

// Strongly typed track with generic requester and metadata types
const track: Track<User, CustomTrackMetadata> = res.tracks[0] as Track<User, CustomTrackMetadata>;

track.userData = {
  requestedInVoiceName: "Lounge 1",
  isPriorityVip: true,
};

console.log(track.requester?.username);
console.log(track.userData.isPriorityVip);
```
:::

---

## 🛡️ Event Typings

EchoLink extends `TypedEmitter`, ensuring that event listener parameters are strictly checked at compile time:

::: code-group
```javascript [JavaScript]
echolink.on("trackStart", (player, track) => {
  console.log(`Now playing: ${track.title}`);
});

echolink.on("nodeConnect", (node) => {
  console.log(`Connected to: ${node.identifier}`);
});
```
```typescript [TypeScript]
import type { Player, Track, Node } from "echolink.js";

echolink.on("trackStart", (player: Player, track: Track) => {
  console.log(`Now playing: ${track.title}`); // Autocomplete works!
});

echolink.on("nodeConnect", (node: Node) => {
  console.log(`Connected to: ${node.identifier}`); // Autocomplete works!
});
```
:::

---

## 🪝 Typed Access Hooks & Module Augmentation

All EchoLink hooks (`useEchoLink()`, `usePlayerManager()`, `usePlayer()`, `useQueue()`, `useFilters()`, `useNodeManager()`, `useNode()`) return EchoLink's concrete default classes automatically, and match your exported `EchoLink` instance across all three access ways (`manager.<prop>`, direct hooks, and `useEchoLink().<prop>`):

::: code-group
```javascript [JavaScript]
const { manager } = require("./manager");
const {
  useEchoLink,
  usePlayerManager,
  usePlayer,
  useQueue,
  useFilters,
  useNodeManager,
} = require("echolink.js");

// Approach 1 (Recommended): Exported EchoLink instance
const playerManager = manager.players;
const player = playerManager.get(interaction.guildId);

// Approach 2 (Convenience): Direct hooks
const hookPm = usePlayerManager();
const hookPlayer = usePlayer(interaction.guildId);
const queue = useQueue(interaction.guildId);
const filters = useFilters(interaction.guildId);
const nodes = useNodeManager();

// Approach 3 (Convenience): Through useEchoLink()
const samePm = useEchoLink().players;
const samePlayer = samePm.get(interaction.guildId);
```
```typescript [TypeScript]
import { manager } from "./manager.js";
import {
  useEchoLink,
  usePlayerManager,
  usePlayer,
  useQueue,
  useFilters,
  useNodeManager,
  type EchoLink,
  type PlayerManager,
  type Player,
} from "echolink.js";

// 1. Default types inferred automatically across all 3 access patterns
const exportedPm: PlayerManager<Player> = manager.players;
const directHookPm: PlayerManager<Player> = usePlayerManager();
const echoLinkMgr: EchoLink = useEchoLink();
const defaultPlayer: Player | undefined = usePlayer(interaction.guildId!);

// 2. Custom class generic inference
const customPlayer = usePlayer<MyGuildPlayer>(interaction.guildId!);
customPlayer?.setDjRole("987654321");

// 3. Optional one-time module augmentation (zero generics needed anywhere!)
declare module "echolink.js" {
  interface EchoLinkCustomTypes {
    EchoLink: EchoLink;
    Player: MyGuildPlayer;
  }
}

const augmentedPlayer = usePlayer(interaction.guildId!); // MyGuildPlayer | undefined
const augmentedPm = usePlayerManager(); // PlayerManager<MyGuildPlayer>
```
:::
