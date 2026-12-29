import { fathomDiagrams } from "@fathom-fly/core/vite"
import { defineConfig } from "vite"
import solid from "vite-plugin-solid"
import { GALLERY } from "./src/gallery.ts"

export default defineConfig({
  // Every diagram in the repo is served: its own, shown on /fathom/, and the examples in ./examples.
  plugins: [solid(), fathomDiagrams({ root: "../.." })],
  build: {
    rollupOptions: {
      input: {
        home: "index.html",
        examples: "examples/index.html",
        // Every example's page, which includes /fathom/.
        ...Object.fromEntries(Object.entries(GALLERY).map(([name, example]) => [name, `${example.href}index.html`])),
      },
    },
  },
})
