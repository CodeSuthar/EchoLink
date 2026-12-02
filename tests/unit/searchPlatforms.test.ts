import { describe, expect, it } from "vitest";
import {
  DEFAULT_SEARCH_PLATFORMS,
  resolveSearchIdentifier,
} from "../../src/protocol/SearchPlatforms.ts";

describe("SearchPlatforms & Identifier Resolution", () => {
  it("should preserve direct HTTP and HTTPS URLs", () => {
    const url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
    expect(resolveSearchIdentifier(url)).toBe(url);

    const streamUrl = "http://stream.example.com/radio.mp3";
    expect(resolveSearchIdentifier(streamUrl)).toBe(streamUrl);
  });

  it("should resolve friendly default platform 'youtubemusic' to 'ytmsearch:'", () => {
    const result = resolveSearchIdentifier("aye miya khat pat", undefined, "youtubemusic");
    expect(result).toBe("ytmsearch:aye miya khat pat");
  });

  it("should resolve friendly explicit source 'youtubemusic' to 'ytmsearch:'", () => {
    const result = resolveSearchIdentifier("aye miya khat pat", "youtubemusic", "ytsearch");
    expect(result).toBe("ytmsearch:aye miya khat pat");
  });

  it("should resolve 'youtubemusic:' prefix in query to 'ytmsearch:'", () => {
    const result = resolveSearchIdentifier("youtubemusic:aye miya khat pat");
    expect(result).toBe("ytmsearch:aye miya khat pat");
  });

  it("should resolve 'youtube:' prefix in query to 'ytsearch:'", () => {
    const result = resolveSearchIdentifier("youtube:never gonna give you up");
    expect(result).toBe("ytsearch:never gonna give you up");
  });

  it("should resolve 'spotify:' prefix in query to 'spsearch:'", () => {
    const result = resolveSearchIdentifier("spotify:blinding lights");
    expect(result).toBe("spsearch:blinding lights");
  });

  it("should resolve 'soundcloud:' prefix in query to 'scsearch:'", () => {
    const result = resolveSearchIdentifier("soundcloud:lofi beats");
    expect(result).toBe("scsearch:lofi beats");
  });

  it("should resolve 'apple music' and 'applemusic' aliases to 'amsearch:'", () => {
    expect(resolveSearchIdentifier("track name", "applemusic")).toBe("amsearch:track name");
    expect(resolveSearchIdentifier("applemusic:track name")).toBe("amsearch:track name");
    expect(resolveSearchIdentifier("apple music:track name")).toBe("amsearch:track name");
  });

  it("should preserve standard search prefixes like 'ytmsearch:' and 'ytsearch:'", () => {
    expect(resolveSearchIdentifier("ytmsearch:aye miya khat pat")).toBe(
      "ytmsearch:aye miya khat pat",
    );
    expect(resolveSearchIdentifier("ytsearch:aye miya khat pat")).toBe(
      "ytsearch:aye miya khat pat",
    );
    expect(resolveSearchIdentifier("scsearch:chillhop")).toBe("scsearch:chillhop");
    expect(resolveSearchIdentifier("spsearch:shape of you")).toBe("spsearch:shape of you");
  });

  it("should fallback to 'ytsearch:' by default when no source or prefix is provided", () => {
    const result = resolveSearchIdentifier("hello world");
    expect(result).toBe("ytsearch:hello world");
  });

  it("should support custom platform overrides", () => {
    const result = resolveSearchIdentifier("my song", undefined, "custom", {
      custom: "mycustomsearch",
    });
    expect(result).toBe("mycustomsearch:my song");
  });
});
