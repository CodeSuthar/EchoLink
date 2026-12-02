import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { Player } from "../../src/structures/Player.ts";
import { Track } from "../../src/structures/Track.ts";
import type { IManager, INode, ITrack } from "../../src/typings/contracts.ts";
import {
  type FairPlayContext,
  defaultGetRequesterId,
  distributeFairPlay,
} from "../../src/utils/FairPlay.ts";

describe("EchoLink — FairPlay Feature", () => {
  const createMockNode = (): INode =>
    ({
      identifier: "mock-node-fairplay",
      connected: true,
      sessionId: "session-fp-1",
      isNodeLink: false,
      rest: {
        updatePlayer: vi.fn().mockResolvedValue({ status: 200, data: {} }),
        destroyPlayer: vi.fn().mockResolvedValue({ status: 200, data: {} }),
      },
    }) as unknown as INode;

  const createMockManager = (): IManager =>
    ({
      options: { sendToShard: vi.fn() },
      emit: vi.fn(),
      players: new Map(),
    }) as unknown as IManager;

  const createTestTrack = (title: string, requester?: unknown): Track =>
    new Track({
      encoded: `enc_${title}`,
      info: {
        identifier: `id_${title}`,
        isSeekable: true,
        author: "Artist",
        length: 180000,
        isStream: false,
        position: 0,
        title,
        uri: `https://example.com/${title}`,
        artworkUrl: null,
        isrc: null,
        sourceName: "test",
      },
      pluginInfo: {},
      userData: requester !== undefined ? { requester } : {},
    });

  describe("FairPlay Distribution Algorithm", () => {
    it("should match the exact reference behavioral requirement", () => {
      const tracks: ITrack[] = [
        createTestTrack("User A — Track 1", "User A"),
        createTestTrack("User A — Track 2", "User A"),
        createTestTrack("User A — Track 3", "User A"),
        createTestTrack("User B — Track 1", "User B"),
        createTestTrack("User B — Track 2", "User B"),
        createTestTrack("User C — Track 1", "User C"),
      ];

      const distributed = distributeFairPlay(tracks);

      expect(distributed.map((t) => t.info.title)).toEqual([
        "User A — Track 1",
        "User B — Track 1",
        "User C — Track 1",
        "User A — Track 2",
        "User B — Track 2",
        "User A — Track 3",
      ]);
    });

    it("should strictly preserve relative order per requester", () => {
      const tracks: ITrack[] = [
        createTestTrack("A1", "Alice"),
        createTestTrack("A2", "Alice"),
        createTestTrack("B1", "Bob"),
        createTestTrack("A3", "Alice"),
        createTestTrack("B2", "Bob"),
        createTestTrack("C1", "Charlie"),
        createTestTrack("C2", "Charlie"),
        createTestTrack("C3", "Charlie"),
      ];

      const distributed = distributeFairPlay(tracks);

      // Check Alice relative order
      const aliceTracks = distributed
        .filter((t) => defaultGetRequesterId(t) === "Alice")
        .map((t) => t.info.title);
      expect(aliceTracks).toEqual(["A1", "A2", "A3"]);

      // Check Bob relative order
      const bobTracks = distributed
        .filter((t) => defaultGetRequesterId(t) === "Bob")
        .map((t) => t.info.title);
      expect(bobTracks).toEqual(["B1", "B2"]);

      // Check Charlie relative order
      const charlieTracks = distributed
        .filter((t) => defaultGetRequesterId(t) === "Charlie")
        .map((t) => t.info.title);
      expect(charlieTracks).toEqual(["C1", "C2", "C3"]);
    });

    it("should never duplicate, drop, or mutate tracks", () => {
      const originalTracks = [
        createTestTrack("T1", "User 1"),
        createTestTrack("T2", "User 2"),
        createTestTrack("T3", "User 1"),
      ];

      const result = distributeFairPlay(originalTracks);

      expect(result.length).toBe(originalTracks.length);
      expect(new Set(result).size).toBe(originalTracks.length);
      for (const track of originalTracks) {
        expect(result.includes(track)).toBe(true);
      }
    });

    it("should handle single track or empty queues as no-ops", () => {
      expect(distributeFairPlay([])).toEqual([]);

      const single = [createTestTrack("Only One", "User 1")];
      expect(distributeFairPlay(single)).toEqual(single);
    });

    it("should handle queues where all tracks belong to a single requester", () => {
      const singleUserTracks = [
        createTestTrack("T1", "SoloUser"),
        createTestTrack("T2", "SoloUser"),
        createTestTrack("T3", "SoloUser"),
      ];

      const result = distributeFairPlay(singleUserTracks);
      expect(result.map((t) => t.info.title)).toEqual(["T1", "T2", "T3"]);
    });

    it("should handle missing requester information by assigning fallback requester", () => {
      const tracks = [
        createTestTrack("Anon 1"),
        createTestTrack("User A — 1", "User A"),
        createTestTrack("Anon 2"),
        createTestTrack("User A — 2", "User A"),
      ];

      const result = distributeFairPlay(tracks);

      expect(result.map((t) => t.info.title)).toEqual([
        "Anon 1",
        "User A — 1",
        "Anon 2",
        "User A — 2",
      ]);
    });

    it("should extract requester ID across varied Discord objects and primitives", () => {
      expect(defaultGetRequesterId(createTestTrack("T", "12345"))).toBe("12345");
      expect(defaultGetRequesterId(createTestTrack("T", 99999))).toBe("99999");
      expect(defaultGetRequesterId(createTestTrack("T", { id: "user_obj_id" }))).toBe(
        "user_obj_id",
      );
      expect(defaultGetRequesterId(createTestTrack("T", { userId: "user_field_id" }))).toBe(
        "user_field_id",
      );
      expect(defaultGetRequesterId(createTestTrack("T", { user: { id: "member_user_id" } }))).toBe(
        "member_user_id",
      );
      expect(defaultGetRequesterId(createTestTrack("T", { username: "dave_user" }))).toBe(
        "dave_user",
      );
      expect(defaultGetRequesterId(createTestTrack("T", null))).toBe("anonymous");
      expect(defaultGetRequesterId(createTestTrack("T", undefined))).toBe("anonymous");
    });

    it("should support custom getRequesterId and fallback options", () => {
      const tracks = [
        createTestTrack("T1", { customTag: "group_alpha" }),
        createTestTrack("T2", { customTag: "group_beta" }),
        createTestTrack("T3", { customTag: "group_alpha" }),
        createTestTrack("T4"),
      ];

      const result = distributeFairPlay(tracks, (track) => {
        const req = track.userData?.requester as any;
        return req?.customTag ?? "unassigned";
      });

      expect(result.map((t) => t.info.title)).toEqual(["T1", "T2", "T4", "T3"]);
    });

    it("should respect established rotation and currently playing requester", () => {
      const tracks = [
        createTestTrack("B1", "User B"),
        createTestTrack("B2", "User B"),
        createTestTrack("A2", "User A"),
        createTestTrack("A3", "User A"),
      ];

      const context: FairPlayContext = {
        currentRequesterId: "User A",
        requesterRotation: ["User B", "User A"],
      };

      const result = distributeFairPlay(tracks, context);

      // User A is currently playing, so User B's waiting track B1 plays first in round 0
      expect(result.map((t) => t.info.title)).toEqual(["B1", "B2", "A2", "A3"]);
    });
  });

  describe("Persistent Automatic Player Management", () => {
    it("should have FairPlay disabled by default on Player", () => {
      const player = new Player(createMockManager(), createMockNode(), {
        guildId: "guild-fp-1",
      });

      expect(player.fairPlay).toBe(false);
    });

    it("should toggle FairPlay via setFairPlay() with method chaining", () => {
      const player = new Player(createMockManager(), createMockNode(), {
        guildId: "guild-fp-1",
      });

      const chained = player.setFairPlay(true);
      expect(chained).toBe(player);
      expect(player.fairPlay).toBe(true);

      player.setFairPlay(false);
      expect(player.fairPlay).toBe(false);
    });

    it("should enable FairPlay via PlayerCreateOptions", () => {
      const player = new Player(createMockManager(), createMockNode(), {
        guildId: "guild-fp-1",
        fairPlay: true,
      });

      expect(player.fairPlay).toBe(true);
    });

    it("should re-distribute existing queue immediately when setFairPlay(true) is invoked", () => {
      const player = new Player(createMockManager(), createMockNode(), {
        guildId: "guild-fp-1",
      });

      // Add tracks with FairPlay disabled
      player.queue.add([
        createTestTrack("A1", "A"),
        createTestTrack("A2", "A"),
        createTestTrack("B1", "B"),
      ]);

      expect(player.queue.tracks.map((t) => t.info.title)).toEqual(["A1", "A2", "B1"]);

      // Enable FairPlay -> should immediately reorganize
      player.setFairPlay(true);
      expect(player.queue.tracks.map((t) => t.info.title)).toEqual(["A1", "B1", "A2"]);
    });

    it("should never modify the currently playing track", async () => {
      const player = new Player(createMockManager(), createMockNode(), {
        guildId: "guild-fp-1",
      });

      const currentTrack = createTestTrack("Currently Playing", "User Z");
      await player.play(currentTrack);

      player.queue.add([
        createTestTrack("A1", "User A"),
        createTestTrack("A2", "User A"),
        createTestTrack("B1", "User B"),
      ]);

      player.setFairPlay(true);

      expect(player.queue.current?.info.title).toBe("Currently Playing");
      expect(player.queue.tracks.map((t) => t.info.title)).toEqual(["A1", "B1", "A2"]);
    });

    it("should automatically maintain FairPlay order upon subsequent single and multiple queue.add calls", () => {
      const player = new Player(createMockManager(), createMockNode(), {
        guildId: "guild-fp-1",
        fairPlay: true,
      });

      // User A adds 2 tracks
      player.queue.add([createTestTrack("A1", "A"), createTestTrack("A2", "A")]);
      expect(player.queue.tracks.map((t) => t.info.title)).toEqual(["A1", "A2"]);

      // User B adds 1 track -> slots into round 0
      player.queue.add(createTestTrack("B1", "B"));
      expect(player.queue.tracks.map((t) => t.info.title)).toEqual(["A1", "B1", "A2"]);

      // User C adds an album of 2 tracks -> slots into round 0 and round 1
      player.queue.add([createTestTrack("C1", "C"), createTestTrack("C2", "C")]);
      expect(player.queue.tracks.map((t) => t.info.title)).toEqual(["A1", "B1", "C1", "A2", "C2"]);
    });

    it("should maintain rotation continuity across playback transitions (next track)", () => {
      const player = new Player(createMockManager(), createMockNode(), {
        guildId: "guild-fp-1",
        fairPlay: true,
      });

      player.queue.add([
        createTestTrack("User A — Track 1", "User A"),
        createTestTrack("User A — Track 2", "User A"),
        createTestTrack("User A — Track 3", "User A"),
        createTestTrack("User B — Track 1", "User B"),
        createTestTrack("User B — Track 2", "User B"),
        createTestTrack("User C — Track 1", "User C"),
      ]);

      // Queue is: A1, B1, C1, A2, B2, A3
      expect(player.queue.tracks.map((t) => t.info.title)).toEqual([
        "User A — Track 1",
        "User B — Track 1",
        "User C — Track 1",
        "User A — Track 2",
        "User B — Track 2",
        "User A — Track 3",
      ]);

      // User A — Track 1 starts playing
      const t1 = player.queue.next();
      expect(t1?.info.title).toBe("User A — Track 1");
      expect(player.queue.current?.info.title).toBe("User A — Track 1");

      // While User A is playing, a new User D adds Track D1
      player.queue.add(createTestTrack("User D — Track 1", "User D"));

      // Upcoming queue must have B1 next, then C1, then D1 in round 0!
      // User A's tracks (A2, A3) stay in future rounds!
      expect(player.queue.tracks.map((t) => t.info.title)).toEqual([
        "User B — Track 1",
        "User C — Track 1",
        "User D — Track 1",
        "User B — Track 2",
        "User A — Track 2",
        "User A — Track 3",
      ]);

      // Advance: User B — Track 1 starts playing
      const t2 = player.queue.next();
      expect(t2?.info.title).toBe("User B — Track 1");

      // In Round 0: User C — Track 1 is next, followed by User A — Track 2, then User D — Track 1
      expect(player.queue.tracks[0]?.info.title).toBe("User C — Track 1");
      expect(player.queue.tracks[1]?.info.title).toBe("User A — Track 2");
      expect(player.queue.tracks[2]?.info.title).toBe("User D — Track 1");
    });

    it("should maintain fair distribution when tracks are removed", () => {
      const player = new Player(createMockManager(), createMockNode(), {
        guildId: "guild-fp-1",
        fairPlay: true,
      });

      player.queue.add([
        createTestTrack("A1", "A"),
        createTestTrack("A2", "A"),
        createTestTrack("B1", "B"),
        createTestTrack("B2", "B"),
      ]);

      // Queue is: A1, B1, A2, B2
      expect(player.queue.tracks.map((t) => t.info.title)).toEqual(["A1", "B1", "A2", "B2"]);

      // Remove B1 (index 1)
      const removed = player.queue.remove(1);
      expect(removed?.info.title).toBe("B1");

      // Queue automatically re-compacts fairly
      expect(player.queue.tracks.map((t) => t.info.title)).toEqual(["A1", "B2", "A2"]);
    });

    it("should resume normal queue behavior when setFairPlay(false) is called", () => {
      const player = new Player(createMockManager(), createMockNode(), {
        guildId: "guild-fp-1",
        fairPlay: true,
      });

      player.queue.add([
        createTestTrack("A1", "A"),
        createTestTrack("A2", "A"),
        createTestTrack("B1", "B"),
      ]);

      expect(player.queue.tracks.map((t) => t.info.title)).toEqual(["A1", "B1", "A2"]);

      // Disable FairPlay
      player.setFairPlay(false);
      expect(player.fairPlay).toBe(false);

      // Existing queue must NOT be modified or cleared
      expect(player.queue.tracks.map((t) => t.info.title)).toEqual(["A1", "B1", "A2"]);

      // Subsequent add must append strictly to the tail (standard FIFO)
      player.queue.add([createTestTrack("A3", "A"), createTestTrack("A4", "A")]);
      expect(player.queue.tracks.map((t) => t.info.title)).toEqual(["A1", "B1", "A2", "A3", "A4"]);
    });

    it("should support one-time execution via reorganizeFairPlay() without enabling persistent mode", () => {
      const player = new Player(createMockManager(), createMockNode(), {
        guildId: "guild-fp-1",
      });

      player.queue.add([
        createTestTrack("A1", "A"),
        createTestTrack("A2", "A"),
        createTestTrack("B1", "B"),
      ]);

      // Run one-time
      player.reorganizeFairPlay();

      expect(player.queue.tracks.map((t) => t.info.title)).toEqual(["A1", "B1", "A2"]);
      expect(player.fairPlay).toBe(false);

      // Subsequent add should NOT auto-reorganize because fairPlay is false
      player.queue.add(createTestTrack("A3", "A"));
      expect(player.queue.tracks.map((t) => t.info.title)).toEqual(["A1", "B1", "A2", "A3"]);
    });

    it("should respect explicit index insertions without overriding manual developer intent", () => {
      const player = new Player(createMockManager(), createMockNode(), {
        guildId: "guild-fp-1",
        fairPlay: true,
      });

      player.queue.add([
        createTestTrack("A1", "A"),
        createTestTrack("A2", "A"),
        createTestTrack("B1", "B"),
      ]);

      // Explicitly insert at index 0 (play next)
      const priorityTrack = createTestTrack("Urgent Track", "Admin");
      player.queue.add(priorityTrack, 0);

      expect(player.queue.tracks[0]?.info.title).toBe("Urgent Track");
    });

    it("should preserve type inference on extended Player classes", () => {
      class CustomFairPlayer extends Player {
        public isFair(): boolean {
          return this.fairPlay;
        }
      }

      const player = new CustomFairPlayer(createMockManager(), createMockNode(), {
        guildId: "guild-fp-custom",
      });

      expectTypeOf(player.setFairPlay).toBeFunction();
      expectTypeOf(player.isFair).toBeFunction();

      const chained = player.setFairPlay(true);
      expectTypeOf(chained).toMatchTypeOf<CustomFairPlayer>();
    });
  });

  describe("Scalability & Performance", () => {
    it("should process large queues (5,000 tracks across 100 requesters) in milliseconds", () => {
      const totalTracks = 5000;
      const totalUsers = 100;
      const largeQueue: ITrack[] = [];

      for (let i = 0; i < totalTracks; i++) {
        const userId = `User_${i % totalUsers}`;
        largeQueue.push(createTestTrack(`Track_${i}`, userId));
      }

      const start = performance.now();
      const result = distributeFairPlay(largeQueue);
      const elapsedMs = performance.now() - start;

      expect(result.length).toBe(totalTracks);
      // Ensure V8 executes this O(N) interleaving in well under 100ms
      expect(elapsedMs).toBeLessThan(100);

      // Verify that the first 100 tracks in result correspond to all 100 unique users
      const first100Users = new Set(result.slice(0, 100).map((t) => defaultGetRequesterId(t)));
      expect(first100Users.size).toBe(100);
    });
  });
});
