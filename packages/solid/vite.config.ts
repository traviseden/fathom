import { defineConfig } from "vite"
import solid from "vite-plugin-solid"

// The published build: JSX compiled for Solid, with Solid, Mermaid and the core package left
// for the app that installs this one to supply.
export default defineConfig({
  plugins: [solid()],
  build: {
    lib: { entry: "src/index.ts", formats: ["es"], fileName: "index" },
    rollupOptions: { external: [/^solid-js/, /^@solidjs\//, /^mermaid/, /^@fathom-fly\//] },
    minify: false,
  },
})
