import { describe, expect, it, vi } from "vitest";
import { VoiceReceiver, parseVoiceFrame } from "../../src/modules/VoiceReceiver.ts";
import type { INode } from "../../src/typings/contracts.ts";

function buildRelayFrame(
  op: 1 | 2 | 3,
  formatCode: number,
  guildId: string,
  userId: string,
  ssrc: number,
  timestamp: number,
  payload: Buffer,
): Buffer {
  const guildBuf = Buffer.from(guildId, "utf8");
  const userBuf = Buffer.from(userId, "utf8");
  const frame = Buffer.alloc(
    1 + 1 + 1 + guildBuf.length + 1 + userBuf.length + 4 + 4 + payload.length,
  );
  let offset = 0;
  frame.writeUInt8(op, offset++);
  frame.writeUInt8(formatCode, offset++);
  frame.writeUInt8(guildBuf.length, offset++);
  guildBuf.copy(frame, offset);
  offset += guildBuf.length;
  frame.writeUInt8(userBuf.length, offset++);
  userBuf.copy(frame, offset);
  offset += userBuf.length;
  frame.writeUInt32BE(ssrc, offset);
  offset += 4;
  frame.writeUInt32BE(timestamp, offset);
  offset += 4;
  payload.copy(frame, offset);
  return frame;
}

function makeMockNode(isNodeLink = true, clientId: string | null = "bot-123"): INode {
  return {
    identifier: "nl-voice",
    host: "127.0.0.1",
    port: 2333,
    secure: false,
    isNodeLink,
    options: { password: "secret" },
    manager: { clientId } as any,
  } as unknown as INode;
}

describe("VoiceReceiver (NodeLink Native)", () => {
  it("parses binary NodeLink voice frames for opus, ogg, and pcm_s16le", () => {
    const opusBuf = buildRelayFrame(
      3,
      0,
      "guild-1",
      "user-42",
      9001,
      48000,
      Buffer.from([1, 2, 3]),
    );
    const parsedOpus = parseVoiceFrame(opusBuf);
    expect(parsedOpus.op).toBe(3);
    expect(parsedOpus.format).toBe("opus");
    expect(parsedOpus.guildId).toBe("guild-1");
    expect(parsedOpus.userId).toBe("user-42");
    expect(parsedOpus.ssrc).toBe(9001);
    expect(parsedOpus.timestamp).toBe(48000);
    expect(Array.from(parsedOpus.payload)).toEqual([1, 2, 3]);

    const oggBuf = buildRelayFrame(1, 1, "guild-1", "user-42", 9001, 0, Buffer.alloc(0));
    expect(parseVoiceFrame(oggBuf).format).toBe("ogg");
    expect(parseVoiceFrame(oggBuf).op).toBe(1);

    const pcmBuf = buildRelayFrame(
      2,
      2,
      "guild-1",
      "user-42",
      9001,
      100,
      Buffer.from([0xaa, 0xbb]),
    );
    expect(parseVoiceFrame(pcmBuf).format).toBe("pcm_s16le");
    expect(parseVoiceFrame(pcmBuf).op).toBe(2);
  });

  it("throws descriptive RangeError on truncated or malformed frames", () => {
    expect(() => parseVoiceFrame(Buffer.from([1, 0, 5]))).toThrow(RangeError);
    // Unknown opcode
    expect(() =>
      parseVoiceFrame(Buffer.from([9, 0, 1, 65, 1, 66, 0, 0, 0, 1, 0, 0, 0, 2])),
    ).toThrow(RangeError);
    // Declared guildLen exceeding remaining length
    const badGuildLen = Buffer.from([3, 0, 50, 65, 66, 67, 1, 68, 0, 0, 0, 1, 0, 0, 0, 2]);
    expect(() => parseVoiceFrame(badGuildLen)).toThrow(RangeError);
  });

  it("rejects vanilla Lavalink nodes and missing clientId on connect()", () => {
    expect(() => new VoiceReceiver(makeMockNode(false), "guild-1")).toThrow(/NodeLink-native/i);

    const missingIdNode = makeMockNode(true, null);
    const receiver = new VoiceReceiver(missingIdNode, "guild-1");
    expect(() => receiver.connect()).toThrow(/clientId/i);
  });

  it("demultiplexes incoming binary frames into start/data/stop events and per-user Readable streams", () => {
    const receiver = new VoiceReceiver(makeMockNode(true), "guild-1");
    const starts: string[] = [];
    const stops: string[] = [];
    const chunks: Buffer[] = [];
    const userStreamEvents: string[] = [];

    receiver.on("start", (f) => starts.push(f.userId));
    receiver.on("stop", (f) => stops.push(f.userId));
    receiver.on("userStream", (uid, stream) => {
      userStreamEvents.push(uid);
      stream.on("data", (chunk: Buffer) => chunks.push(chunk));
    });

    const ingest = (receiver as any).ingestFrame.bind(receiver);
    ingest(buildRelayFrame(1, 0, "guild-1", "user-77", 1, 0, Buffer.alloc(0)));
    ingest(buildRelayFrame(3, 0, "guild-1", "user-77", 1, 960, Buffer.from([0x10, 0x20, 0x30])));
    ingest(buildRelayFrame(2, 0, "guild-1", "user-77", 1, 1920, Buffer.alloc(0)));

    expect(starts).toEqual(["user-77"]);
    expect(stops).toEqual(["user-77"]);
    expect(userStreamEvents).toEqual(["user-77"]);
    expect(Buffer.concat(chunks)).toEqual(Buffer.from([0x10, 0x20, 0x30]));
  });

  it("creates readable user streams via getUserStream() and closes cleanly", () => {
    const receiver = new VoiceReceiver(makeMockNode(true), "guild-1");
    const stream = receiver.getUserStream("user-99");
    const endSpy = vi.fn();
    stream.on("end", endSpy);
    stream.resume();

    receiver.close();
    expect(receiver.connected).toBe(false);
    expect(stream.writableEnded).toBe(true);
  });
});
