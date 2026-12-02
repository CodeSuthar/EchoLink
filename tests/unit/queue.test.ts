import { describe, expect, it } from "vitest";
import { Queue } from "../../src/structures/Queue.ts";
import { Track } from "../../src/structures/Track.ts";
import type { IPlayer, ITrack } from "../../src/typings/contracts.ts";

describe("Queue Management & Repeat Modes", () => {
  const createMockPlayer = (): IPlayer =>
    ({
      guildId: "123456789",
    }) as unknown as IPlayer;

  const createSampleTrack = (title: string, length = 180000): ITrack =>
    new Track({
      encoded: `encoded_${title}`,
      info: {
        identifier: `id_${title}`,
        isSeekable: true,
        author: "Test Artist",
        length,
        isStream: false,
        position: 0,
        title,
        uri: `https://example.com/${title}`,
        artworkUrl: null,
        isrc: null,
        sourceName: "custom",
      },
      pluginInfo: {},
    });

  it("should add, remove, and calculate queue duration", () => {
    const queue = new Queue(createMockPlayer());
    const t1 = createSampleTrack("Track 1", 100000);
    const t2 = createSampleTrack("Track 2", 200000);

    queue.add([t1, t2]);
    expect(queue.size).toBe(2);
    expect(queue.duration).toBe(300000);

    const removed = queue.remove(0);
    expect(removed?.info.title).toBe("Track 1");
    expect(queue.size).toBe(1);
    expect(queue.duration).toBe(200000);
  });

  it("should enforce duplicate restrictions when allowDuplicates is false", () => {
    const queue = new Queue(createMockPlayer(), { allowDuplicates: false });
    const t1 = createSampleTrack("Track 1");

    queue.add(t1);
    queue.add(t1);

    expect(queue.size).toBe(1);
  });

  it("should advance correctly with repeatMode off", () => {
    const queue = new Queue(createMockPlayer());
    const t1 = createSampleTrack("Track 1");
    const t2 = createSampleTrack("Track 2");

    queue.add([t1, t2]);
    queue.setRepeatMode("off");

    const next1 = queue.next();
    expect(next1?.info.title).toBe("Track 1");
    expect(queue.current?.info.title).toBe("Track 1");
    expect(queue.size).toBe(1);

    const next2 = queue.next();
    expect(next2?.info.title).toBe("Track 2");
    expect(queue.size).toBe(0);

    const next3 = queue.next();
    expect(next3).toBeNull();
  });

  it("should replay current track with repeatMode track", () => {
    const queue = new Queue(createMockPlayer());
    const t1 = createSampleTrack("Track 1");

    queue.add(t1);
    queue.next();
    queue.setRepeatMode("track");

    const replayed = queue.next();
    expect(replayed?.info.title).toBe("Track 1");
  });

  it("should shuffle tracks without losing items", () => {
    const queue = new Queue(createMockPlayer());
    const tracks = Array.from({ length: 20 }, (_, i) => createSampleTrack(`Track ${i}`));
    queue.add(tracks);

    queue.shuffle();
    expect(queue.size).toBe(20);
    expect(tracks.every((t) => queue.tracks.some((q) => q.encoded === t.encoded))).toBe(true);
  });

  it("should support insert, unshift, shift, pop, get, has, first, and last", () => {
    const queue = new Queue(createMockPlayer());
    const t1 = createSampleTrack("Track 1");
    const t2 = createSampleTrack("Track 2");
    const t3 = createSampleTrack("Track 3");
    const t4 = createSampleTrack("Track 4");
    const t5 = createSampleTrack("Track 5");

    queue.add([t2, t3]);
    expect(queue.size).toBe(2);
    expect(queue.first?.info.title).toBe("Track 2");
    expect(queue.last?.info.title).toBe("Track 3");

    // insert(0, track) -> should be first
    queue.insert(0, t1);
    expect(queue.size).toBe(3);
    expect(queue.first?.info.title).toBe("Track 1");
    expect(queue.get(0)?.info.title).toBe("Track 1");
    expect(queue.get(1)?.info.title).toBe("Track 2");

    // unshift(track)
    queue.unshift(t4);
    expect(queue.first?.info.title).toBe("Track 4");
    expect(queue.size).toBe(4);

    // polymorphic insert(track, index)
    queue.insert(t5, 2);
    expect(queue.get(2)?.info.title).toBe("Track 5");
    expect(queue.has(t5)).toBe(true);

    // shift()
    const shifted = queue.shift();
    expect(shifted?.info.title).toBe("Track 4");

    // pop()
    const popped = queue.pop();
    expect(popped?.info.title).toBe("Track 3");

    // splice()
    const spliced = queue.splice(0, 1);
    expect(spliced.length).toBe(1);
    expect(spliced[0]?.info.title).toBe("Track 1");
  });

  it("should provide .all, move, removeDuplicates, find, and sort methods", () => {
    const queue = new Queue(createMockPlayer());
    const tA = createSampleTrack("Alpha", 1000);
    const tB = createSampleTrack("Beta", 3000);
    const tC = createSampleTrack("Charlie", 2000);

    queue.add([tA, tB, tC]);
    expect(queue.all).toEqual([tA, tB, tC]);

    // move
    queue.move(0, 2);
    expect(queue.tracks.map((t) => t.info.title)).toEqual(["Beta", "Charlie", "Alpha"]);

    // find by title substring or predicate
    const found = queue.find("alph");
    expect(found?.info.title).toBe("Alpha");
    const foundPred = queue.find((t) => t.info.length === 3000);
    expect(foundPred?.info.title).toBe("Beta");

    // sorting
    queue.sortByTitle();
    expect(queue.tracks.map((t) => t.info.title)).toEqual(["Alpha", "Beta", "Charlie"]);

    queue.sortByDuration();
    expect(queue.tracks.map((t) => t.info.title)).toEqual(["Alpha", "Charlie", "Beta"]);

    // duplicates
    queue.add(tA);
    expect(queue.size).toBe(4);
    const hasDups = queue.removeDuplicates();
    expect(hasDups).toBe(true);
    expect(queue.size).toBe(3);
  });

  it("should emit queueAdd and queueRemove events on player.manager", () => {
    const emitted: Array<{ event: string; args: any[] }> = [];
    const mockManager = {
      emit: (event: string, ...args: any[]) => emitted.push({ event, args }),
    };
    const player = {
      guildId: "123",
      manager: mockManager,
    } as unknown as IPlayer;

    const queue = new Queue(player);
    const t1 = createSampleTrack("Song 1");
    const t2 = createSampleTrack("Song 2");

    queue.add(t1);
    expect(emitted.some((e) => e.event === "queueAdd")).toBe(true);

    // remove by track instance
    queue.add(t2);
    queue.remove(t1);
    expect(emitted.some((e) => e.event === "queueRemove")).toBe(true);

    // clear emits queueRemove
    queue.clear();
    expect(emitted.filter((e) => e.event === "queueRemove").length).toBeGreaterThanOrEqual(2);
  });
});
