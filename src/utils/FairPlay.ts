/**
 * EchoLink - FairPlay Distribution Engine
 *
 * Provides fair queue distribution among different track requesters,
 * preventing any single requester from dominating playback while strictly
 * preserving the relative arrival order of each requester's tracks.
 *
 * Supports persistent, stateful rotation tracking across playback transitions
 * and dynamically incoming requester additions.
 */

import type { ITrack } from "../typings/contracts.ts";
import type { FairPlayOptions } from "../typings/options.ts";

export type { FairPlayOptions };

export interface FairPlayContext {
  /** The requester ID of the currently playing track, if any */
  currentRequesterId?: string | null;
  /** Active continuous rotation list of requesters across playback transitions */
  requesterRotation?: string[];
  /** Custom function to extract requester identifier */
  getRequesterId?: (track: ITrack) => string;
  /** Fallback requester identifier for unassigned tracks (default: "anonymous") */
  fallbackRequesterId?: string;
}

/**
 * Extracts a unique string identifier representing the requester of an audio track.
 * Supports Discord User/Member objects, string IDs, numbers, and custom metadata.
 */
export function defaultGetRequesterId(track: ITrack, fallbackRequesterId = "anonymous"): string {
  if (!track) return fallbackRequesterId;

  const req = track.userData?.requester ?? (track as any).requester;
  if (req === null || req === undefined) {
    return fallbackRequesterId;
  }

  if (typeof req === "string" || typeof req === "number" || typeof req === "bigint") {
    const trimmed = String(req).trim();
    return trimmed.length > 0 ? trimmed : fallbackRequesterId;
  }

  if (typeof req === "object") {
    // Discord User / Member / Custom object structures
    if ("id" in req && req.id) {
      return String(req.id);
    }
    if ("userId" in req && req.userId) {
      return String(req.userId);
    }
    if (
      "user" in req &&
      req.user &&
      typeof req.user === "object" &&
      "id" in req.user &&
      req.user.id
    ) {
      return String(req.user.id);
    }
    if ("username" in req && req.username) {
      return String(req.username);
    }
    if ("tag" in req && req.tag) {
      return String(req.tag);
    }
  }

  return fallbackRequesterId;
}

interface QueuedTrackEntry {
  track: ITrack;
  round: number;
  requesterIndex: number;
  originalIndex: number;
}

/**
 * Re-orders a list of queued tracks into a persistent, round-robin FairPlay sequence across all requesters.
 *
 * Maintains fairness across playback transitions and subsequent queue additions by taking into
 * account the currently playing requester and the established requester rotation.
 */
export function distributeFairPlay(
  tracks: ITrack[],
  contextOrResolver?: FairPlayContext | ((track: ITrack) => string),
): ITrack[] {
  if (!Array.isArray(tracks) || tracks.length <= 1) {
    return Array.isArray(tracks) ? [...tracks] : [];
  }

  let context: FairPlayContext;
  if (typeof contextOrResolver === "function") {
    context = { getRequesterId: contextOrResolver };
  } else {
    context = contextOrResolver ?? {};
  }

  const fallbackId = context.fallbackRequesterId ?? "anonymous";
  const resolver = context.getRequesterId ?? ((t: ITrack) => defaultGetRequesterId(t, fallbackId));
  const currentRequesterId = context.currentRequesterId ?? null;

  // 1. Group tracks by requester, preserving first appearance order
  const discoveredRequesters: string[] = [];
  const tracksByRequester = new Map<string, ITrack[]>();

  for (let i = 0; i < tracks.length; i++) {
    const track = tracks[i];
    if (!track) continue;
    const reqId = resolver(track);
    let userTracks = tracksByRequester.get(reqId);
    if (!userTracks) {
      userTracks = [];
      tracksByRequester.set(reqId, userTracks);
      discoveredRequesters.push(reqId);
    }
    userTracks.push(track);
  }

  // Fast path: If all queued tracks belong to a single requester and there is no differing current track
  if (
    tracksByRequester.size <= 1 &&
    (!currentRequesterId || tracksByRequester.has(currentRequesterId))
  ) {
    return [...tracks];
  }

  // 2. Establish continuous requester rotation
  const activeRotation: string[] = Array.isArray(context.requesterRotation)
    ? [...context.requesterRotation]
    : [];

  // Append newly discovered requesters to the rotation if not already present
  for (const reqId of discoveredRequesters) {
    if (!activeRotation.includes(reqId)) {
      activeRotation.push(reqId);
    }
  }

  // If the caller provided a requesterRotation reference, update it in place
  if (Array.isArray(context.requesterRotation)) {
    context.requesterRotation.length = 0;
    context.requesterRotation.push(...activeRotation);
  }

  // 3. Assign each track to its round and requester slot
  const entries: QueuedTrackEntry[] = [];
  let globalIndex = 0;

  for (const [reqId, userTracks] of tracksByRequester.entries()) {
    // If this requester is currently playing, their next waiting track starts on the next round
    const roundOffset = currentRequesterId && currentRequesterId === reqId ? 1 : 0;
    const reqIndex =
      activeRotation.indexOf(reqId) >= 0
        ? activeRotation.indexOf(reqId)
        : discoveredRequesters.indexOf(reqId);

    for (let k = 0; k < userTracks.length; k++) {
      const track = userTracks[k];
      if (!track) continue;
      entries.push({
        track,
        round: k + roundOffset,
        requesterIndex: reqIndex,
        originalIndex: globalIndex++,
      });
    }
  }

  // 4. Sort entries by round ascending, then by active rotation order
  entries.sort((a, b) => {
    if (a.round !== b.round) {
      return a.round - b.round;
    }
    if (a.requesterIndex !== b.requesterIndex) {
      return a.requesterIndex - b.requesterIndex;
    }
    return a.originalIndex - b.originalIndex;
  });

  return entries.map((e) => e.track);
}
