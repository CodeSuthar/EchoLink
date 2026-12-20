/**
 * EchoLink - Queue Manager
 *
 * Provides queue management for player tracks, repeat modes (off, track, queue),
 * history tracking, and optional external store synchronization.
 */

import type { IPlayer, IQueue, ITrack } from "../typings/contracts.ts";
import type { QueueOptions } from "../typings/options.ts";

export type RepeatMode = "off" | "track" | "queue";

export interface QueueStore {
  get(guildId: string): Promise<ITrack[] | null>;
  set(guildId: string, tracks: ITrack[]): Promise<void>;
  delete(guildId: string): Promise<void>;
}

export class DefaultMemoryQueueStore implements QueueStore {
  private readonly store = new Map<string, ITrack[]>();

  public async get(guildId: string): Promise<ITrack[] | null> {
    return this.store.get(guildId) ?? null;
  }

  public async set(guildId: string, tracks: ITrack[]): Promise<void> {
    this.store.set(guildId, [...tracks]);
  }

  public async delete(guildId: string): Promise<void> {
    this.store.delete(guildId);
  }
}

export class Queue<TPlayer extends IPlayer = IPlayer> implements IQueue {
  public tracks: ITrack[] = [];
  public current: ITrack | null = null;
  public previous: ITrack[] = [];
  public repeatMode: RepeatMode = "off";

  public readonly player: TPlayer;
  private readonly options: QueueOptions;
  private readonly store: QueueStore;

  constructor(
    player: IPlayer,
    options: QueueOptions = {},
    store: QueueStore = new DefaultMemoryQueueStore(),
  ) {
    this.player = player as TPlayer;
    this.options = options;
    this.store = store;
  }

  /** Returns all upcoming tracks as an array */
  public get all(): ITrack[] {
    return [...this.tracks];
  }

  /** The number of upcoming tracks in the queue */
  public get size(): number {
    return this.tracks.length;
  }

  /** Returns true if there are no upcoming tracks in the queue */
  public get isEmpty(): boolean {
    return this.tracks.length === 0;
  }

  /** Returns the first upcoming track in the queue */
  public get first(): ITrack | undefined {
    return this.tracks[0];
  }

  /** Returns the last upcoming track in the queue */
  public get last(): ITrack | undefined {
    return this.tracks[this.tracks.length - 1];
  }

  /** Total duration of all upcoming tracks in milliseconds */
  public get duration(): number {
    return this.tracks.reduce((acc, cur) => acc + (cur.info?.length || 0), 0);
  }

  /** Remaining duration including current track remaining time */
  public get remainingDuration(): number {
    const queueDur = this.duration;
    const currentRemaining = this.current
      ? Math.max(0, (this.current.info?.length || 0) - this.player.position)
      : 0;
    return queueDur + currentRemaining;
  }

  /** Adds one or more tracks to the queue */
  public add(track: ITrack | ITrack[], index?: number): void {
    const toAdd = Array.isArray(track) ? track : [track];
    const maxSize = this.options.maxSize ?? 5000;
    const allowDuplicates = this.options.allowDuplicates ?? true;
    let targetIndex = index;
    const addedTracks: ITrack[] = [];

    for (const t of toAdd) {
      if (!t) continue;
      if (this.tracks.length >= maxSize) break;

      if (!allowDuplicates && this.tracks.some((existing) => existing.encoded === t.encoded)) {
        continue;
      }

      if (
        typeof targetIndex === "number" &&
        targetIndex >= 0 &&
        targetIndex <= this.tracks.length
      ) {
        this.tracks.splice(targetIndex, 0, t);
        targetIndex++;
      } else {
        this.tracks.push(t);
      }
      addedTracks.push(t);
    }

    if (
      index === undefined &&
      (this.player as any)?.fairPlay &&
      typeof (this.player as any).reorganizeFairPlay === "function"
    ) {
      (this.player as any).reorganizeFairPlay();
    } else {
      this.syncStore();
    }

    if (addedTracks.length > 0) {
      (this.player?.manager as any)?.emit?.(
        "queueAdd",
        this.player,
        Array.isArray(track) ? addedTracks : addedTracks[0],
      );
    }
  }

  /**
   * Inserts one or more tracks at a specific index in the queue.
   * Supports both (index, track) and (track, index) signatures.
   */
  public insert(
    indexOrTrack: number | ITrack | ITrack[],
    trackOrIndex?: ITrack | ITrack[] | number,
  ): void {
    if (typeof indexOrTrack === "number") {
      this.add(trackOrIndex as ITrack | ITrack[], indexOrTrack);
    } else {
      this.add(indexOrTrack, typeof trackOrIndex === "number" ? trackOrIndex : 0);
    }
  }

  /** Adds one or more tracks to the beginning of the queue */
  public unshift(...tracks: (ITrack | ITrack[])[]): void {
    const flat = tracks.flat();
    this.add(flat as ITrack[], 0);
  }

  /** Removes and returns the first track from the queue */
  public shift(): ITrack | undefined {
    return this.remove(0);
  }

  /** Removes and returns the last track from the queue */
  public pop(): ITrack | undefined {
    return this.remove(this.tracks.length - 1);
  }

  /** Returns the track at a given position in the queue */
  public get(index: number): ITrack | undefined {
    return this.tracks[index];
  }

  /** Checks if a specific track exists in the upcoming queue */
  public has(track: ITrack): boolean {
    return this.tracks.some((t) => t.encoded === track.encoded);
  }

  /** Removes and/or inserts tracks in place at a given index */
  public splice(start: number, deleteCount = 0, ...items: ITrack[]): ITrack[] {
    const removed = this.tracks.splice(start, deleteCount, ...items);
    this.syncStore();
    if (removed.length > 0) {
      (this.player?.manager as any)?.emit?.("queueRemove", this.player, removed);
    }
    return removed;
  }

  /** Removes a track from the queue by index or by track instance */
  public remove(indexOrTrack: number | ITrack): ITrack | undefined {
    let index: number;
    if (typeof indexOrTrack === "number") {
      index = indexOrTrack;
    } else {
      index = this.tracks.findIndex(
        (t) => t.encoded === indexOrTrack.encoded || t === indexOrTrack,
      );
    }

    if (index < 0 || index >= this.tracks.length) return undefined;
    const [removed] = this.tracks.splice(index, 1);
    if (
      (this.player as any)?.fairPlay &&
      typeof (this.player as any).reorganizeFairPlay === "function"
    ) {
      (this.player as any).reorganizeFairPlay();
    } else {
      this.syncStore();
    }

    if (removed) {
      (this.player?.manager as any)?.emit?.("queueRemove", this.player, removed);
    }
    return removed;
  }

  /** Clears all upcoming tracks from the queue */
  public clear(): void {
    const oldTracks = [...this.tracks];
    this.tracks = [];
    if (Array.isArray((this.player as any)?.requesterRotation)) {
      (this.player as any).requesterRotation = [];
    }
    this.syncStore();
    if (oldTracks.length > 0) {
      (this.player?.manager as any)?.emit?.("queueRemove", this.player, oldTracks);
    }
  }

  /** Moves a track from one index position to another */
  public move(from: number, to: number): boolean {
    if (
      from < 0 ||
      to < 0 ||
      from >= this.tracks.length ||
      to >= this.tracks.length ||
      from === to
    ) {
      return false;
    }
    const [track] = this.tracks.splice(from, 1);
    if (!track) return false;
    this.tracks.splice(to, 0, track);
    this.syncStore();
    return true;
  }

  /** Removes all duplicate tracks from the upcoming queue */
  public removeDuplicates(): boolean {
    if (this.tracks.length < 2) return false;
    const unique: ITrack[] = [];
    const seen = new Set<string>();
    const removed: ITrack[] = [];

    for (const t of this.tracks) {
      if (!seen.has(t.encoded)) {
        unique.push(t);
        seen.add(t.encoded);
      } else {
        removed.push(t);
      }
    }

    if (removed.length === 0) return false;
    this.tracks = unique;
    this.syncStore();
    (this.player?.manager as any)?.emit?.("queueRemove", this.player, removed);
    return true;
  }

  /** Finds a track matching a query string or custom predicate */
  public find(predicateOrQuery: string | ((track: ITrack) => boolean)): ITrack | undefined {
    if (typeof predicateOrQuery === "function") {
      return this.tracks.find(predicateOrQuery);
    }
    const lower = predicateOrQuery.toLowerCase();
    return this.tracks.find(
      (t) =>
        t.info?.identifier === predicateOrQuery ||
        t.info?.title?.toLowerCase().includes(lower) ||
        t.info?.author?.toLowerCase().includes(lower),
    );
  }

  /** Shuffles a slice of the queue between start and end indexes */
  public shuffleRange(start: number, end: number): void {
    if (start < 0 || end >= this.tracks.length || start >= end) return;
    const chunk = this.tracks.slice(start, end + 1);
    for (let i = chunk.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const current = chunk[i];
      const target = chunk[j];
      if (current !== undefined && target !== undefined) {
        chunk[i] = target;
        chunk[j] = current;
      }
    }
    this.tracks.splice(start, chunk.length, ...chunk);
    this.syncStore();
  }

  /** Sorts the queue alphabetically by track title */
  public sortByTitle(): this {
    if (this.tracks.length < 2) return this;
    this.tracks.sort((a, b) => (a.info?.title || "").localeCompare(b.info?.title || ""));
    this.syncStore();
    return this;
  }

  /** Sorts the queue alphabetically by track author */
  public sortByAuthor(): this {
    if (this.tracks.length < 2) return this;
    this.tracks.sort((a, b) => (a.info?.author || "").localeCompare(b.info?.author || ""));
    this.syncStore();
    return this;
  }

  /** Sorts the queue ascending by track duration */
  public sortByDuration(): this {
    if (this.tracks.length < 2) return this;
    this.tracks.sort((a, b) => (a.info?.length || 0) - (b.info?.length || 0));
    this.syncStore();
    return this;
  }

  /** Randomly shuffles the upcoming tracks in the queue */
  public shuffle(): void {
    for (let i = this.tracks.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const current = this.tracks[i];
      const target = this.tracks[j];
      if (current !== undefined && target !== undefined) {
        this.tracks[i] = target;
        this.tracks[j] = current;
      }
    }
    this.syncStore();
  }

  /** Advances the queue to the next track based on current repeat mode */
  public next(): ITrack | null {
    if (this.repeatMode === "track" && this.current) {
      return this.current;
    }

    if (this.current) {
      this.previous.unshift(this.current);
      if (this.previous.length > 50) this.previous.pop();

      if (this.repeatMode === "queue") {
        this.tracks.push(this.current);
      }
    }

    this.current = this.tracks.shift() ?? null;

    if (
      this.current &&
      (this.player as any)?.fairPlay &&
      typeof (this.player as any).onTrackTransitionFairPlay === "function"
    ) {
      (this.player as any).onTrackTransitionFairPlay(this.current);
    } else {
      this.syncStore();
    }

    return this.current;
  }

  /** Sets repeat mode ("off", "track", "queue") */
  public setRepeatMode(mode: RepeatMode): this {
    this.repeatMode = mode;
    (this.player as any)?._onQueueChanged?.();
    return this;
  }

  private syncStore(): void {
    this.store.set(this.player.guildId, this.tracks).catch(() => {});
    (this.player as any)?._onQueueChanged?.();
  }
}
