import { Connector } from "./Connector.ts";

/**
 * Resolves which ready event Discord.js emits without importing `discord.js`,
 * avoiding `ready` DeprecationWarning on Discord.js >= 14.22 / v15 while
 * preserving compatibility with Discord.js v13 / <14.22.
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

  if (typeof client?.listenerCount === "function" && client.listenerCount("clientReady") > 0) {
    return ["clientReady"];
  }

  return ["clientReady", "ready"];
}

/**
 * Optional adapter for Discord.js (v13, v14, and v15).
 * Stores the Discord client privately inside the adapter so EchoLink core never retains it.
 */
export class DiscordJS extends Connector {
  private readyBound = false;
  private rawBound = false;
  private voiceStateBound = false;

  public listen(client: any): void {
    if (!client) {
      throw new Error("[EchoLink] DiscordJS connector requires a Client instance.");
    }
    this.setClientRef(client);

    const onReady = () => {
      const userId = client?.user?.id ? String(client.user.id) : undefined;
      if (userId && this.manager && !this.manager.clientId) {
        this.manager.clientId = userId;
      }
      if (this.manager && !this.manager.initiated && userId) {
        this.manager.init(userId);
      }
    };

    if (!this.readyBound) {
      if (client.isReady?.() || client.user?.id) {
        onReady();
      } else {
        for (const eventName of resolveDiscordJsReadyEvents(client)) {
          client.once(eventName, onReady);
        }
      }
      this.readyBound = true;
    }

    if (!this.rawBound) {
      client.on("raw", (packet: any) => {
        if (this.manager) {
          this.manager.handleVoiceUpdate(packet);
        }
      });
      this.rawBound = true;
    }

    if (!this.voiceStateBound) {
      client.on("voiceStateUpdate", (oldState: any, newState: any) => {
        if (!this.manager) return;
        const guildId = newState?.guild?.id ?? oldState?.guild?.id;
        if (!guildId) return;

        const player = this.manager.players.get(guildId);
        if (!player || !player.voiceChannelId) return;

        const currentChannel = player.voiceChannelId;
        const oldChannel = oldState?.channelId;
        const newChannel = newState?.channelId;

        if (oldChannel === currentChannel || newChannel === currentChannel) {
          Promise.resolve(player.updateVoiceChannelOccupancy()).catch(() => {});
        }
      });
      this.voiceStateBound = true;
    }
  }

  public override getChannelOccupancy(
    guildId: string,
    channelId: string,
    includeBots: boolean,
  ): number | null {
    const client = this.clientRef;
    if (!client) return null;

    const botId = this.manager?.clientId || client?.user?.id;
    const guild = client.guilds?.cache?.get(guildId);
    const channel =
      client.channels?.cache?.get(channelId) ?? guild?.channels?.cache?.get(channelId);
    const members = channel?.members;

    if (members && typeof members.values === "function") {
      let count = 0;
      for (const m of members.values()) {
        const memberId = m.id ?? m.user?.id;
        if (botId && memberId === botId) continue;
        const isBot = Boolean(m.user?.bot ?? m.bot ?? false);
        if (includeBots || !isBot) count++;
      }
      return count;
    }

    const voiceStates = guild?.voiceStates?.cache;
    if (voiceStates && typeof voiceStates.values === "function") {
      let count = 0;
      for (const vs of voiceStates.values()) {
        if (vs.channelId !== channelId) continue;
        const memberId = vs.id ?? vs.userId ?? vs.member?.id;
        if (botId && memberId === botId) continue;
        const isBot = Boolean(vs.member?.user?.bot ?? vs.member?.bot ?? false);
        if (includeBots || !isBot) count++;
      }
      return count;
    }

    return null;
  }

  public send(guildId: string, payload: any): void {
    const guild = this.clientRef?.guilds?.cache?.get(guildId);
    if (guild?.shard) {
      guild.shard.send(payload);
    }
  }
}
