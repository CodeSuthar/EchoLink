/**
 * EchoLink
 *
 * Strictly client-free, NodeLink-first audio client for NodeLink and Lavalink servers.
 */

export * from "./constants.ts";
export * from "./typings/index.ts";
export * from "./utils/index.ts";
export * from "./protocol/index.ts";
export * from "./structures/index.ts";
export * from "./core/index.ts";
export * from "./modules/index.ts";
export * from "./providers/index.ts";
export * from "./connectors/index.ts";
export * from "./hooks/index.ts";

import { EchoLink } from "./core/EchoLink.ts";
export default EchoLink;
