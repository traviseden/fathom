---
name: Fathom review
description: Review what a commit, a range of commits, a branch or a pull request changed in the project's structure, using its Fathom diagrams. Use when asked what changed in a commit or since one, to review or summarize a branch or pull request, to fetch a branch and look through its changes, or to show a diagram diff from the project's history.
---

# Reviewing changes through Fathom diagrams

A project's Fathom diagrams (`fathom.mmd`, `*.fathom.mmd`) are committed with
its code, so their history shows how the structure changed: which components,
edges and notes a commit added, removed or reworded. Use that to review work
at the level of structure before reading it line by line. For writing and
updating diagrams, use the Fathom skill instead.

## Get the commits

The comparison reads from git and never touches the working tree. Fetch what
you need. Do not check it out, stash, or switch branches unless the user asks
you to run the code.

```sh
git fetch origin                                   # every branch
git fetch origin feature-x                         # one branch, then name it origin/feature-x
git fetch origin pull/123/head:pr-123              # a GitHub pull request, then name it pr-123
gh pr view 123 --json baseRefName,headRefName      # which branch it targets
```

Fetching changes nothing the user is working on. If the fetch fails (no
network, no remote, no access), say so and work with the refs that exist
locally: `git branch -a` lists them.

## Pick the comparison

Call the `fathom_diff` tool. Without the tool, `npx -p @fathom-fly/core fathom diff`
takes the same choices as flags (`--commit`, `--base`, `--head`, `--fork`).

| The user asks about | Input |
| --- | --- |
| Uncommitted work | nothing |
| One commit | `commit: "a1b2c3d"` (or `HEAD`, `HEAD~2`) |
| Everything since a commit, tag or release | `base: "a1b2c3d"` |
| The last few commits | `base: "HEAD~3"` |
| Between two commits or tags | `base: "v1.0"`, `head: "v1.1"` |
| A branch or pull request | `base: "main"`, `head: "origin/feature-x"`, `fork: true` |
| The current branch, before opening a pull request | `base: "main"`, `fork: true` |

Use `fork: true` whenever the question is what a branch did. Without it the
comparison also counts everything that landed on the base branch since the
branch left it, shown backwards as if the branch had undone it.

To find the commits worth looking at, `npx -p @fathom-fly/core fathom log`
lists only those that changed a diagram. For a range with several of them, run
the range first, then single commits where you need to know which one did what.

## Read the result

```
packages/api/fathom.mmd: modified
  + node queue
  - edge api → db
  ~ node worker (label)
  ~ note or dive on auth
packages/api/src/retry.fathom.mmd: added
2 diagrams changed on origin/feature-x since it left main
```

- `+` added, `-` removed, `~` changed. A node line names its id, an edge line
  its two ends.
- `note or dive on x` means the `@info` text or the `@dive` target of node `x`
  changed. Read the diagram file at both versions to see how:
  `git show <ref>:<path>`.
- `page note` means the diagram's `@note` changed.
- `added` and `removed` are whole diagram files. Read an added one in full.
- `(comments, @covers or layout only)` means nothing a reader sees changed.

Diagrams are compared by what they draw, so reordered lines are not a change.

## Check the diagrams against the code

A diagram diff shows what the author says changed. Confirm it before you rely
on it, in both directions:

1. For each structural change the diff lists, find it in the code diff:
   `git diff <base>...<head> -- <directory of the diagram>`.
2. Look for structure that changed with no diagram change. `git diff --stat
   <base>...<head>` shows where the code moved. A directory with a new
   module, route, table or dependency and an untouched `fathom.mmd` is a
   finding: the diagrams fell behind. If the branch is checked out,
   `fathom_check` with `changed: true` lists such diagrams for uncommitted work.

## Show the user

The tool's result ends with a `Viewer:` link. It opens the diagram viewer on
the same comparison: added nodes and edges green, changed ones amber, removed
ones red in the Before view, and an amber badge on every node that leads down
to a change. If you have a browser tool, open the link beside the conversation
so the user can look through it. Otherwise give them the link. It works only
on this machine and stops working when OpenCode restarts, so do not put it in
a commit message, a pull request or a file.

The viewer's menu at the bottom left switches between commits and branches, so
the user can go on from there without you.

## Report

Lead with what changed in the structure, in the user's terms, not with the
list of files: "adds a retry queue between the API and the worker, and drops
the direct database edge". Then say what you verified in the code, what the
diagrams claim that you did not verify, and where code changed with no
diagram update. Quote the diff lines when precision matters. If nothing
changed in the diagrams, say that, and say whether the code suggests
something should have.
