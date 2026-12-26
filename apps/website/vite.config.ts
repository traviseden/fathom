import { fathomDiagrams } from "@fathom-fly/core/vite"
import { defineConfig } from "vite"
import solid from "vite-plugin-solid"

export default defineConfig({
  // The diagrams this site shows on /fathom are the repo's own, co-located with the code.
  plugins: [solid(), fathomDiagrams({ root: "../.." })],
  build: {
    rollupOptions: {
      input: { home: "index.html", fathom: "fathom/index.html" },
    },
  },
})
