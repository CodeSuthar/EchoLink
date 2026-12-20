/**
 * EchoLink - Binary Track Codec
 *
 * Implements Lavalink v4 / NodeLink binary track serialization (versions 1, 2, and 3)
 * with explicit bounds checking.
 */

import type { ITrack, ITrackInfo } from "../typings/contracts.ts";

const FLAG_VERSIONED = 0x40000000; // bit 30 indicates explicit version byte follows

class BinaryTrackReader {
  private readonly buf: Buffer;
  private cursor = 0;

  constructor(base64: string) {
    this.buf = Buffer.from(base64, "base64");
  }

  private assertAvailable(bytes: number): void {
    if (this.cursor + bytes > this.buf.length) {
      throw new RangeError(
        `EchoLink Codec: Truncated track payload at offset ${this.cursor}; needed ${bytes} bytes out of ${this.buf.length}.`,
      );
    }
  }

  public readUInt8(): number {
    this.assertAvailable(1);
    const val = this.buf.readUInt8(this.cursor);
    this.cursor += 1;
    return val;
  }

  public readBoolean(): boolean {
    return this.readUInt8() !== 0;
  }

  public readUInt16BE(): number {
    this.assertAvailable(2);
    const val = this.buf.readUInt16BE(this.cursor);
    this.cursor += 2;
    return val;
  }

  public readInt32BE(): number {
    this.assertAvailable(4);
    const val = this.buf.readInt32BE(this.cursor);
    this.cursor += 4;
    return val;
  }

  public readInt64AsNumber(): number {
    this.assertAvailable(8);
    const val = this.buf.readBigInt64BE(this.cursor);
    this.cursor += 8;
    return Number(val);
  }

  public readUTF(): string {
    const byteLength = this.readUInt16BE();
    this.assertAvailable(byteLength);
    const text = this.buf.toString("utf8", this.cursor, this.cursor + byteLength);
    this.cursor += byteLength;
    return text;
  }
}

class BinaryTrackWriter {
  private readonly parts: Buffer[] = [];

  public writeUInt8(value: number): void {
    this.parts.push(Buffer.from([value & 0xff]));
  }

  public writeBoolean(flag: boolean): void {
    this.writeUInt8(flag ? 1 : 0);
  }

  public writeUInt16BE(value: number): void {
    const buf = Buffer.allocUnsafe(2);
    buf.writeUInt16BE(value & 0xffff, 0);
    this.parts.push(buf);
  }

  public writeInt32BE(value: number): void {
    const buf = Buffer.allocUnsafe(4);
    buf.writeInt32BE(value | 0, 0);
    this.parts.push(buf);
  }

  public writeInt64BE(value: number): void {
    const buf = Buffer.allocUnsafe(8);
    const normalized = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
    buf.writeBigInt64BE(BigInt(normalized), 0);
    this.parts.push(buf);
  }

  public writeUTF(value: string): void {
    const utf = Buffer.from(value, "utf8");
    this.writeUInt16BE(utf.length);
    this.parts.push(utf);
  }

  public writeOptionalUTF(value: string | null | undefined): void {
    if (value) {
      this.writeBoolean(true);
      this.writeUTF(value);
    } else {
      this.writeBoolean(false);
    }
  }

  public toBase64(): string {
    return Buffer.concat(this.parts).toString("base64");
  }
}

/**
 * Decodes a base64-encoded Lavalink/NodeLink track payload into an `ITrack` structure.
 */
export function decodeTrack(encoded: string): ITrack {
  if (!encoded || typeof encoded !== "string") {
    throw new TypeError("EchoLink Codec: decodeTrack expects a non-empty base64 string.");
  }

  const reader = new BinaryTrackReader(encoded);
  const header = reader.readInt32BE();
  const hasVersion = ((header & 0xc0000000) >>> 30) & 1;
  const version = hasVersion === 1 ? reader.readUInt8() : 1;

  const title = reader.readUTF();
  const author = reader.readUTF();
  const length = reader.readInt64AsNumber();
  const identifier = reader.readUTF();
  const isStream = reader.readBoolean();
  const uri = version >= 2 && reader.readBoolean() ? reader.readUTF() : null;
  const artworkUrl = version >= 3 && reader.readBoolean() ? reader.readUTF() : null;
  const isrc = version >= 3 && reader.readBoolean() ? reader.readUTF() : null;
  const sourceName = reader.readUTF();
  const position = reader.readInt64AsNumber();

  const info: ITrackInfo = {
    title,
    author,
    length,
    identifier,
    isSeekable: !isStream,
    isStream,
    uri,
    artworkUrl,
    isrc,
    sourceName,
    position,
  };

  return {
    encoded,
    info,
    pluginInfo: {},
    userData: {},
  };
}

/**
 * Encodes track metadata into a base64 version-3 Lavaplayer/NodeLink binary string.
 */
export function encodeTrack(track: Partial<ITrackInfo>): string {
  if (!track || typeof track !== "object") {
    throw new TypeError("EchoLink Codec: encodeTrack expects a track info object.");
  }

  const writer = new BinaryTrackWriter();
  writer.writeInt32BE(FLAG_VERSIONED);
  writer.writeUInt8(3);

  writer.writeUTF(track.title ?? "");
  writer.writeUTF(track.author ?? "");
  writer.writeInt64BE(track.length ?? 0);
  writer.writeUTF(track.identifier ?? "");
  writer.writeBoolean(Boolean(track.isStream));
  writer.writeOptionalUTF(track.uri);
  writer.writeOptionalUTF(track.artworkUrl);
  writer.writeOptionalUTF(track.isrc);
  writer.writeUTF(track.sourceName ?? "unknown");
  writer.writeInt64BE(track.position ?? 0);

  return writer.toBase64();
}
