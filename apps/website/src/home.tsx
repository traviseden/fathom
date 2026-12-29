import { Fathom, recordLoader } from "@fathom-fly/solid"
import { render } from "@solidjs/web"
import { createMemo, createSignal, For } from "solid-js"
import { EXAMPLES } from "./example.ts"
import { PACKAGES, REPO } from "./names.ts"
import "./site.css"

/** A code block that picks out Fathom directives from the Mermaid around them. */
function Code(props: { code: string; label?: string }) {
  return (
    <pre class="code" aria-label={props.label}>
      <code>
        <For each={props.code.replace(/\n$/, "").split("\n")}>
          {(line) => {
            const directive = /^(\s*%%\s*)(@\w+)(.*)$/.exec(line)
            const comment = /^\s*(%%|\/\/|#)/.test(line)
            return (
              <span class={{ line: true, comment: comment && !directive }}>
                {directive ? (
                  <>
                    <span class="comment">{directive[1]}</span>
                    <span class="directive">{directive[2]}</span>
                    {directive[3]}
                  </>
                ) : (
                  line
                )}
                {"\n"}
              </span>
            )
          }}
        </For>
      </code>
    </pre>
  )
}

const DIRECTIVES = [
  {
    name: "@dive",
    usage: "%% @dive <node> <path>",
    text: "Clicking the node opens another diagram. The path is relative to this file. A directory means the fathom.mmd inside it.",
    code: "%% @dive db ./db\n%% @dive checkout ./checkout.fathom.mmd",
  },
  {
    name: "@info",
    usage: "%% @info <node> <markdown>",
    text: "Clicking the node opens a note, for when a few sentences will do and a whole diagram would not. Indented comment lines continue it, and a lone dot starts a new paragraph.",
    code: "%% @info api Stateless HTTP service.\n%%   - Sessions live in a signed cookie\n%%   .\n%%   A second paragraph.",
  },
  {
    name: "@note",
    usage: "%% @note <markdown>",
    text: "Introduces the diagram, in a panel beside it that readers can hide. It continues the same way as @info.",
    code: "%% @note Every request passes through the API.\n%%   Nothing else talks to the database.",
  },
  {
    name: "@title",
    usage: "%% @title <text>",
    text: "The diagram's name in the breadcrumb trail. Without one, the directory or file name is used.",
    code: "%% @title Database schema",
  },
  {
    name: "@covers",
    usage: "%% @covers <glob> …",
    text: "The files this diagram describes, relative to it. The checker uses these to flag a diagram when those files changed and it did not. Optional: leave it out when a diagram describes something that is not in the files.",
    code: "%% @covers src/routes/** src/db/*.ts",
  },
]

const LAYOUT = `fathom.mmd                      the entry point
packages/
  api/
    fathom.mmd                  what @dive api ./packages/api opens
    retries.fathom.mmd          a second, named diagram
    src/
  web/
    fathom.mmd
    src/checkout/
      fathom.mmd                beside the code it describes`

const SOLID = `// npm install ${PACKAGES.solid}
import { Fathom, fetchLoader } from "${PACKAGES.solid}"

// Each diagram is fetched the first time someone dives into it.
<Fathom load={fetchLoader("/diagrams/")} />`

const ELEMENT = `<script type="module" src="https://unpkg.com/${PACKAGES.element}"></script>

<fathom-viewer src="/diagrams/" style="height: 480px"></fathom-viewer>`

const CLI = `$ npm install -D ${PACKAGES.core}
$ npx fathom check
web/fathom.mmd:9: error: @dive target "./checkout" not found
db/fathom.mmd:21: error: @info names node "ORDERS", which is not in the diagram
4 diagrams, 2 errors, 0 warnings

$ npx fathom check --changed
api/fathom.mmd: stale: covers changed files but was not updated: api/src/retry.ts`

const OPENCODE = `// opencode.json
{
  "plugins": ["${PACKAGES.opencode}"]
}`

function Home() {
  const [path, setPath] = createSignal("fathom.mmd")
  const [chosen, setChosen] = createSignal<(typeof EXAMPLES)[number]["id"]>("software")
  const example = createMemo(() => EXAMPLES.find((candidate) => candidate.id === chosen())!.diagrams)
  // A new loader for a new set of diagrams, which sends the viewer back to that set's root.
  const load = createMemo(() => recordLoader(example()))

  return (
    <>
      <header class="bar">
        <a class="wordmark" href="./">
          fathom
        </a>
        <nav aria-label="Sections">
          <a href="#syntax">Syntax</a>
          <a href="#layout">Layout</a>
          <a href="#use">Use it</a>
          <a href="./examples/">Examples</a>
          <a href={REPO}>GitHub</a>
          <a class="cta" href="./fathom/">
            Explore this repo
          </a>
        </nav>
      </header>

      <main>
        <section class="hero">
          <h1>Diagrams you can dive into</h1>
          <p class="lede">
            One diagram cannot hold a whole system. Fathom lets a node open the diagram behind it, so you start with the
            big picture and go as deep as you need: from a company to a team to one person's day, from a building to a
            room to a machine, from an architecture to a service to a single state machine.
          </p>
          <p class="lede">
            Anything you can draw as boxes and arrows, you can nest. It is plain Mermaid with a few comments, so every
            file still renders anywhere Mermaid does.
          </p>
        </section>

        <section class="demo" aria-labelledby="demo-title">
          <h2 id="demo-title">Try it</h2>
          <p>
            Nodes with a <span class="chip dive">↓</span> go deeper. Nodes with an <span class="chip info">i</span> hold a
            note. Grey nodes are just nodes. Press <kbd>Esc</kbd> to come back up, scroll or pinch to zoom, drag to pan, and <kbd>?</kbd> for the
            keyboard controls.
          </p>
          <div class="demo-tabs" role="group" aria-label="Example">
            <For each={EXAMPLES}>
              {(item) => (
                <button
                  type="button"
                  aria-pressed={chosen() === item.id ? "true" : "false"}
                  onClick={() => {
                    setChosen(item.id)
                    setPath("fathom.mmd")
                  }}
                >
                  {item.name}
                </button>
              )}
            </For>
          </div>
          <div class="demo-grid">
            <div class="demo-viewer">
              <Fathom load={load()} onNavigate={({ paths }) => setPath(paths.at(-1) ?? "fathom.mmd")} />
            </div>
            <figure class="demo-source">
              <figcaption>{path()}</figcaption>
              <Code code={example()[path()] ?? ""} label={`Source of ${path()}`} />
            </figure>
          </div>
          <p>
            These two are small on purpose. For a full-size one, <a href="./examples/sqlite/">explore how SQLite works</a>{" "}
            or see <a href="./examples/">all the examples</a>.
          </p>
        </section>

        <section id="syntax" aria-labelledby="syntax-title">
          <h2 id="syntax-title">Four directives</h2>
          <p>
            Directives are Mermaid comments that start with <code>@</code>. They name nodes by the same ids the diagram
            uses, in flowcharts, state, entity, class and sequence diagrams, so each level can be the kind of diagram
            that suits it.
          </p>
          <div class="cards">
            <For each={DIRECTIVES}>
              {(directive) => (
                <article class="card">
                  <h3>
                    <code>{directive.name}</code>
                  </h3>
                  <p class="usage">
                    <code>{directive.usage}</code>
                  </p>
                  <p>{directive.text}</p>
                  <Code code={directive.code} />
                </article>
              )}
            </For>
          </div>
        </section>

        <section id="layout" aria-labelledby="layout-title">
          <h2 id="layout-title">Diagrams are files in folders</h2>
          <p>
            A folder's diagram is its <code>fathom.mmd</code>, like a README. More diagrams sit next to it as{" "}
            <code>name.fathom.mmd</code>. That is the whole convention, and it fits whatever the folders hold: a
            handbook, a set of procedures, the plans for a building, a novel's plot.
          </p>
          <p>
            In a codebase the diagrams sit beside the code they describe, so the diagram for a module changes in the
            same commit as the module, and git shows what changed in the picture as well as in the text.
          </p>
          <Code code={LAYOUT} label="Example repository layout" />
        </section>

        <section id="use" aria-labelledby="use-title">
          <h2 id="use-title">Use it</h2>
          <div class="cards two">
            <article class="card">
              <h3>SolidJS</h3>
              <p>The viewer is a Solid component. It loads Mermaid, and each diagram, only when needed.</p>
              <Code code={SOLID} />
            </article>
            <article class="card">
              <h3>Any page</h3>
              <p>The same viewer as a custom element, for sites that do not use Solid.</p>
              <Code code={ELEMENT} />
            </article>
            <article class="card">
              <h3>Check</h3>
              <p>
                The checker finds Mermaid syntax errors, broken dives and misnamed nodes, and diagrams that fell behind
                the files they describe. <code>fathom diff</code> lists what changed between two versions.
              </p>
              <Code code={CLI} />
            </article>
            <article class="card">
              <h3>OpenCode</h3>
              <p>
                The plugin teaches the agent to keep diagrams current as it works, shows them beside the session, and
                colors what each change did to them.
              </p>
              <Code code={OPENCODE} />
            </article>
          </div>
        </section>
      </main>

      <footer>
        <p>
          This site and the code behind it are described in Fathom. <a href="./fathom/">Dive into the repository</a>, or read
          the source on <a href={REPO}>GitHub</a>.
        </p>
      </footer>
    </>
  )
}

render(() => <Home />, document.getElementById("app")!)
