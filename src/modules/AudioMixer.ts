/**
 * EchoLink - Audio Mixer Controller (NodeLink Native)
 *
 * Manages concurrent audio mix layers overlaid onto a guild player's primary stream
 * using NodeLink's `/v4/sessions/:sessionId/players/:guildId/mix` endpoints.
 */

import type { IPlayer, ITrack } from "../typings/contracts.ts";
import type { MixLayer } from "../typings/protocol.ts";

export interface AddMixOptions {
  /** Normalized mix volume in the `[0, 1]` range (defaults to NodeLink server config). */
  volume?: number;
  /** Optional custom metadata attached to the mix track payload. */
  userData?: Record<string, unknown>;
}

function resolveEncoded(track: ITrack | string): string {
  if (typeof track === "string") {
    const trimmed = track.trim();
    if (!trimmed) {
      throw new TypeError("EchoLink AudioMixer: Encoded track string must not be empty.");
    }
    return trimmed;
  }
  if (
    track &&
    typeof track === "object" &&
    typeof track.encoded === "string" &&
    track.encoded.trim()
  ) {
    return track.encoded.trim();
  }
  throw new TypeError(
    "EchoLink AudioMixer: Expected an encoded track string or ITrack with `.encoded`.",
  );
}

function validateMixVolume(volume: number): number {
  if (typeof volume !== "number" || !Number.isFinite(volume) || volume < 0 || volume > 1) {
    throw new RangeError(
      `EchoLink AudioMixer: Mix volume must be a finite number between 0.0 and 1.0 (received ${volume}).`,
    );
  }
  return volume;
}

export class AudioMixer {
  private readonly player: IPlayer;

  constructor(player: IPlayer) {
    this.player = player;
  }

  private assertReady(): {
    sessionId: string;
    rest: {
      createMix: (s: string, g: string, p: unknown) => Promise<{ data: MixLayer }>;
      getMixes: (s: string, g: string) => Promise<{ data: { mixes: MixLayer[] } }>;
      updateMixVolume: (s: string, g: string, m: string, v: number) => Promise<unknown>;
      removeMix: (s: string, g: string, m: string) => Promise<unknown>;
    };
  } {
    if (!this.player.node?.isNodeLink) {
      throw new Error(
        `EchoLink AudioMixer [${this.player.guildId}]: Audio mixing is a NodeLink-native feature unsupported by vanilla Lavalink.`,
      );
    }
    if (!this.player.node.sessionId) {
      throw new Error(
        `EchoLink AudioMixer [${this.player.guildId}]: Node [${this.player.node.identifier}] has no active session.`,
      );
    }
    const rest = (this.player.node as unknown as { rest?: unknown }).rest as any;
    return {
      sessionId: this.player.node.sessionId,
      rest,
    };
  }

  /**
   * Adds and starts playing a new mix layer over the player's audio stream.
   */
  public async add(track: ITrack | string, options: AddMixOptions = {}): Promise<MixLayer> {
    const { sessionId, rest } = this.assertReady();
    const encoded = resolveEncoded(track);

    const payload: {
      track: { encoded: string; userData?: Record<string, unknown> };
      volume?: number;
    } = {
      track: { encoded },
    };

    if (options.userData && typeof options.userData === "object") {
      payload.track.userData = options.userData;
    }
    if (options.volume !== undefined) {
      payload.volume = validateMixVolume(options.volume);
    }

    const res = await rest.createMix(sessionId, this.player.guildId, payload);
    return res.data;
  }

  /**
   * Retrieves all active mix layers on this player.
   */
  public async list(): Promise<MixLayer[]> {
    const { sessionId, rest } = this.assertReady();
    const res = await rest.getMixes(sessionId, this.player.guildId);
    return Array.isArray(res.data?.mixes) ? res.data.mixes : [];
  }

  /**
   * Updates the volume (`0.0` - `1.0`) of an active mix layer.
   */
  public async setVolume(mixId: string, volume: number): Promise<void> {
    if (!mixId || typeof mixId !== "string") {
      throw new TypeError("EchoLink AudioMixer: mixId must be a non-empty string.");
    }
    const validated = validateMixVolume(volume);
    const { sessionId, rest } = this.assertReady();
    await rest.updateMixVolume(sessionId, this.player.guildId, mixId, validated);
  }

  /**
   * Stops and removes a single mix layer by its ID.
   */
  public async remove(mixId: string): Promise<void> {
    if (!mixId || typeof mixId !== "string") {
      throw new TypeError("EchoLink AudioMixer: mixId must be a non-empty string.");
    }
    const { sessionId, rest } = this.assertReady();
    await rest.removeMix(sessionId, this.player.guildId, mixId);
  }

  /**
   * Convenience helper to stop and remove all currently active mix layers.
   */
  public async clear(): Promise<number> {
    const layers = await this.list();
    if (layers.length === 0) return 0;
    await Promise.allSettled(layers.map((layer) => this.remove(layer.id)));
    return layers.length;
  }
}
