/**
 * EchoLink - Foundational Constants
 *
 * Provides core metadata and default protocol configurations.
 */

export const LIBRARY_NAME = "EchoLink";
export const LIBRARY_VERSION = "1.1.0";
export const LIBRARY_DESCRIPTION =
  "EchoLink is an ultra-fast, NodeLink-first audio client for Discord audio streaming across NodeLink and Lavalink servers.";

/** Default audio protocol version */
export const DEFAULT_PROTOCOL_VERSION = "v4";

/** Client user-agent string used in REST and WebSocket requests */
export const DEFAULT_USER_AGENT = `${LIBRARY_NAME}/${LIBRARY_VERSION} (NodeLink & Lavalink Compatible Client)`;
