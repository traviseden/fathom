import { mountExplorer } from "./explorer.tsx"
import { GALLERY } from "./gallery.ts"

// Every example's page is the same but for the name in <div id="app" data-example="...">.
const name = document.getElementById("app")!.dataset.example as keyof typeof GALLERY
mountExplorer(GALLERY[name])
