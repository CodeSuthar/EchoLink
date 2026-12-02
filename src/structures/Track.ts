/**
 * EchoLink - Track & UnresolvedTrack
 *
 * Strongly typed representations of audio tracks with convenience accessors,
 * user-data attachment, and resolution capabilities for client-replicated sources.
 */

import { encodeTrack } from "../protocol/Codec.ts";
import type { ITrack, ITrackInfo } from "../typings/contracts.ts";

export class Track implements ITrack {
  public encoded: string;
  public info: ITrackInfo;
  public pluginInfo: Record<string, unknown>;
  public userData: Record<string, unknown>;
  private _position?: number;

  constructor(data: ITrack) {
    this.encoded = data.encoded;
    this.info = data.info;
    this.pluginInfo = data.pluginInfo ?? {};
    this.userData = data.userData ?? {};
  }

  public get title(): string {
    return this.info.title;
  }

  public get author(): string {
    return this.info.author;
  }

  public get length(): number {
    return this.info.length;
  }

  public get duration(): number {
    return this.info.length;
  }

  public get identifier(): string {
    return this.info.identifier;
  }

  public get isSeekable(): boolean {
    return this.info.isSeekable;
  }

  public get isStream(): boolean {
    return this.info.isStream;
  }

  public get uri(): string | null {
    return this.info.uri;
  }

  public get artworkUrl(): string | null {
    return this.info.artworkUrl;
  }

  public get isrc(): string | null {
    return this.info.isrc;
  }

  public get sourceName(): string {
    return this.info.sourceName;
  }

  public get position(): number {
    return this._position ?? this.info.position ?? 0;
  }

  public set position(pos: number) {
    this._position = pos;
  }

  public setPosition(pos: number): this {
    this._position = pos;
    return this;
  }

  /** Attaches custom user data to the track */
  public setUserData(data: Record<string, unknown>): this {
    this.userData = { ...this.userData, ...data };
    return this;
  }

  /** The user or entity that requested this track */
  public get requester(): unknown {
    return this.userData?.requester;
  }

  public set requester(value: unknown) {
    if (!this.userData) this.userData = {};
    this.userData.requester = value;
  }

  /** Serializes track data to JSON */
  public toJSON(): Record<string, unknown> {
    return {
      encoded: this.encoded,
      info: this.info,
      pluginInfo: this.pluginInfo || {},
      userData: this.userData || {},
    };
  }

  /** Clones this track instance */
  public clone(): Track {
    const cloned = new Track({
      encoded: this.encoded,
      info: { ...this.info },
      pluginInfo: { ...this.pluginInfo },
      userData: { ...this.userData },
    });
    if (this._position !== undefined) {
      cloned.position = this._position;
    }
    return cloned;
  }
}

export class UnresolvedTrack extends Track {
  public isUnresolved = true;

  constructor(info: Partial<ITrackInfo>, userData: Record<string, unknown> = {}) {
    const defaultInfo: ITrackInfo = {
      identifier: info.identifier ?? "",
      isSeekable: true,
      author: info.author ?? "Unknown Artist",
      length: info.length ?? 0,
      isStream: false,
      position: 0,
      title: info.title ?? "Unknown Title",
      uri: info.uri ?? null,
      artworkUrl: info.artworkUrl ?? null,
      isrc: info.isrc ?? null,
      sourceName: info.sourceName ?? "unresolved",
    };

    const encoded = encodeTrack(defaultInfo);
    super({
      encoded,
      info: defaultInfo,
      pluginInfo: {},
      userData,
    });
  }

  /** Resolves this unresolved track to a fully playable Track using the provided resolver */
  public async resolve(
    resolver:
      | ((query: string) => Promise<ITrack | null>)
      | { search: (query: string) => Promise<{ firstTrack: ITrack | null }> },
  ): Promise<Track | null> {
    const query = this.isrc ? `"${this.isrc}"` : `${this.title} ${this.author}`;
    let resolved: ITrack | null = null;

    if (typeof resolver === "function") {
      resolved = await resolver(query);
    } else if (resolver && typeof resolver.search === "function") {
      const searchRes = await resolver.search(query);
      resolved = searchRes?.firstTrack ?? null;
    }

    if (!resolved) return null;

    // Preserve original metadata (artwork, isrc, uri) if resolved track lacks them
    return new Track({
      encoded: resolved.encoded,
      info: {
        ...resolved.info,
        artworkUrl: resolved.info.artworkUrl || this.artworkUrl,
        isrc: resolved.info.isrc || this.isrc,
        uri: resolved.info.uri || this.uri,
      },
      pluginInfo: resolved.pluginInfo,
      userData: this.userData,
    });
  }
}
