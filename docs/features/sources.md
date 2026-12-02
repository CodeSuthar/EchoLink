---
title: Audio Sources & Platforms
description: Guide to supported audio streaming platforms, URL resolving, and search prefixes in EchoLink.
---

# 🌐 Audio Sources & Platforms

EchoLink provides unified access to over 15 major streaming platforms. By partnering natively with **NodeLink**, search queries and links from Spotify, Apple Music, and Deezer are resolved seamlessly without requiring API keys on your bot application.

---

## 🎧 Supported Streaming Platforms

| Platform | Direct URLs | Search Prefix | Notes |
| :--- | :---: | :---: | :--- |
| **YouTube** | ✅ Tracks & Playlists | `ytsearch:` | Standard YouTube video and audio resolution. |
| **YouTube Music** | ✅ Tracks, Albums, Playlists | `ytmsearch:` | Audio-focused metadata with clean album artwork. |
| **Spotify** | ✅ Tracks, Albums, Playlists | `spsearch:` | UnresolvedTrack metadata matched to high-quality audio streams. |
| **Apple Music** | ✅ Tracks, Albums, Playlists | `amsearch:` | High-fidelity metadata resolution. |
| **Deezer** | ✅ Tracks, Albums, Playlists | `dzsearch:` | FLAC and 320kbps MP3 stream resolution. |
| **SoundCloud** | ✅ Tracks & Sets | `scsearch:` | Indie music, mixes, and underground tracks. |
| **Bandcamp** | ✅ Tracks & Albums | `bcsearch:` | Independent artist releases. |
| **Twitch** | ✅ Live Streams | N/A | Real-time live audio broadcast streaming. |
| **HTTP / Direct** | ✅ MP3, FLAC, OGG, WAV | N/A | Raw direct URL audio streaming. |

---

## 🔎 Smart Search Identification

When passing queries to `echolink.search()`, EchoLink automatically chooses the correct handling:

### 1. Direct URLs (Auto-Detected)
If the query starts with `http://` or `https://`, EchoLink detects the platform automatically:

::: code-group
```javascript [JavaScript]
// YouTube link
const ytRes = await echolink.search("https://www.youtube.com/watch?v=dQw4w9WgXcQ");

// Spotify playlist
const spRes = await echolink.search("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M");

// Apple Music album
const amRes = await echolink.search("https://music.apple.com/us/album/after-hours/1499378108");
```
```typescript [TypeScript]
import type { SearchResult } from "echolink.js";

// YouTube link
const ytRes: SearchResult = await echolink.search("https://www.youtube.com/watch?v=dQw4w9WgXcQ");

// Spotify playlist
const spRes: SearchResult = await echolink.search("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M");

// Apple Music album
const amRes: SearchResult = await echolink.search("https://music.apple.com/us/album/after-hours/1499378108");
```
:::

### 2. Search Prefixes
If you want to force search on a specific platform, prefix the query:

::: code-group
```javascript [JavaScript]
// Search specifically on SoundCloud
const scRes = await echolink.search("scsearch:alan walker faded");

// Search specifically on Spotify
const spRes = await echolink.search("spsearch:the weeknd blinding lights");
```
```typescript [TypeScript]
import type { SearchResult } from "echolink.js";

// Search specifically on SoundCloud
const scRes: SearchResult = await echolink.search("scsearch:alan walker faded");

// Search specifically on Spotify
const spRes: SearchResult = await echolink.search("spsearch:the weeknd blinding lights");
```
:::

### 3. Object-Based Search
You can pass an options object for programmatic control:

::: code-group
```javascript [JavaScript]
const res = await echolink.search({
  query: "starboy",
  source: "spsearch",
});
```
```typescript [TypeScript]
import type { SearchResult } from "echolink.js";

const res: SearchResult = await echolink.search({
  query: "starboy",
  source: "spsearch",
});
```
:::

---

## ⚙️ Configuring Default Search Engine

You can set the default engine used when queries are plain text without a prefix:

::: code-group

```javascript [JavaScript]
const { EchoLink } = require("echolink.js");

const echolink = new EchoLink(client, {
  nodes: [/* ... */],
  defaultSearchPlatform: "ytmsearch", // Default to YouTube Music
});
```

```typescript [TypeScript]
import { EchoLink, type ManagerOptions } from "echolink.js";

const options: ManagerOptions = {
  nodes: [/* ... */],
  defaultSearchPlatform: "ytmsearch", // Default to YouTube Music
};

const echolink = new EchoLink(client, options);
```

:::
