---
title: Installation Guide
description: Installing EchoLink via package managers and setting up system requirements.
---

# 📦 Installation Guide

This guide covers installing **EchoLink** in your Node.js or TypeScript projects across various package managers.

---

## 📋 System Requirements

| Requirement | Minimum | Recommended |
| :--- | :--- | :--- |
| **Node.js** | `v20.0.0` or higher | `v22.0.0+` / `v24.0.0+` |
| **Discord.js** | `v14.0.0` or higher | Latest `v14.x` |
| **Audio Server** | NodeLink `v2.x` / Lavalink `v4.x` | NodeLink `v2.x` |
| **Operating System** | Linux, macOS, Windows | Linux (Ubuntu/Debian) |

---

## 📥 Package Manager Commands

The library is stylised as **EchoLink**, and published to [npmjs.com](https://www.npmjs.com/package/echolink.js) under the package name **`echolink.js`**:

::: code-group
```bash [npm]
npm install echolink.js
```

```bash [pnpm]
pnpm add echolink.js
```

```bash [yarn]
yarn add echolink.js
```

```bash [bun]
bun add echolink.js
```
:::

---

## 💻 Importing EchoLink

EchoLink provides first-class support for both JavaScript and TypeScript:

::: code-group
```javascript [JavaScript]
const { EchoLink, Player, Queue, Track } = require("echolink.js");
```

```typescript [TypeScript]
import { EchoLink, Player, Queue, Track } from "echolink.js";
```
:::

---

## 🔷 TypeScript Setup (Optional)

EchoLink is written entirely in **TypeScript** and ships with native declaration files (`.d.ts`), so you do not need to install `@types/echolink.js`.

If your project is using TypeScript, ensure your `tsconfig.json` includes:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "esModuleInterop": true,
    "strict": true,
    "skipLibCheck": true
  }
}
```

### Importing Classes & Types

You can import all public classes, types, and interfaces directly:

::: code-group
```javascript [JavaScript]
const {
  EchoLink,
  Player,
  Queue,
  Track,
  UnresolvedTrack,
  SearchResult,
  Filters,
  useEchoLink,
  usePlayer,
  createPlayer,
  destroyPlayer,
  search,
  useQueue,
  useTrack,
  useFilters,
  useNodeManager,
  usePlayerManager,
  useNode,
  useLyrics,
  useSponsorBlock,
} = require("echolink.js");
```
```typescript [TypeScript]
import {
  EchoLink,
  Player,
  Queue,
  Track,
  UnresolvedTrack,
  SearchResult,
  Filters,
  useEchoLink,
  usePlayer,
  createPlayer,
  destroyPlayer,
  search,
  useQueue,
  useTrack,
  useFilters,
  useNodeManager,
  usePlayerManager,
  useNode,
  useLyrics,
  useSponsorBlock,
  type ManagerOptions,
  type NodeOptions,
} from "echolink.js";
```
:::

::: info Accessing EchoLink Across Commands & Modules
The primary recommended pattern is to export your initialized `EchoLink` (`Manager`) instance from a dedicated module and import it wherever needed. You can also use EchoLink's built-in [Access Hooks](/api/hooks.md) (`useEchoLink()`, `usePlayer()`, `useQueue()`, `useFilters()`, `useNodeManager()`) for concise access.

Attaching the Manager directly to your Discord client (such as `client.manager = manager`) is **not recommended**, as it may introduce circular object references that trigger `JSON.stringify()` and object-inspection issues.
:::

---

## 🔒 Discord Privileged Intents

To enable voice streaming, your bot requires the following Discord Gateway Intents:
- `Guilds` (`GatewayIntentBits.Guilds`)
- `GuildVoiceStates` (`GatewayIntentBits.GuildVoiceStates`)

Ensure **Server Members Intent** or **Message Content Intent** are enabled in the [Discord Developer Portal](https://discord.com/developers/applications) if your bot relies on member tracking or text prefix commands.

---

## ⏭️ Next Step

Now that EchoLink is installed, proceed to **[NodeLink vs Lavalink](./audio-servers.md)** to configure your audio backend.
