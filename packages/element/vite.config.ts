import { defineConfig } from "vite"
import solid from "vite-plugin-solid"

// One ES module with Solid inside. Mermaid stays a dynamic import, so it and
// each diagram type are separate chunks fetched on first use.
export default defineConfig({
  plugins: [solid()],
  build: {
    lib: { entry: "src/index.tsx", formats: ["es"], fileName: "fathom-element" },
  },
})
