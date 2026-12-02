import { createRequire } from "node:module";
import path from "node:path";
import { Connector } from "./Connector.ts";

/**
 * Resolves which ready event(s) a Discord.js client emits so modern Discord.js (>=14.22 / v15)
 * only binds `clientReady` without triggering Discord.js's `ready` DeprecationWarning,
 * while Discord.js v13 / <14.22 still receives `ready`.
 */
function resolveDiscordJsReadyEvents(client: any): ("clientReady" | "ready")[] {
  const appendix =
    client?.rest?.options?.userAgentAppendix ?? client?.options?.rest?.userAgentAppendix;
  if (typeof appendix === "string") {
    const match = /\bdiscord\.js\/(\d+)\.(\d+)\.\d+/i.exec(appendix);
    if (match) {
      const major = Number(match[1]);
      const minor = Number(match[2]);
      return major > 14 || (major === 14 && minor >= 22) ? ["clientReady"] : ["ready"];
    }
  }

  const triggerFn = client?.ws?.triggerClientReady;
  if (typeof triggerFn === "function" && /\.emit\(\s*['"]ready['"]/.test(triggerFn.toString())) {
    return ["clientReady"];
  }

  if ("ws" in client || "rest" in client) {
    try {
      const appRequire = createRequire(path.join(process.cwd(), "package.json"));
      const djsEvents = appRequire("discord.js")?.Events;
      if (djsEvents?.ClientReady === "clientReady") {
        return ["clientReady"];
      }
      if (djsEvents?.ClientReady === "ready") {
        return ["ready"];
      }
    } catch {
      // Ignore if discord.js cannot be resolved from CWD
    }
  }

  if (typeof client?.listenerCount === "function" && client.listenerCount("clientReady") > 0) {
    return ["clientReady"];
  }

  return ["clientReady", "ready"];
}

/**
 * Native connector for Discord.js (v13, v14, and v15).
 *
 * Automatically:
 * - Listens for `clientReady` (Discord.js >= 14.22 / v15) or `ready` (legacy Discord.js) to initialize the manager with the bot's user ID.
 * - Forwards raw gateway packets (`client.on("raw")`) to `handleVoiceUpdate`.
 * - Dispatches voice state updates to guild shards via `guild.shard.send(payload)`.
 */
export class DiscordJS extends Connector {
  private readyBound = false;
  private rawBound = false;
  private voiceStateBound = false;

  public listen(client: any): void {
    if (!client) {
      throw new Error("[EchoLink] DiscordJS connector requires a Client instance.");
    }
    this.client = client;

    const onReady = () => {
      if (this.manager && !this.manager.initiated && this.client?.user?.id) {
        this.manager.init();
      }
    };

    if (!this.readyBound) {
      if (this.client.isReady?.() || this.client.user?.id) {
        onReady();
      } else {
        for (const eventName of resolveDiscordJsReadyEvents(this.client)) {
          this.client.once(eventName, onReady);
        }
      }
      this.readyBound = true;
    }

    if (!this.rawBound) {
      this.client.on("raw", (packet: any) => {
        if (this.manager) {
          this.manager.handleVoiceUpdate(packet);
        }
      });
      this.rawBound = true;
    }

    if (!this.voiceStateBound) {
      this.client.on("voiceStateUpdate", (oldState: any, newState: any) => {
        if (!this.manager) return;
        const guildId = newState?.guild?.id ?? oldState?.guild?.id;
        if (!guildId) return;

        const player = this.manager.players.get(guildId);
        if (!player || !player.voiceChannelId) return;

        const currentChannel = player.voiceChannelId;
        const oldChannel = oldState?.channelId;
        const newChannel = newState?.channelId;

        // Automatically update occupancy whenever someone joins, leaves, or moves
        if (oldChannel === currentChannel || newChannel === currentChannel) {
          Promise.resolve(player.updateVoiceChannelOccupancy()).catch(() => {});
        }
      });
      this.voiceStateBound = true;
    }
  }

  public send(guildId: string, payload: any): void {
    const guild = this.client?.guilds?.cache?.get(guildId);
    if (guild?.shard) {
      guild.shard.send(payload);
    }
  }
}
