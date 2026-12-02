/**
 * EchoLink - Search Platforms and Protocol Aliases
 *
 * Provides bidirectional mapping between developer-friendly search platform names
 * and the specific protocol prefixes recognized by NodeLink and Lavalink servers.
 */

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
  nvsearch: "nicovideo",

  // TTS Engines (NodeLink & Lavalink plugins)
  flowery: "ftts",
  flowerytts: "ftts",
  ftts: "ftts",
  "google-tts": "gtts",
  googletts: "gtts",
  gtts: "gtts",
  piper: "pipertts",
  pipertts: "pipertts",

  // Local files
  local: "local",
};

/**
 * Resolves a search query and optional search platform into a fully-qualified Lavalink/NodeLink identifier.
 *
 * Handles:
 * 1. Direct URLs (`https://...`, `http://...`) -> passed through untouched.
 * 2. Explicit or prefix aliases:
 *    - `youtubemusic:title` -> `ytmsearch:title`
 *    - `youtube:title` -> `ytsearch:title`
 *    - `spotify:title` -> `spsearch:title`
 *    - `ytmsearch:title` -> `ytmsearch:title`
 * 3. Fallback to `explicitSource || defaultPlatform || "ytsearch"`.
 *    - `"youtubemusic"` -> `"ytmsearch:title"`
 *    - `"youtube"` -> `"ytsearch:title"`
 *    - `"scsearch"` -> `"scsearch:title"`
 */
export function resolveSearchIdentifier(
  query: string,
  explicitSource?: string,
  defaultPlatform = "ytsearch",
  customPlatforms?: Record<string, string>,
): string {
  const trimmed = query.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  const platforms = customPlatforms
    ? { ...DEFAULT_SEARCH_PLATFORMS, ...customPlatforms }
    : DEFAULT_SEARCH_PLATFORMS;

  // Check if query starts with an existing prefix: `prefix:query`
  const prefixMatch = trimmed.match(/^([a-z0-9-_ ]+):(.*)$/i);
  if (prefixMatch?.[1] && prefixMatch[2] !== undefined) {
    const rawPrefix = prefixMatch[1].toLowerCase().trim();
    const rest = prefixMatch[2].trim();

    // If the prefix matches a known search platform alias (e.g. "youtubemusic", "youtube", "spotify")
    if (rawPrefix in platforms) {
      const resolvedPrefix = platforms[rawPrefix];
      return `${resolvedPrefix}:${rest}`;
    }

    // If it's already an explicit protocol/prefix (like custom NodeLink search alias), preserve it
    return trimmed;
  }

  // No prefix in the query: resolve from explicitSource or defaultPlatform
  const rawPlatform = (explicitSource || defaultPlatform || "ytsearch").toLowerCase().trim();
  const cleanPlatform = rawPlatform.endsWith(":") ? rawPlatform.slice(0, -1) : rawPlatform;
  const targetPrefix = platforms[cleanPlatform] || cleanPlatform;

  return `${targetPrefix}:${trimmed}`;
}
