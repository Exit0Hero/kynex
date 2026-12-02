import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The Android (and later iOS) app wraps the same web app. Sign-in is a cookie, so the app must load the
 * web app from the Kynex server itself: set KYNEX_SERVER_URL to that address before building. Without it,
 * the app opens the screens bundled in the app, which can't reach the server.
 */
const serverUrl = process.env.KYNEX_SERVER_URL;

const config: CapacitorConfig = {
  appId: "com.qispine.kynex",
  appName: "Kynex",
  webDir: "dist",
  ...(serverUrl ? { server: { url: serverUrl, cleartext: serverUrl.startsWith("http://") } } : {}),
};

export default config;
