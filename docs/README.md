---
title: EchoLink Documentation Hub
description: Official documentation for EchoLink — an audio client for NodeLink and Lavalink with Discord.js v14.
---

# 📖 EchoLink Documentation Hub

Welcome to the official documentation for **EchoLink** — an audio client engineered for **Discord.js v14**, **NodeLink**, and **Lavalink v4**.

EchoLink is built to simplify voice channel audio streaming, reduce repetitive boilerplate, and provide built-in features including **FairPlay round-robin queue interleaving**, **real-time DSP audio filters**, **LRCLIB synchronized lyrics**, **SponsorBlock segment skipping**, **multi-tier autoplay**, and **extensible class structures**.

---

## ⚡ Architecture Overview

```mermaid
flowchart LR
    A["Discord Bot"] -->|"API"| B["EchoLink Client"]
    B -->|"Least-Load"| C{"Node Cluster"}
    C -->|"WebSocket + REST"| D["NodeLink"]
    C -->|"WebSocket + REST"| E["Lavalink v4"]
    B -->|"Round-Robin"| F["FairPlay Queue"]
    B -->|"Audio Effects"| G["Real-Time Filters"]
    B -->|"Extensibility"| H["Custom Structures"]
```

- **NodeLink & Lavalink Dual Support:** Connect to NodeLink (pure Node.js with built-in multi-source support) or Lavalink v4 audio servers.
- **FairPlay Queueing:** Automatic round-robin interleaving so all members in voice get an equal turn to hear their songs.
- **Streamlined Voice API:** Auto-discovers voice states, clients, adapters, and raw gateway packets.
- **Built-in Audio Filters:** Real-time DSP audio filters (Bass Boost, 8D, Nightcore, Vaporwave, Timescale, Karaoke, Tremolo, Vibrato, Equalizer).
- **Pluggable Architecture:** Customize or subclass `Player`, `Queue`, `Filters`, or `Node`.

---

## 🗺️ Documentation Sitemap

### 🚀 Getting Started
1. **[Overview & Architecture](./getting-started/overview.md)**  
   Understanding EchoLink's purpose, design, and key features.
2. **[Quickstart Guide (Discord.js v14)](./getting-started/quickstart.md)**  
   Build an operational music bot with slash commands and audio playback.
3. **[Installation](./getting-started/installation.md)**  
   Package manager installation commands (`pnpm`, `npm`, `yarn`, `bun`) and system requirements.
4. **[NodeLink vs Lavalink v4](./getting-started/audio-servers.md)**  
   Audio server differences, installation guides, and configuration.
5. **[Repository README](./getting-started/readme.md)**  
   The synchronized root README from the EchoLink codebase.

---

### 🏗️ System Architecture
6. **[Architecture Overview](./architecture/overview.md)**  
   System components, protocol layer, voice connection lifecycle, and payload dispatching.
7. **[Node Balancing & Failover](./architecture/nodes.md)**  
   Least-load scoring algorithm, penalization metrics, automated reconnection, and failover queues.
8. **[FairPlay Queue Mechanics](./architecture/fairplay.md)**  
   How round-robin interleaving operates, configuration options, and state persistence.
9. **[Events & Lifecycle](./architecture/events.md)**  
   Complete event directory for manager, node, player, queue, track, and filter lifecycles.

---

### 📚 API Reference
10. **[EchoLink (Manager)](./api/manager.md)**  
    Manager constructor, options, `init()`, `search()`, `createPlayer()`, `getPlayer()`, `destroyPlayer()`, and raw packet handling.
11. **[Player](./api/player.md)**  
    Player controls: `play()`, `pause()`, `resume()`, `stop()`, `skip()`, `seek()`, `setVolume()`, `setRepeatMode()`, `setAutoPlay()`, `setFairPlay()`, `getLyrics()`, `setSponsorBlock()`, `destroy()`.
12. **[Queue](./api/queue.md)**  
    Queue manipulation: `add()`, `remove()`, `all`, `current`, `previous`, `size`, `duration`, `clear()`, `shuffle()`, `move()`, `removeDuplicates()`.
13. **[Filters & DSP Presets](./api/filters.md)**  
    DSP filters: `setBassBoost()`, `set8D()`, `setNightcore()`, `setVaporwave()`, `enable()`, `setEqualizer()`, custom presets, and commit.
14. **[Node & NodeManager](./api/nodes.md)**  
    Node connection, options, statistics, latency pings, WebSocket state, and cluster orchestration.
15. **[Track & SearchResult](./api/tracks.md)**  
    Track data structure, `UnresolvedTrack`, metadata extraction, requester binding, and `toJSON()` serialization.
16. **[Class Extensibility](./api/structure.md)**  
    How to subclass and inject custom `Player`, `Queue`, `Filters`, or `Node` classes via `ManagerOptions`.

---

### 📦 Package Reference
17. **[Reference Overview & Quick Directory](./reference/index.md)**  
    Overview of the package reference with direct links to classes, types, and constants.
18. **[Classes Directory](./reference/classes.md)**  
    Complete technical reference of all exported classes, constructors, methods, and properties.
19. **[Types & Interfaces](./reference/types.md)**  
    Complete TypeScript dictionary of all options, filter configs, event payloads, and interface contracts.
20. **[Constants & Protocols](./reference/constants.md)**  
    Package metadata, default lifecycle configurations, filter presets, and search protocol mappings.

---

### 🎛️ Features & Engine
17. **[FairPlay In-Depth](./features/fairplay.md)**  
    Guide to the FairPlay round-robin queueing engine and usage recipes.
18. **[Audio Sources & Platforms](./features/sources.md)**  
    Supported audio platforms: YouTube, Spotify, Deezer, Apple Music, SoundCloud, Bandcamp, Twitch, HTTP streams.
19. **[Smart Autoplay Engine](./features/autoplay.md)**  
    Multi-tier algorithm: NodeLink `ytrec:`, YouTube Mix playlists, and relevance fallback searches.
20. **[Synchronized Lyrics](./features/lyrics.md)**  
    Fetching synchronized time-stamped lyrics from LRCLIB and NodeLink lyrics providers.
21. **[SponsorBlock Integration](./features/sponsorblock.md)**  
    Automated non-music skipping: `music_offtopic`, `sponsor`, `intro`, `outro`, `preview`.
22. **[TypeScript & Type Safety](./features/typescript.md)**  
    Full TypeScript support, generic parameters for custom track and player data, and type inference.

---

### ⚙️ Configuration
23. **[Manager Options](./configuration/manager-options.md)**  
    Every parameter in `ManagerOptions`: nodes, default search platform, autoplay, FairPlay, and structure hooks.
24. **[Queue & Persistence Options](./configuration/queue-options.md)**  
    Configuring queue limits, loop modes, and custom storage adapters.

---

### 💡 Examples & Recipes
25. **[Complete Music Bot](./examples/basic-bot.md)**  
    Discord bot implementation with Discord.js v14, slash commands, and EchoLink.
26. **[Advanced Filter Controls](./examples/filters-and-controls.md)**  
    Building interactive Discord select menus and buttons for audio equalizer and DSP presets.
27. **[Custom Structure Injection](./examples/custom-structures.md)**  
    Subclassing `Player` and `Queue` to add database persistence and custom properties.

---

### 🩺 Troubleshooting
28. **[Frequently Asked Questions](./troubleshooting/faq.md)**  
    Developer questions and performance tips.
29. **[Error Solutions Guide](./troubleshooting/errors.md)**  
    Resolving connection errors, missing intents, voice adapter warnings, and track load failures.

---

### 📖 About
30. **[The EchoLink Story](./about/story.md)**  
    Origin, architectural design philosophy, and roadmap.
31. **[Changelog](./about/changelog.md)**  
    Synchronized release history and version notes.

---

::: tip Ready to Build?
Get started immediately with the **[Quickstart Guide](./getting-started/quickstart.md)**!
:::
