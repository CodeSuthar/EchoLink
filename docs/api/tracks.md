---
title: Track & SearchResult API
description: Data models for Track, UnresolvedTrack, and SearchResult representations in EchoLink.
---

# 🎵 Track & SearchResult API

EchoLink wraps raw audio payload dictionaries into structured `Track`, `UnresolvedTrack`, and `SearchResult` classes that carry rich metadata, requester information, and serialization helpers.

---

## 🎶 `Track`

The `Track` class represents a fully decoded audio stream that is ready to play.

### Properties

| Property | Type | Description |
| :--- | :--- | :--- |
| `encoded` | `string` | Base64-encoded audio track buffer used by NodeLink/Lavalink. |
| `info` | `ITrackInfo` | Raw track metadata dictionary. |
| `title` | `string` | Track song title (shortcut for `track.info.title`). |
| `author` | `string` | Track artist or channel name (shortcut for `track.info.author`). |
| `length` / `duration` | `number` | Track duration in milliseconds (shortcuts for `track.info.length`). |
| `position` | `number` | Track position offset in milliseconds. |
| `uri` | `string \| null` | URL link to the original track. |
| `identifier` | `string` | Unique video or platform ID. |
| `isSeekable` | `boolean` | Whether the audio stream supports seeking. |
| `isStream` | `boolean` | `true` if the track is a continuous live broadcast. |
| `artworkUrl` | `string \| null` | High-resolution album art or video thumbnail URL. |
| `isrc` | `string \| null` | International Standard Recording Code if supplied. |
| `sourceName` | `string` | Origin platform (`"youtube"`, `"spotify"`, `"soundcloud"`, etc.). |
| `requester` | `unknown` | Discord User or GuildMember object who queued the song. |
| `pluginInfo` | `Record<string, unknown>` | Server plugin metadata dictionary. |
| `userData` | `Record<string, unknown>` | Custom user metadata attached to the track. |

### Helper Methods

#### `setPosition(pos)` / `setUserData(data)` / `clone()` / `toJSON()`
Manipulates metadata or serializes the track into a plain JavaScript dictionary suitable for database storage:

::: code-group

```javascript [JavaScript]
track.setUserData({ requestedFrom: "web-dashboard" });
const copy = track.clone();
const json = copy.toJSON();
await database.saveTrack(json);
```

```typescript [TypeScript]
track.setUserData({ requestedFrom: "web-dashboard" });
const copy = track.clone();
const json: Record<string, unknown> = copy.toJSON();
await database.saveTrack(json);
```

:::

---

## 🔎 `UnresolvedTrack`

When searching platforms whose streams cannot be directly streamed by audio servers without credentials (such as Spotify, Deezer, or Apple Music), EchoLink represents them as `UnresolvedTrack` instances.

An `UnresolvedTrack` contains full track metadata (artist, title, ISRC code, thumbnail). When `player.play()` is called on an unresolved track, EchoLink automatically resolves the track against YouTube or SoundCloud behind the scenes using ISRC or title-author matching:

::: code-group

```javascript [JavaScript]
// Happens completely automatically inside player.play()
if (typeof track.resolve === "function") {
  const resolvedTrack = await track.resolve(player.manager);
}
```

```typescript [TypeScript]
import { UnresolvedTrack, type Track } from "echolink.js";

// Happens completely automatically inside player.play()
if (track instanceof UnresolvedTrack) {
  const resolvedTrack: Track | null = await track.resolve(player.manager);
}
```

:::

---

## 🔍 `SearchResult`

The `SearchResult` object is returned whenever `echolink.search()` is executed:

::: code-group

```javascript [JavaScript]
const result = await echolink.search("bohemian rhapsody", user);
```

```typescript [TypeScript]
import type { SearchResult } from "echolink.js";

const result: SearchResult = await echolink.search("bohemian rhapsody", user);
```

:::

### Properties & Getters

| Property / Getter | Type | Description |
| :--- | :--- | :--- |
| `loadType` | `LoadType` | The result category (`"track"`, `"playlist"`, `"search"`, `"empty"`, `"error"`). |
| `tracks` | `Track[]` | Array of found `Track` or `UnresolvedTrack` instances. |
| `playlistInfo` | `PlaylistInfo \| null` | Metadata if the query was a playlist. |
| `exception` | `SearchResultException \| null` | Error details if `loadType === "error"`. |
| `isEmpty` | `boolean` | `true` if `loadType === "empty"` or `tracks` array is empty. |
| `isPlaylist` | `boolean` | `true` if `loadType === "playlist"`. |
| `isTrack` | `boolean` | `true` if `loadType === "track"`. |
| `isSearch` | `boolean` | `true` if `loadType === "search"`. |
| `isError` | `boolean` | `true` if `loadType === "error"`. |
| `firstTrack` | `Track \| null` | First track in the results array (`tracks[0]`). |
| `selectedTrack` | `Track \| null` | Selected track from playlist metadata or first track. |

### `LoadType` Values

- `"track"`: A direct URL returned a single specific song.
- `"playlist"`: A playlist or album URL returned multiple tracks.
- `"search"`: A query string returned search suggestions.
- `"empty"`: No tracks matched the query.
- `"error"`: Audio server encountered an error decoding or fetching the URL.

### Playlist Metadata (`PlaylistInfo`)

::: code-group
```javascript [JavaScript]
if (result.isPlaylist && result.playlistInfo) {
  console.log(`Playlist: ${result.playlistInfo.name}`);
  console.log(`Selected track index: ${result.playlistInfo.selectedTrack}`);
  console.log(`Total duration: ${result.playlistInfo.duration}ms`);
}
```
```typescript [TypeScript]
import type { PlaylistInfo } from "echolink.js";

if (result.isPlaylist && result.playlistInfo) {
  const info: PlaylistInfo = result.playlistInfo;
  console.log(`Playlist: ${info.name}`);
  console.log(`Selected track index: ${info.selectedTrack}`);
  console.log(`Total duration: ${info.duration}ms`);
}
```
:::
