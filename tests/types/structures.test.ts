import { describe, expectTypeOf, it } from "vitest";
import type { NodeManager } from "../../src/core/NodeManager.ts";
import type { PlayerManager } from "../../src/core/PlayerManager.ts";
import {
  EchoLink,
  Filters,
  type LyricsProvider,
  Node,
  type SearchResult,
  type SponsorBlockProvider,
  type Track,
  createPlayer,
  destroyPlayer,
  search,
  useEchoLink,
  useFilters,
  useLyrics,
  useNode,
  useNodeManager,
  usePlayer,
  usePlayerManager,
  useQueue,
  useSponsorBlock,
  useTrack,
} from "../../src/index.ts";
import { Player } from "../../src/structures/Player.ts";
import { Queue } from "../../src/structures/Queue.ts";
import type { IManager, ITrack } from "../../src/typings/contracts.ts";

describe("TypeScript Cross-Class Propagation", () => {
  class CustomPlayer extends Player<CustomManager, CustomQueue, CustomFilters, CustomNode> {
    public customFeature(): string {
      return "custom_feature_active";
    }
  }

  class CustomQueue extends Queue<CustomPlayer> {
    public customShuffle(): void {
      this.shuffle();
    }
  }

  class CustomFilters extends Filters {
    public customPreset(): this {
      return this.setNightcore(true);
    }
  }

  class CustomNode extends Node<CustomManager> {
    public customHealth(): boolean {
      return this.connected;
    }
  }

  class CustomManager extends EchoLink<{
    Player: typeof CustomPlayer;
    Queue: typeof CustomQueue;
    Filters: typeof CustomFilters;
    Node: typeof CustomNode;
  }> {
    public customTag = "reverb-manager";
  }

  it("should infer default Player and Queue types when no structures provided", async () => {
    const manager = new EchoLink(
      {},
      {
        nodes: [{ host: "localhost", port: 2333 }],
        sendToShard: () => {},
      },
    );

    try {
      const player = manager.players.get("guild_1");
      expectTypeOf(player).toEqualTypeOf<Player | undefined>();
    } finally {
      await manager.destroy();
    }
  });

  it("should infer concrete default types on all access hooks without generics", async () => {
    const created = new EchoLink(
      {},
      {
        nodes: [{ host: "localhost", port: 2333, identifier: "main" }],
        sendToShard: () => {},
      },
    );

    try {
      const manager = useEchoLink();
      const player = usePlayer("guild_1");
      const queue = useQueue("guild_1");
      const filters = useFilters("guild_1");
      const nodeManager = useNodeManager();
      const playerManager = usePlayerManager();
      const playerManagerFromHook = useEchoLink().players;
      const node = useNode("main");
      const track = useTrack("guild_1");
      const richTrack = useTrack<Track>("guild_1");
      const lyrics = useLyrics();
      const sponsorBlock = useSponsorBlock();

      expectTypeOf(manager).toEqualTypeOf<EchoLink>();
      expectTypeOf(player).toEqualTypeOf<Player | undefined>();
      expectTypeOf(queue).toEqualTypeOf<Queue | undefined>();
      expectTypeOf(filters).toEqualTypeOf<Filters | undefined>();
      expectTypeOf(nodeManager).toEqualTypeOf<NodeManager>();
      expectTypeOf(playerManager).toEqualTypeOf<PlayerManager<Player>>();
      expectTypeOf(playerManagerFromHook).toEqualTypeOf<PlayerManager<Player>>();
      expectTypeOf(node).toEqualTypeOf<Node | undefined>();
      expectTypeOf(track).toEqualTypeOf<ITrack | null | undefined>();
      expectTypeOf(richTrack).toEqualTypeOf<Track | null | undefined>();
      expectTypeOf(lyrics).toEqualTypeOf<LyricsProvider>();
      expectTypeOf(sponsorBlock).toEqualTypeOf<SponsorBlockProvider>();
      expectTypeOf(createPlayer).returns.toEqualTypeOf<Player>();
      expectTypeOf(destroyPlayer).returns.toEqualTypeOf<Promise<boolean>>();
      expectTypeOf(search).returns.toEqualTypeOf<Promise<SearchResult>>();
    } finally {
      await created.destroy();
    }
  });

  it("should preserve custom extended class types through hooks and manager inference", async () => {
    const customManager = new CustomManager(
      {},
      {
        nodes: [{ host: "localhost", port: 2333, identifier: "n1" }],
        sendToShard: () => {},
        structures: {
          Player: CustomPlayer,
          Queue: CustomQueue,
          Filters: CustomFilters,
          Node: CustomNode,
        },
      },
    );

    try {
      const hookMgr = useEchoLink<CustomManager>();
      expectTypeOf(hookMgr).toEqualTypeOf<CustomManager>();
      expectTypeOf(hookMgr.customTag).toEqualTypeOf<string>();

      const hookPlayer = usePlayer<CustomPlayer>("guild_1");
      expectTypeOf(hookPlayer).toEqualTypeOf<CustomPlayer | undefined>();
      if (hookPlayer) {
        expectTypeOf(hookPlayer.customFeature()).toEqualTypeOf<string>();
        expectTypeOf(hookPlayer.manager).toEqualTypeOf<CustomManager>();
        expectTypeOf(hookPlayer.queue).toEqualTypeOf<CustomQueue>();
        expectTypeOf(hookPlayer.filters).toEqualTypeOf<CustomFilters>();
        expectTypeOf(hookPlayer.node).toEqualTypeOf<CustomNode>();
      }

      const hookQueue = useQueue<CustomQueue>("guild_1");
      const hookFilters = useFilters<CustomFilters>("guild_1");
      const hookNode = useNode<CustomNode>("n1");
      const hookPlayerMgr = usePlayerManager<PlayerManager<CustomPlayer>>();
      expectTypeOf(hookQueue).toEqualTypeOf<CustomQueue | undefined>();
      expectTypeOf(hookFilters).toEqualTypeOf<CustomFilters | undefined>();
      expectTypeOf(hookNode).toEqualTypeOf<CustomNode | undefined>();
      expectTypeOf(hookPlayerMgr).toEqualTypeOf<PlayerManager<CustomPlayer>>();
      expectTypeOf(createPlayer<CustomPlayer>).returns.toEqualTypeOf<CustomPlayer>();
    } finally {
      await customManager.destroy();
    }
  });

  it("should propagate extended CustomPlayer type through player management methods", async () => {
    const manager = new EchoLink<{ Player: typeof CustomPlayer }>(
      {},
      {
        nodes: [{ host: "localhost", port: 2333 }],
        sendToShard: () => {},
        structures: {
          Player: CustomPlayer,
        },
      },
    );

    try {
      const player = manager.players.get("guild_1");
      expectTypeOf(player).toEqualTypeOf<CustomPlayer | undefined>();

      if (player) {
        expectTypeOf(player.customFeature).toBeFunction();
        expectTypeOf(player.manager).toMatchTypeOf<IManager>();
      }
    } finally {
      await manager.destroy();
    }
  });

  it("should propagate extended CustomQueue through player.queue", async () => {
    const manager = new EchoLink<{ Player: typeof CustomPlayer; Queue: typeof CustomQueue }>(
      {},
      {
        nodes: [{ host: "localhost", port: 2333 }],
        sendToShard: () => {},
        structures: {
          Player: CustomPlayer,
          Queue: CustomQueue,
        },
      },
    );

    try {
      const node = manager.nodes.nodes.values().next().value;
      if (node) {
        node.connected = true;
        node.sessionId = "mock_session_1";
      }

      const player = manager.createPlayer({ guildId: "guild_1" });
      expectTypeOf(player).toEqualTypeOf<CustomPlayer>();
    } finally {
      await manager.destroy();
    }
  });
});
