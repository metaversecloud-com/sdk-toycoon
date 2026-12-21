/**
 * The app's own address, for links it opens in a visitor's drawer (e.g. after a teleport). Locally that's the Vite dev
 * client on port 3001; deployed, it's this server's host with INSTANCE_PROTOCOL (http or https).
 */
export const getBaseUrl = (host: string) =>
  host === "localhost" ? "http://localhost:3001" : `${process.env.INSTANCE_PROTOCOL}://${host}`;
