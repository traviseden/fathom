import { defineConfig } from "vite"
import solid from "vite-plugin-solid"

// Builds the page the plugin's local server hands to the OpenCode panel, or to a browser tab.
export default defineConfig({
  root: "viewer-src",
  // Relative, because the page is served under a random token path.
  base: "./",
  plugins: [solid()],
  build: { outDir: "../viewer", emptyOutDir: true },
})
