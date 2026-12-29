import type { Example } from "../../src/gallery.ts"

export default {
  name: "Godot",
  summary:
    "How a game engine turns a scene into frames. Follow one frame from the operating system's events through nodes, scripts and physics to the passes that draw the picture. Then look at the parts around it: objects and signals, loading and importing, animation, audio, navigation, multiplayer and the editor. Notes link to the source they describe.",
  tagline: "Godot 4.9.0-dev, from the main loop to the pixels on screen.",
  href: "examples/godot/",
  root: "apps/website/examples/godot/fathom.mmd",
  source: { label: "Godot source", href: "https://github.com/godotengine/godot/tree/b729a56c89" },
  reviewed: false,
  starts: [
    { label: "What happens in one frame", trail: "loop" },
    { label: "The order of _ready() calls", trail: "resources/scene/root" },
    { label: "How GDScript runs", trail: "scripts/gdvm" },
    { label: "How a click finds its node", trail: "input/gui" },
    { label: "The passes of a 3D frame", trail: "render/fplus" },
  ],
} satisfies Example
