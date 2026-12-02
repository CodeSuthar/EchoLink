import { describe, expect, it } from "vitest";
import { decodeTrack, encodeTrack } from "../../src/protocol/Codec.ts";
import type { ITrackInfo } from "../../src/typings/contracts.ts";

describe("Binary Track Codec", () => {
  const sampleTrack: ITrackInfo = {
    title: "Bohemian Rhapsody",
    author: "Queen",
    length: 354000,
    identifier: "fJ9rUzIMcZQ",
    isSeekable: true,
    isStream: false,
    uri: "https://www.youtube.com/watch?v=fJ9rUzIMcZQ",
    artworkUrl: "https://i.ytimg.com/vi/fJ9rUzIMcZQ/hqdefault.jpg",
    isrc: "GBUM71029606",
    sourceName: "youtube",
    position: 0,
  };

  it("should encode track info and decode it back with 100% fidelity", () => {
    const encoded = encodeTrack(sampleTrack);
    expect(typeof encoded).toBe("string");
    expect(encoded.length).toBeGreaterThan(0);

    const decoded = decodeTrack(encoded);
    expect(decoded.encoded).toBe(encoded);
    expect(decoded.info.title).toBe(sampleTrack.title);
    expect(decoded.info.author).toBe(sampleTrack.author);
    expect(decoded.info.length).toBe(sampleTrack.length);
    expect(decoded.info.identifier).toBe(sampleTrack.identifier);
    expect(decoded.info.isSeekable).toBe(true);
    expect(decoded.info.isStream).toBe(false);
    expect(decoded.info.uri).toBe(sampleTrack.uri);
    expect(decoded.info.artworkUrl).toBe(sampleTrack.artworkUrl);
    expect(decoded.info.isrc).toBe(sampleTrack.isrc);
    expect(decoded.info.sourceName).toBe(sampleTrack.sourceName);
    expect(decoded.info.position).toBe(0);
  });

  it("should handle live stream tracks with null uri and artwork", () => {
    const streamTrack: ITrackInfo = {
      title: "Lofi Hip Hop Radio",
      author: "Lofi Girl",
      length: 0,
      identifier: "jfKfPfyJRdk",
      isSeekable: false,
      isStream: true,
      uri: null,
      artworkUrl: null,
      isrc: null,
      sourceName: "youtube",
      position: 0,
    };

    const encoded = encodeTrack(streamTrack);
    const decoded = decodeTrack(encoded);

    expect(decoded.info.title).toBe(streamTrack.title);
    expect(decoded.info.isStream).toBe(true);
    expect(decoded.info.isSeekable).toBe(false);
    expect(decoded.info.uri).toBeNull();
    expect(decoded.info.artworkUrl).toBeNull();
    expect(decoded.info.isrc).toBeNull();
  });

  it("should throw RangeError on truncated or corrupt base64 string", () => {
    // Truncated base64
    expect(() => decodeTrack("AQ==")).toThrow(RangeError);
  });

  it("should throw TypeError on invalid inputs", () => {
    expect(() => decodeTrack("" as any)).toThrow(TypeError);
    expect(() => decodeTrack(null as any)).toThrow(TypeError);
    expect(() => encodeTrack(null as any)).toThrow(TypeError);
  });
});
