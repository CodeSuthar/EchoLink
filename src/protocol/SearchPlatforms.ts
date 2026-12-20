/**
 * EchoLink - Search Platforms and Protocol Prefixes
 *
 * Maps user-friendly platform names and NodeLink's 23+ native search prefixes
 * cleanly, supporting `:playlist:` type modifiers and unified search (`search:`).
 */

export const NODELINK_REQUIRED_SEARCH_PREFIXES = [
  "admsearch",
  "amsearch",
  "audiomack",
  "bcsearch",
  "bilibili",
  "dzsearch",
  "flowery",
  "ftts",
  "gaanasearch",
  "gdsearch",
  "gtts",
  "jssearch",
  "lfsearch",
  "mcsearch",
  "ncsearch",
  "nicovideo",
  "pdsearch",
  "shsearch",
  "speak",
  "spsearch",
  "szsearch",
  "tdsearch",
  "vksearch",
] as const;

export const DEFAULT_SEARCH_PLATFORMS: Record<string, string> = {
  // YouTube Music
  "youtube music": "ytmsearch",
  youtubemusic: "ytmsearch",
  ytmusic: "ytmsearch",
  ytmsearch: "ytmsearch",
  ytm: "ytmsearch",
  musicyoutube: "ytmsearch",
  "music youtube": "ytmsearch",

  // YouTube Standard
  youtube: "ytsearch",
  yt: "ytsearch",
  ytsearch: "ytsearch",
  ytrec: "ytrec",

  // SoundCloud
  soundcloud: "scsearch",
  sc: "scsearch",
  scsearch: "scsearch",

  // Spotify
  spotify: "spsearch",
  sp: "spsearch",
  spsearch: "spsearch",
  sprec: "sprec",
  spsuggestion: "sprec",

  // Apple Music
  "apple music": "amsearch",
  apple: "amsearch",
  applemusic: "amsearch",
  am: "amsearch",
  amsearch: "amsearch",
  amrec: "amrec",
  musicapple: "amsearch",
  "music apple": "amsearch",

  // Amazon Music
  "amazon music": "azsearch",
  amazon: "azsearch",
  amazonmusic: "azsearch",
  az: "azsearch",
  azsearch: "azsearch",

  // Deezer
  deezer: "dzsearch",
  dz: "dzsearch",
  dzsearch: "dzsearch",
  dzisrc: "dzisrc",
  dzrec: "dzrec",

  // Yandex Music
  "yandex music": "ymsearch",
  yandexmusic: "ymsearch",
  yandex: "ymsearch",
  ymsearch: "ymsearch",

  // JioSaavn
  jiosaavn: "jssearch",
  js: "jssearch",
  jssearch: "jssearch",

  // Gaana
  gaana: "gaanasearch",
  gnsearch: "gaanasearch",
  gaanasearch: "gaanasearch",

  // Google Drive
  "google drive": "gdsearch",
  googledrive: "gdsearch",
  gdrive: "gdsearch",
  gdsearch: "gdsearch",

  // Bandcamp
  bandcamp: "bcsearch",
  bc: "bcsearch",
  bcsearch: "bcsearch",

  // Audiomack
  audiomack: "admsearch",
  adm: "admsearch",
  admsearch: "admsearch",

  // Tidal
  tidal: "tdsearch",
  td: "tdsearch",
  tdsearch: "tdsearch",

  // VK Music
  vkmusic: "vksearch",
  vk: "vksearch",
  vksearch: "vksearch",

  // Pandora
  pandora: "pdsearch",
  pd: "pdsearch",
  pdsearch: "pdsearch",

  // Last.fm
  lastfm: "lfsearch",
  "last.fm": "lfsearch",
  lfsearch: "lfsearch",

  // Mixcloud
  mixcloud: "mcsearch",
  mcsearch: "mcsearch",

  // Shazam
  shazam: "szsearch",
  shsearch: "shsearch",
  szsearch: "szsearch",

  // Qobuz
  qobuz: "qbsearch",
  qb: "qbsearch",
  qbsearch: "qbsearch",

  // Anghami
  anghami: "agsearch",
  ag: "agsearch",
  agsearch: "agsearch",

  // Bilibili
  bilibili: "bilibili",
  bsearch: "bilibili",

  // Nicovideo
  nicovideo: "nicovideo",
  ncsearch: "ncsearch",
  nvsearch: "ncsearch",

  // Unified NodeLink Search
  search: "search",
  unified: "search",

  // TTS Engines (NodeLink & Lavalink plugins)
  flowery: "flowery",
  flowerytts: "ftts",
  ftts: "ftts",
  "google-tts": "gtts",
  googletts: "gtts",
  gtts: "gtts",
  speak: "speak",
  piper: "pipertts",
  pipertts: "pipertts",

  // Local files
  local: "local",
};

/**
 * Resolves a search query and optional platform/type modifier into a NodeLink/Lavalink identifier.
 *
 * Examples:
 * - `"https://..."` -> `"https://..."`
 * - `("lofi", "soundcloud")` -> `"scsearch:lofi"`
 * - `("lofi", "soundcloud", undefined, undefined, "playlist")` -> `"scsearch:playlist:lofi"`
 * - `"scsearch:playlist:lofi"` -> `"scsearch:playlist:lofi"`
 */
export function resolveSearchIdentifier(
  query: string,
  explicitSource?: string,
  defaultPlatform = "ytsearch",
  customPlatforms?: Record<string, string>,
  typeModifier?: string,
): string {
  const trimmed = query.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  const platforms = customPlatforms
    ? { ...DEFAULT_SEARCH_PLATFORMS, ...customPlatforms }
    : DEFAULT_SEARCH_PLATFORMS;

  const cleanType = typeModifier
    ?.trim()
    .replace(/^:+|:+$/g, "")
    .toLowerCase();

  // Preserve or normalize existing prefix in query (`prefix:rest` or `prefix:type:rest`)
  const prefixMatch = trimmed.match(/^([a-z0-9-_. ]+):(.*)$/i);
  if (prefixMatch?.[1] && prefixMatch[2] !== undefined) {
    const rawPrefix = prefixMatch[1].toLowerCase().trim();
    const rest = prefixMatch[2].trim();

    if (rawPrefix in platforms) {
      const resolvedPrefix = platforms[rawPrefix];
      return cleanType && !rest.toLowerCase().startsWith(`${cleanType}:`)
        ? `${resolvedPrefix}:${cleanType}:${rest}`
        : `${resolvedPrefix}:${rest}`;
    }

    return trimmed;
  }

  const rawPlatform = (explicitSource || defaultPlatform || "ytsearch").toLowerCase().trim();
  const cleanPlatform = rawPlatform.endsWith(":") ? rawPlatform.slice(0, -1) : rawPlatform;
  const targetPrefix = platforms[cleanPlatform] || cleanPlatform;

  return cleanType ? `${targetPrefix}:${cleanType}:${trimmed}` : `${targetPrefix}:${trimmed}`;
}
