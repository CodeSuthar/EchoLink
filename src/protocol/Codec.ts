/**
 * EchoLink - Binary Track Codec
 *
 * Implements strict binary decoding and encoding for audio tracks
 * conforming to Lavalink v4 and NodeLink specifications (versions 1, 2, and 3).
 */

import type { ITrack, ITrackInfo } from "../typings/contracts.ts";

/** Decodes a base64-encoded track into a full ITrack object */
export function decodeTrack(encoded: string): ITrack {
  if (!encoded || typeof encoded !== "string") {
    throw new TypeError("EchoLink: decodeTrack expects a non-empty base64 string.");
  }

  const buffer = Buffer.from(encoded, "base64");
  let offset = 0;

  const ensureBytes = (bytes: number): void => {
    if (offset + bytes > buffer.length) {
      throw new RangeError(
        `EchoLink: Unexpected end of track buffer. Required ${bytes} bytes at offset ${offset}, total ${buffer.length}.`,
      );
    }
  };

  const read = {
    byte: (): number => {
      ensureBytes(1);
      const val = buffer[offset];
      if (val === undefined) {
        throw new RangeError(`EchoLink: Byte out of bounds at offset ${offset}`);
      }
      offset += 1;
      return val;
    },
    ushort: (): number => {
      ensureBytes(2);
      const value = buffer.readUInt16BE(offset);
      offset += 2;
      return value;
    },
    int: (): number => {
      ensureBytes(4);
      const value = buffer.readInt32BE(offset);
      offset += 4;
      return value;
    },
    long: (): number => {
      ensureBytes(8);
      const value = Number(buffer.readBigInt64BE(offset));
      offset += 8;
      return value;
    },
    utf: (): string => {
      const length = read.ushort();
      ensureBytes(length);
      const value = buffer.toString("utf8", offset, offset + length);
      offset += length;
      return value;
    },
  };

  const firstInt = read.int();
  const isVersioned = ((firstInt & 0xc0000000) >> 30) & 1;
  const version = isVersioned ? read.byte() : 1;

  const title = read.utf();
  const author = read.utf();
  const length = read.long();
  const identifier = read.utf();
  const isStream = Boolean(read.byte());
  const uri = version >= 2 && read.byte() ? read.utf() : null;
  const artworkUrl = version >= 3 && read.byte() ? read.utf() : null;
  const isrc = version >= 3 && read.byte() ? read.utf() : null;
  const sourceName = read.utf();
  const position = read.long();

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

/** Encodes track information into a base64 binary string using version 3 specification */
export function encodeTrack(track: Partial<ITrackInfo>): string {
  if (!track || typeof track !== "object") {
    throw new TypeError("EchoLink: encodeTrack expects a track information object.");
  }

  const chunks: Buffer[] = [];

  const write = {
    byte: (value: number) => chunks.push(Buffer.from([value & 0xff])),
    ushort: (value: number) => {
      const buf = Buffer.allocUnsafe(2);
      buf.writeUInt16BE(value & 0xffff, 0);
      chunks.push(buf);
    },
    int: (value: number) => {
      const buf = Buffer.allocUnsafe(4);
      buf.writeInt32BE(value, 0);
      chunks.push(buf);
    },
    long: (value: number) => {
      const buf = Buffer.allocUnsafe(8);
      buf.writeBigInt64BE(BigInt(Math.max(0, Math.floor(value || 0))), 0);
      chunks.push(buf);
    },
    utf: (value: string) => {
      const strBuf = Buffer.from(value || "", "utf8");
      write.ushort(strBuf.length);
      chunks.push(strBuf);
    },
  };

  // Flag as versioned with bit 30
  write.int(1 << 30);
  // Write version 3
  write.byte(3);

  write.utf(track.title || "");
  write.utf(track.author || "");
  write.long(track.length || 0);
  write.utf(track.identifier || "");
  write.byte(track.isStream ? 1 : 0);

  // Version 2 field: uri
  if (track.uri) {
    write.byte(1);
    write.utf(track.uri);
  } else {
    write.byte(0);
  }

  // Version 3 fields: artworkUrl, isrc
  if (track.artworkUrl) {
    write.byte(1);
    write.utf(track.artworkUrl);
  } else {
    write.byte(0);
  }

  if (track.isrc) {
    write.byte(1);
    write.utf(track.isrc);
  } else {
    write.byte(0);
  }

  write.utf(track.sourceName || "unknown");
  write.long(track.position || 0);

  return Buffer.concat(chunks).toString("base64");
}
