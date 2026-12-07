import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

// Offline bundle for Android WebView (served via appassets.androidplatform.net).
// Intentionally omits VitePWA so APK updates never get stuck behind a stale Service Worker.
export default defineConfig({
  envDir: fileURLToPath(new URL("../../", import.meta.url)),
  plugins: [react()],
  build: {
    outDir: fileURLToPath(
      new URL("../android/app/src/main/assets/www", import.meta.url),
    ),
    emptyOutDir: true,
  },
});
