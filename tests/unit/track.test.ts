import { describe, expect, it } from "vitest";
import { encodeTrack } from "../../src/protocol/Codec.ts";
import { Track, UnresolvedTrack } from "../../src/structures/Track.ts";
import type { ITrack, ITrackInfo } from "../../src/typings/contracts.ts";

describe("Track & UnresolvedTrack", () => {
  const sampleInfo: ITrackInfo = {
    title: "Shape of You",
    author: "Ed Sheeran",
    length: 233000,
    identifier: "JGwWNGJdvx8",
    isSeekable: true,
    isStream: false,
    uri: "https://www.youtube.com/watch?v=JGwWNGJdvx8",
    artworkUrl: "https://i.ytimg.com/vi/JGwWNGJdvx8/hqdefault.jpg",
    isrc: "GBAHS1600463",
    sourceName: "youtube",
    position: 0,
  };

  it("should provide typed convenience getters and cloning", () => {
    const encoded = encodeTrack(sampleInfo);
    const track = new Track({
      encoded,
      info: sampleInfo,
      pluginInfo: {},
      userData: { requester: "Aditya" },
    });

    expect(track.title).toBe("Shape of You");
    expect(track.author).toBe("Ed Sheeran");
    expect(track.duration).toBe(233000);
    expect(track.position).toBe(0);
    expect(track.userData["requester"]).toBe("Aditya");

    track.position = 12500;
    expect(track.position).toBe(12500);

    track.setPosition(45000);
    expect(track.position).toBe(45000);

    const cloned = track.clone();
    expect(cloned).not.toBe(track);
    expect(cloned.title).toBe(track.title);
    expect(cloned.position).toBe(45000);
    expect(cloned.userData["requester"]).toBe("Aditya");
  });

  it("should resolve UnresolvedTrack through custom resolver callback", async () => {
    const unresolved = new UnresolvedTrack({
      title: "Blinding Lights",
      author: "The Weeknd",
      isrc: "USUG11904206",
      artworkUrl: "https://spotify.com/art.jpg",
    });

    expect(unresolved.isUnresolved).toBe(true);
    expect(unresolved.title).toBe("Blinding Lights");

    const mockResolvedTrack: ITrack = {
      encoded: encodeTrack({
        ...sampleInfo,
        title: "Blinding Lights (Official Video)",
        artworkUrl: null, // lacks artwork
      }),
      info: {
        ...sampleInfo,
        title: "Blinding Lights (Official Video)",
        artworkUrl: null,
      },
      pluginInfo: {},
      userData: {},
    };

    const resolved = await unresolved.resolve(async (query) => {
      expect(query).toBe('"USUG11904206"');
      return mockResolvedTrack;
    });

    expect(resolved).not.toBeNull();
    expect(resolved?.title).toBe("Blinding Lights (Official Video)");
    // Should retain original artworkUrl from the unresolved track
    expect(resolved?.artworkUrl).toBe("https://spotify.com/art.jpg");
  });
});
