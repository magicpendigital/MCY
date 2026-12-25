import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.magicpendigital.motchutyoga",
  appName: "Một chút yoga",
  webDir: process.env.MCY_CAPACITOR_WEB_DIR || "dist/client",
  ios: {
    // Ivory behind the web view so there is no white frame between the launch screen and the first paint.
    backgroundColor: "#fffcf7",
  },
  plugins: {
    Keyboard: {
      resize: "native",
    },
    StatusBar: {
      overlaysWebView: false,
      style: "LIGHT",
      backgroundColor: "#fffcf7",
    },
  },
};

export default config;
