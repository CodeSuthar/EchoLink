/**
 * EchoLink
 *
 * An ultra-fast, beginner-friendly audio client for NodeLink and Lavalink,
 * built to make music in your Discord bot effortless from day one.
 */

export * from "./constants.ts";
export * from "./typings/index.ts";
export * from "./utils/index.ts";
export * from "./protocol/index.ts";
export * from "./structures/index.ts";
export * from "./core/index.ts";
export * from "./providers/index.ts";
export * from "./connectors/index.ts";
export * from "./hooks/index.ts";

import { EchoLink } from "./core/EchoLink.ts";
export default EchoLink;
