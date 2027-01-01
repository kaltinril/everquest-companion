# How the fork is run

This repo (`kaltinril/everquest-companion`, git remote `origin`) runs EQ Legends Companion as its
own project on one trunk, `main_community`. It began as a fork of `jmoyers/everquest-companion`; the
creator is no longer active on it, and nothing here tracks the original repo or waits on it
([The original repo](#the-original-repo), last section).

**The goal** (owner, 2026-12-22): "I want us to be the #1 app, accurate, efficient, fast, and easy
to use but with the option to be as detailed as users want." Accuracy first, nothing that slows the
app, a simple first view with detail on request, and an interface that stays where players left it:
new work adds onto existing screens rather than moving them ([RULES.md](RULES.md), rules 22 and 23).

Read [RULES.md](RULES.md) before touching any branch. [ADOPTIONS.md](ADOPTIONS.md) records every
outside pull request that was vetted, adopted or deferred. [ISSUES.md](ISSUES.md) records the issues that are
not on this repo's GitHub (offline ones, the original repo's sweep) and what became of them; an
issue on this repo's GitHub is its own record (RULES.md rule 12).
[requirements/](requirements/) holds each feature area's list of what was asked for (rule 19).
[RELEASING.md](RELEASING.md) is how a build reaches the fork's Releases page.
[BRANCHES.md](BRANCHES.md) is the list of known test reds, and the pull requests the retired branches opened.
[agent/](agent/INDEX.md) is the working manual for AI agents.

## How to work in this fork

The same steps for people and agents:

1. **Set up:** Node 24 exactly (Node 22 gives hundreds of false test failures; on Windows
   `winget install --id OpenJS.NodeJS.24 -e`, since winget's LTS package is a newer Node), Rust via
   rustup (`winget install --id Rustlang.Rustup -e`; it needs Visual Studio's C++ build tools), then
   reopen your terminal or editor so it finds them, and run `npm ci`, then `npm run deps:electron`
   (`npm ci` does not download Electron; `.npmrc` explains why). The first `npm run dev` builds the
   data engine, which takes a few minutes. Run the tests from Git Bash, not PowerShell 7: started
   from pwsh 7, `tests/devCaches.test.mts` fails with nothing wrong in the code
   ([agent/WORKFLOW.md](agent/WORKFLOW.md), Environment, has this and the rest of a new PC).
2. **Make a work branch and worktree off `main_community`:**
   `git worktree add -b <name> .claude/worktrees/<name> main_community`. Never commit to `main`,
   and never work in the main clone, where the dev app rebuilds on every file that changes.
   Nothing is created beside the repo folder.
3. **Write down the ask first.** A feature's requests go in `requirements/<feature-area>.md`
   before any code. Check every row before changing a feature.
4. **Keep it small.** Change only what the feature needs and match the code around it.
5. **Gate it, scoped to the change** (RULES.md rule 11): `npm run typecheck`, `npm run lint`, and
   on Node 24 only the unit test files that touch what changed. Cargo tests only when
   `bash scripts/community/engine-changed.sh` prints yes, and then only for the crates touched.
   The full suite runs once on the trunk after the last merge of the night, or on GitHub, and before
   a release. No test is a known red, so any failure is a regression
   (BRANCHES.md).
6. **Merge it:** close the dev app and merge the work branch into `main_community` from the main
   folder. A merge whose tree equals the gated tree is not gated again; one that brought in other
   work is. Then remove the worktree and the work branch (rule 18).
7. **Push after testing:** once the owner has tried it in the app, push `main_community` to
   `origin`. Never to `upstream`.
8. **Write a note only when a later developer needs it** and the code cannot say it
   ([agent/WORKFLOW.md](agent/WORKFLOW.md), "Notes: when to write one"). Most work needs none.

## At a glance

![How the project is run: main_community is the trunk; every change is a short-lived work branch off it, gated, merged back and removed; a community tag on main_community builds a release; the original repo is a frozen reference from which nothing is synced](fork-workflow.svg)

The picture is [fork-workflow.svg](fork-workflow.svg), plain SVG, so a change to the process is a
change to that file in the same commit.

## Why

1. **One trunk is fast.** Until 2026-10-26 every change was its own branch off `main`, kept so it
   could go back to the creator as a pull request, and `main_community` was rebuilt from about
   seventy of them. That cost a branch, a recipe line and a merge per fix, and conflicts between
   branches that touched the same files.
2. **The original is a frozen reference, not something to track.** Its `main` has not moved since
   2026-09-03 and the trunk is over 9,000 commits past it, so no sync is routine work.
3. **Outside code stays untrusted.** Whatever comes from outside, a pull request on this repo or
   anything the owner asks for from the original, is read in full before it merges (RULES.md,
   rules 5 to 8).

## The branches

| Branch | Lifetime | Purpose |
|---|---|---|
| `main_community` | forever | The trunk. Every change lands here; the dev app runs it and every test build and release is cut from it. The fork's default branch on GitHub, so its root `README.md` is the front page. |
| `main` | forever | A frozen copy of the original repo's `main` (last commit 2026-09-03), kept as a reference. Never committed to, never synced as routine work (rule 2). Pushed to `origin` only, never to `upstream`. |
| work branches | one job | A short-lived branch off `main_community` in its own worktree; merged back, then deleted with its worktree. |
| retired branches | kept | Every other branch, retired on 2026-10-26 with a `RETIRED.md` note: the old feature branches, `catch_all`, `main_community_rules`, `local-data-refresh`, `community_release_rules`, `test-neutering`, the `community/pr-*` copies. Never deleted, never merged again (rule 9). |

## Procedures

**Adopt a third-party PR.** A pull request opened on this repo: `gh pr list` lists them, and
`git fetch origin pull/<N>/head` puts its head at `FETCH_HEAD`, read-only. Vet it (RULES.md, rules
5 to 8), and report fix or new functionality to the owner before adopting anything. An adopted PR
goes through a `pr-<N>-review` branch off `main_community` (RULES.md rule 4, steps 1 to 5), never
the contributor's ref straight into the trunk: review and gate there, add the ADOPTIONS.md row,
merge into `main_community`, remove the review branch. The checklist is the `outside-pr` skill
(`.claude/skills/outside-pr/SKILL.md`). A pull request opened on the original repo is adopted the
same way, from its `upstream/pr/N` ref, and only when the owner asks (last section).

**Merge while the dev app is up.** `npm run dev` runs `electron-vite dev --watch` in this clone,
so every file a merge writes restarts Electron, and a merge burst relaunches the app on a
half-merged tree. Close the app before merging into `main_community`, and make sure the watcher
itself is gone: stopping the shell or task that started `npm run dev` can leave the
`node ... electron-vite.js dev --watch` process running, and it relaunches the app on its own.
Find it with `Get-CimInstance Win32_Process -Filter "Name='node.exe'"` and a
CommandLine match on `electron-vite`, stop that one process, and its Electron exits with it.
Relaunch after the merges with `node_modules/.vite` cleared.

**Background work while the owner uses the app.** The app's engine must announce itself within
10 seconds of launch. Parallel typecheck, test or cargo runs that pin the CPU at 100% make it miss
that, and the app then says the data engine "started but never answered" with nothing broken. While
the owner has the app open, run build and test work at a low priority, one job at a time. The
scripts the repo starts lower themselves; a hand-run cargo does not (agent/WORKFLOW.md, Gate, "Low
priority while the owner plays").

**Cut a test build.** Bump the version and write the tester notes as a commit on a work branch
off `main_community`, merge it, then `npm run dist`. Read the previous build's notes first; they
list what the testers caught. The installer is
`release/<version>/everquest-companion-ce-Setup-<version>.exe` in this clone, next to the
earlier builds (RULES.md, rule 17). `npm run dist` runs in this clone, never in a worktree (rule
16): a junctioned `node_modules` ships an asar missing dependencies. Before handing a build out,
`npx @electron/asar list release/<version>/win-unpacked/resources/app.asar` must list
`\node_modules\conf`; a build without it fails at launch. A GitHub release is RELEASING.md, on the
owner's word only (rule 10).

## The original repo

`jmoyers/everquest-companion` (git remote `upstream`) is a frozen reference. Its last release is
v1.16.0 (2026-09-04) and the last commit on its `main` is 2026-09-03. Nothing is synced from it as
routine work, nothing is offered to it, and nothing is ever pushed to it (RULES.md, rules 2, 4 and
9). The pull requests and issues the fork opened there earlier are left as they are.

**Look at it, when the owner asks.** `git fetch upstream` (read-only). It updates `upstream/main`
and, through the remote's second refspec `+refs/pull/*/head:refs/remotes/upstream/pr/*`, one
`upstream/pr/N` ref per pull request there. What the owner asks to take is read in full and
brought in on a work branch (rules 4 to 7), with its row in ADOPTIONS.md.

**`main` stays where it is.** It moves only if the owner asks for it to be brought up to the
original's, and then by fast-forward (`git fetch upstream main:main`), never by a commit;
`releaseNotes.ts` then follows rule 13. A push of `main` to `origin` starts `build.yml` (and
`infra.yml` or `pages.yml` when their paths changed): those workflows trigger on that branch and
live in `main`'s own tree. `main_community` has none of them.
