---
name: Fathom
description: Read and update the project's Fathom diagrams, nested Mermaid files (fathom.mmd, *.fathom.mmd) that sit beside the code they describe. Use when a change adds, removes, renames or rewires a component, route, table, state or dependency, when asked how the system fits together, or when asked to diagram part of the codebase.
---

# Fathom diagrams

Fathom diagrams are ordinary Mermaid files with a few comment directives. A
node can open another diagram (`@dive`) or a short note (`@info`), so the
project is described as a tree: an overview at the root, and more detail the
deeper a reader dives. People browse them in a viewer. You read and edit them
as text.

## Where diagrams live

Diagrams sit beside the code they describe.

- `fathom.mmd` at the project root is the entry point.
- `fathom.mmd` in a directory is that directory's diagram.
- `<name>.fathom.mmd` is an additional diagram in the same directory, for
  example `checkout.fathom.mmd` for one page's state machine.

Only these two file names are picked up.

## Directives

Directives are Mermaid comments. Put them after the diagram body.

```mermaid
flowchart LR
  web[Website] --> api[API] --> db[(Database)]

  %% @title Infrastructure
  %% @note Everything runs in one region. Visitors only reach the website.
  %% @dive web ./apps/web
  %% @dive db ./packages/db/schema.fathom.mmd
  %% @info api Stateless HTTP service. Sessions live in a signed cookie.
  %%   - Indented comment lines continue the note.
  %%   - Notes are Markdown: lists, `code`, **bold**, [links](https://example.com).
  %% @covers apps/** packages/db/**
```

| Directive | Meaning |
| --- | --- |
| `%% @title <text>` | The diagram's name in the breadcrumb trail. One per file. |
| `%% @note <markdown>` | Introduces the diagram, in a panel beside it. One per file. |
| `%% @dive <node> <path>` | Clicking `<node>` opens the diagram at `<path>`. |
| `%% @info <node> <markdown>` | Clicking `<node>` opens a note. |
| `%% @covers <glob> ...` | Source files this diagram describes. |

Rules:

- `<node>` is the id Mermaid uses, not the label: in `api[API server]` the id
  is `api`. It can be a flowchart node or subgraph, a state, an entity, a class
  or a sequence participant.
- `@dive` paths are relative to the file that contains them. A path that starts
  with `/` is relative to the project root. A directory path means the
  `fathom.mmd` inside it. Paths cannot contain spaces.
- A node has either `@dive` or `@info`, never both: clicking it dives, so the
  note would not show. Put what a reader should know about a dive node in the
  `@note` of the diagram it opens.
- A note (`@note` or `@info`) continues on following comment lines that are indented by two or more
  spaces after `%%`. A continuation line holding only a dot (`%%   .`) starts a
  new paragraph. Any other line ends the note.
- Never write a bare `%%` line. Mermaid does not treat it as a comment.
- `@covers` globs are relative to the diagram's directory.

## Reading

To learn how part of the system works, start at the root `fathom.mmd` and
follow `@dive` paths toward the area you need, instead of reading every
diagram. Diagrams can be out of date: confirm against the code before you rely
on a detail.

## When to update

After changing code, update a diagram when the change alters something a
diagram shows or should show:

- a component, service, package, route, page, table, state or event was added,
  removed or renamed
- a dependency or data flow between two of them changed
- a fact stated in a `@note` or `@info` is no longer true

Do not update diagrams for changes they do not show, such as a bug fix inside
a function, a refactor that keeps the same structure, styling or tests.

Run `fathom_check` with `changed: true` to list the diagrams whose `@covers`
globs match the files you changed. Treat that list as candidates to review,
not as edits to make: read each one and change it only if it is now wrong.

## Writing

- Pick the diagram type that fits the content: `flowchart` for structure and
  data flow, `stateDiagram-v2` for behavior over time, `erDiagram` for data
  models, `sequenceDiagram` for a conversation between parts, `classDiagram`
  for types.
- Keep each diagram to about 5 to 12 nodes. When one grows past that, move a
  cluster into its own diagram and `@dive` into it.
- Use `@info` when a few sentences will do. Use `@dive` when the detail has
  structure of its own.
- Use `@note` for a few sentences that help before looking at the diagram:
  what it shows, or a fact that no single node carries. Leave it out when the
  title says enough.
- Give every diagram a `@title` and, when it describes specific source files,
  a `@covers`.
- Use short stable ids (`api`, `orders`, `checkout`) and put the wording in
  labels. Other diagrams and directives refer to ids, so renaming one means
  updating its directives.
- When you add a diagram, add a `@dive` to it from its parent, so it can be
  reached from the root.
- When you delete or move a diagram, fix every `@dive` that pointed at it.
- Describe what the code does now. Leave out plans and history.

## Always check

After editing any diagram, run the `fathom_check` tool and fix what it
reports. If the tool is not available, run
`npx -p @fathom-fly/core fathom check` in the project root. It reports:

- Mermaid syntax errors
- `@dive` targets that do not exist
- `@dive` and `@info` node ids that are not in their diagram
- nodes with both a `@dive` and an `@info`
- malformed directives
- diagrams that nothing dives into (a warning)

A task that changed diagrams is not finished until the check reports no
errors.

With `changed: true` the tool also lists what changed in the diagrams since
the last commit (`fathom diff` on the command line): nodes, edges, notes and
dives added, removed or changed. Read it before you finish. It is the quickest
way to see that the diagrams now say what you meant, and you can quote it when
you report what you did. The user sees the same changes colored in the
diagram viewer.
