/**
 * EchoLink - Time and Duration Utilities
 *
 * Formats millisecond timestamps and intervals into natural human-readable text
 * and provides standardized contextual event messages for player lifecycle transitions.
 */

/**
 * Formats a duration in milliseconds into a natural, grammatically correct English string.
 *
 * Examples:
 * - 180000 -> "3 minutes"
 * - 90000  -> "1 minute and 30 seconds"
 * - 60000  -> "1 minute"
 * - 45000  -> "45 seconds"
 * - 1000   -> "1 second"
 * - 0      -> "0 seconds"
 * - 3661000 -> "1 hour, 1 minute, and 1 second"
 *
 * @param ms Duration in milliseconds.
 * @returns Human-readable duration string.
 */
export function formatDuration(ms: number): string {
  if (!ms || ms <= 0) return "0 seconds";

  const totalSeconds = Math.round(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts: string[] = [];

  if (hours > 0) {
    parts.push(`${hours} ${hours === 1 ? "hour" : "hours"}`);
  }
  if (minutes > 0) {
    parts.push(`${minutes} ${minutes === 1 ? "minute" : "minutes"}`);
  }
  if (seconds > 0 || parts.length === 0) {
    parts.push(`${seconds} ${seconds === 1 ? "second" : "seconds"}`);
  }

  if (parts.length === 1 && parts[0]) {
    return parts[0];
  }
  if (parts.length === 2 && parts[0] && parts[1]) {
    return `${parts[0]} and ${parts[1]}`;
  }
  const last = parts[parts.length - 1];
  if (last) {
    return `${parts.slice(0, -1).join(", ")}, and ${last}`;
  }
  return "0 seconds";
}

export type EventMessageType =
  | "playerIdle"
  | "playerActive"
  | "playerEmpty"
  | "playerNotEmpty"
  | "playerPause"
  | "playerResume"
  | "playerIdleTimeout"
  | "playerEmptyTimeout"
  | "playerDisconnect"
  | "playerDestroy"
  | "playerReconnect"
  | "playerMove";

export interface EventMessageContext {
  reason?: string;
  timeoutDuration?: number;
  remainingMs?: number;
  automatic?: boolean;
  oldChannelId?: string | null;
  newChannelId?: string | null;
}

/**
 * Generates clear, human-readable explanations dynamically for player lifecycle events.
 *
 * @param event The event identifier.
 * @param ctx Contextual properties for the event message.
 * @returns Formatted natural language message.
 */
export function buildEventMessage(event: EventMessageType, ctx: EventMessageContext = {}): string {
  switch (event) {
    case "playerIdle": {
      if (ctx.timeoutDuration && ctx.timeoutDuration > 0) {
        return `Queue ended. Leaving voice channel in ${formatDuration(ctx.timeoutDuration)} if no new tracks are played.`;
      }
      return "Queue ended and playback is idle.";
    }

    case "playerActive": {
      return "Playback resumed; player is no longer idle.";
    }

    case "playerEmpty": {
      if (ctx.timeoutDuration && ctx.timeoutDuration > 0) {
        return `Voice channel is empty. Playback paused. Leaving in ${formatDuration(ctx.timeoutDuration)}.`;
      }
      return "Voice channel is empty.";
    }

    case "playerNotEmpty": {
      return "A member joined the voice channel. Playback resumed.";
    }

    case "playerPause": {
      if (ctx.reason === "emptyChannel" || ctx.automatic) {
        return "Playback paused automatically because the voice channel is empty.";
      }
      return "Playback paused manually.";
    }

    case "playerResume": {
      if (ctx.reason === "memberJoined" || ctx.automatic) {
        return "Playback resumed automatically after a listener rejoined.";
      }
      return "Playback resumed manually.";
    }

    case "playerIdleTimeout": {
      const dur = ctx.timeoutDuration
        ? formatDuration(ctx.timeoutDuration)
        : "the configured timeout";
      return `Leaving voice channel after ${dur} of inactivity.`;
    }

    case "playerEmptyTimeout": {
      const dur = ctx.timeoutDuration
        ? formatDuration(ctx.timeoutDuration)
        : "the configured timeout";
      return `Leaving voice channel after ${dur} of being empty.`;
    }

    case "playerDisconnect": {
      switch (ctx.reason) {
        case "externalDisconnect":
          return "Disconnected from voice channel externally.";
        case "idleTimeout":
          return "Disconnected from voice channel due to inactivity.";
        case "emptyTimeout":
          return "Disconnected because the voice channel remained empty.";
        case "channelDeleted":
          return "Disconnected because the voice channel was deleted.";
        case "guildUnavailable":
          return "Disconnected because the Discord guild became unavailable.";
        case "nodeDisconnected":
          return "Disconnected because the audio node lost connection.";
        case "connectionFailed":
          return "Disconnected because voice connection could not be established.";
        case "shutdown":
          return "Disconnected due to client shutdown.";
        case "manual":
          return "Disconnected from voice channel manually.";
        default:
          return `Disconnected from voice channel (${ctx.reason || "unknown"}).`;
      }
    }

    case "playerDestroy": {
      switch (ctx.reason) {
        case "idleTimeout":
          return "Player destroyed after idle timeout expired.";
        case "emptyTimeout":
          return "Player destroyed after empty channel timeout expired.";
        case "externalDisconnect":
          return "Player destroyed after external voice disconnection.";
        case "shutdown":
        case "manager_destroyed":
          return "Player destroyed during system shutdown.";
        case "manual":
          return "Player destroyed manually.";
        default:
          return `Player destroyed (${ctx.reason || "unknown"}).`;
      }
    }

    case "playerReconnect": {
      return "Reconnected to voice channel successfully.";
    }

    case "playerMove": {
      return `Moved from voice channel ${ctx.oldChannelId ?? "unknown"} to ${ctx.newChannelId ?? "unknown"}.`;
    }

    default:
      return "";
  }
}
