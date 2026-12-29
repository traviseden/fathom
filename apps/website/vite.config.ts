import { fathomDiagrams } from "@fathom-fly/core/vite"
import { defineConfig } from "vite"
import solid from "vite-plugin-solid"

export default defineConfig({
  // Every diagram in the repo is served: its own, shown on /fathom/, and the examples in ./examples.
  plugins: [solid(), fathomDiagrams({ root: "../.." })],
  build: {
    rollupOptions: {
      input: {
        home: "index.html",
        fathom: "fathom/index.html",
        examples: "examples/index.html",
        sqlite: "examples/sqlite/index.html",
      },
    },
  },
})
