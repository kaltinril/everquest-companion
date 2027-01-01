---
name: community-release
description: Cut and publish a community build of EQ Legends Companion to the fork's GitHub Releases page (kaltinril/everquest-companion). Use when the owner asks to release, publish, ship, cut a build, make a new version, or tag a community build.
---

# Release a community build

GitHub Actions (`.github/workflows/community-release.yml`) builds and publishes the release when a `community-<version>` tag is pushed on a
`main_community` commit; when that run is green, `community-linux.yml` starts by itself and adds the Linux files. Nothing is built on the owner's
machine. This skill is the procedure, and its step numbers are the ones to cite;
`docs/community/RELEASING.md` holds the reasons, what the workflow does and code signing.

**Every platform we ship, every release: Windows and Linux** (owner, 2026-12-28). The owner's request to release covers them all. A release is marked
Latest only once all their files are on it, and it is done only when `scripts/community/release-complete.sh` passes (section 6).

**The release is published NOT marked Latest.** Every install updates itself from the release marked Latest, so promoting it (step 4) reaches
players within hours and has no undo (`allowDowngrade` is off). **The owner's request to release covers that too:** the agent promotes in the same
session, without asking or waiting, once the staged check passes and any test of its own is done (step 4).

Players see **EQ Legends Companion CE (Community Edition)**, version `0.1.N`; the installer is `everquest-companion-ce-Setup-<version>.exe`. The appId,
exe name, package name, folders and `test.yml` keep the word "test" for good (RELEASING.md, "The name changed; the ids did not"). Never tidy
them.

Two scripts do the mechanical steps, each with `--dry-run`: `scripts/community/release-bump.sh` (steps 1.4 to 1.6) and
`scripts/community/release-tag.sh` (steps 1.7 to 3). Every check below is in them; the by-hand commands are the fallback.

## 0. Before anything

1. **Only on the owner's explicit word to make a GitHub release, and the owner's own request is that word.**
   - A message that asks for a release ("create a release", "release it", a multi-step request that ends in one, the nightly wrap-up "get us
     finalized, so we can do a release ... and shut my computer down") means: run the whole chain, through the tag, the watched runs,
     marking it Latest and the last check, **without a confirming question**, even when the owner has gone. A release that stopped to ask sat unpublished all night.
   - **Never ask "release now?" unprompted.** Until the owner's own words ask for one, nothing public is made.
   - Not the word: "build it", "run it", "load it", a yes to a question about something else, or a question about status ("did the release go
     out?"), which gets an answer and no action.
   - Say "GitHub release" for this (public; every tester's install updates) and "local build" for what stays on the owner's PC.
   - The same word covers marking it Latest (step 4). If the owner says to hold it or not to promote it, that wins: it stays not Latest.
2. **The GitHub pack compare and a delta scrape first, always, both** (owner): `bash scripts/community/wiki-delta.sh` from the main clone, merged
   (the `wiki-delta` skill). By hand: `npx tsx scripts/eoz-compare.mts`, the delta with `--titles-from-compare`
   (`docs/community/agent/DATA_REFRESH.md`), then `npx tsx scripts/eoz-compare.mts --release`, which exits 1 while anything is behind. The
   pack's age never stands in for the delta.
   - **Fresh at release prep, not "once a day"** (owner). Look at the last `Delta scrape <date>` commit on `main_community`
     (`release-bump.sh --dry-run` prints its age and warns from 3 hours). When it is hours old, or the wiki has been busy, run the delta again
     as the first prep step, then its quest review and the guides. A release ships the wiki as it stands today.
   - **One release-prep branch** (DATA_REFRESH.md, "One release-prep branch"): the delta with `wiki-delta.sh --no-merge --no-dry-run`; then on
     `delta-<date>` the quest review, the guides (step 0.3) and the developer's route (step 0.4), one commit each; then one gate on the tip,
     `delta-gate.sh --final delta-<date>` (`--rerun` after a fix). A `--no-ff` merge into a trunk that has not moved since has the tip's tree, so
     step 1.3's gate runs nothing. If the trunk moved, merge and gate as step 1.3 says.
   - **The quest review** of the delta's new and changed quest pages (the `quest-review` skill) is in before the tag. The review of the delta
     that stands counts. Only if it cannot run does the release ship without it: a changed page then shows its rule-read version.
3. **The two tradeskill guides, after the delta** (owner): `npx tsx scripts/community/guides-pull.mts` in a work tree
   (`docs/community/agent/DATA_REFRESH.md`, "The two tradeskill guides"; the `wiki-delta` skill's "After" has the three outcomes). A refused pull does
   not stop the release: it ships the last good copy, and the owner is told what was refused.
4. **The Leveling guide's Developer's route, from the owner's own log** (owner: it must match the owner's "My log" at each release). Regenerate
   `src/renderer/src/data/levelingDevRoute.json` with `scripts/community/dev-route.mts` in a work tree (the command, the parity build it needs and the
   archives to skip: `docs/community/agent/areas/leveling.md`, "The developer's route is GENERATED"): the owner's main character's archives oldest
   first, then its live log, read-only.
   - Never hand-edit rows. It adds only the play since the last run, up to the last ding or `/who`; the `about` span ends there. Commit, merge.
   - Never pass `--full` (a recount) without the owner's word. A run that refuses to write because counted rows would shrink is a failed run.
   - A failed run does not stop the release: it ships the last file, and the owner is told.

## 1. Before the tag

1. **Read the previous build's notes** (`git log -E --grep="^(Community|Test) build " -2 main_community`): what players were told, and what testers
   caught last time.
2. **No finished work is left unmerged.** `git worktree list`, and the unmerged branches that are not retired (a retired one carries `RETIRED.md`;
   RULES.md rule 9):
   `for b in $(git branch --no-merged main_community --format='%(refname:short)'); do git cat-file -e "$b:RETIRED.md" 2>/dev/null || echo "$b"; done`.
   A finished, gated work branch is merged first, or the owner is told why not. (`release-bump.sh` and `release-tag.sh` print the same list.)
   `.claude/worktrees/delta-gate` (detached) is the delta gate's own, not leftover work.
   **Open issues too** (owner): `gh issue list --repo kaltinril/everquest-companion`; tell the owner which issues this release closes and which stay
   open (WORKFLOW.md, Owner rulings, "Review open issues").
3. **Start the gate now, in the background, before the notes and the bump** (RULES.md rule 11): once the trunk holds the release's last merge
   other than the bump, `bash scripts/community/release-gate.sh` on `main_community` (Node 24 first on PATH, /c/ form).
   - After a release-prep branch gated with `--final` and merged into an unmoved trunk (step 0.2) it finds that tree green and returns at once.
   - It runs typecheck then lint, `known-reds.sh` then `cargo test --workspace` (only when an engine input changed since the previous
     `community-*` tag), and the whole e2e suite, all at once: 10 to 17 minutes.
   - **Each red prints as its lane reports it** (`RED so far (<lane>): ...`): hand each to a parallel helper on a work branch at once. A test that
     failed under load runs again alone at the end, so a "so far" red may still end as flaky.
4. **Write the notes, and only once the trunk is final.** Every other change of the release is merged before the bump, late fixes included: a
   fix merged after it means the full gate again (10 to 17 minutes) in place of the 5 minute carry.
   - Draft with `bash scripts/community/release-bump.sh --draft-notes --out <scratch file>`, add the lines waiting in
     `docs/community/NEXT_RELEASE.md` (empty that file in the same branch), and rewrite them for players.
   - Shape: a `NEW IN 0.1.<N>` label, then **only what changed since the previous version**, then the known issues; short. Never repeat the
     cumulative "what this build adds" list: test.20 carries it, and the publish script links to it.
   - The title is one line, `<one line>` of `Community build 0.1.<N>: <one line>`.
5. **The bump, in one call: `bash scripts/community/release-bump.sh --title "<one line>" --notes <file>`** from the main clone, in the background
   (`--dry-run` first: every check, nothing written).
   - It stops on: not the main clone or `main_community`, uncommitted changes, not Node 24, a version not newer, an existing tag or notes commit,
     notes without their `NEW IN` line or with the cumulative list, package files changing more than their version lines, or **a sell warning
     lost** since the release marked Latest (`npx tsx scripts/community/sell-warnings.mts`; QUEST_REVIEW.md, `loss`). Run that check right after the quest
     review, and ask the owner about a loss players would feel **before** releasing: a build that only listed one as a known issue was taken
     back.
   - It prints the delta's age, unmerged branches and the gate's state.
   - Then it makes the worktree `release-0.1.N`; one commit `Community build 0.1.<N>: <one line>` with only the version lines and the notes as its
     body (`--version` names another version); a commit `What's new: 0.1.<N>` with `src/shared/communityReleaseNotes.ts`, generated by
     `node scripts/community/community-release-notes.mjs`; the check that the carry will stand; the `--no-ff` merge; the clean-up; and step 6
     (`--no-carry` leaves that to you).
   - **The Mac banner** (delete this line with the banner's code): 0.1.91 was the last version with it; nothing to set at a bump (RELEASING.md, "The
     experimental Mac build").
   - **To correct notes already pushed:** a new empty commit (`--allow-empty`) with the full notes, never an amend, and generate What's new again.
     The publish script takes the newest notes commit for the version.
6. **The carry: `bash scripts/community/release-gate.sh` again**, as soon as the bump is merged (`release-bump.sh` runs it last).
   - It waits for step 3's gate, then carries its green result to the bumped tree when every change since is the version, the What's new notes or
     docs. It still runs typecheck, lint, the whole unit suite and the e2e specs that show the version or the notes: about 5 minutes. Anything
     else changed runs the full gate, and the script names the file. (0.1.99 to 0.1.100 changes the version's length and does not carry.)
   - `--plan` prints which it will be; `--status` reads the stamp.
   - **On a red:** fix on a work branch, merge, then `--rerun`: typecheck, lint, unit again, and of cargo and e2e only what was red or what the fix
     can have changed. Never re-run the whole gate by hand after a test-only fix.
7. **Push** `main_community` to `origin` (never `upstream`): `release-tag.sh` does it first. No cache step is needed.

## 2. The tag

One call, from the main clone on `main_community`: `bash scripts/community/release-tag.sh` (`--dry-run` first). It stops unless the notes commit is on
the trunk, What's new names the version, the trunk's tree is green (a carried stamp counts) and the tag is new here and on `origin`. Then it pushes
`main_community`, tags, pushes the tag and watches both runs (step 3; `--no-watch` returns after the push). By hand:

```
v=$(node -p "require('./package.json').version")
git tag "community-$v" main_community
git push origin "community-$v"
```

The tag must be exactly `community-<package.json version>`; the workflow stops otherwise. **Never a `v*` tag:** on an older commit, or on `main`, it starts
the original's release job.

## 3. Watch it

`release-tag.sh` watches the Windows run the tag started, then the Linux run that follows it, then runs `release-complete.sh --staged`. Exit 0: every
platform's files are on the release. **Exit 3: Windows is fine, Linux is not; go to section 5, "The Linux run".** By hand, Windows first:

```
gh run list --repo kaltinril/everquest-companion --workflow community-release.yml --limit 1
gh run watch <id> --repo kaltinril/everquest-companion --exit-status
gh release view "community-$v" --repo kaltinril/everquest-companion
```

About 8 to 12 minutes. The checks run beside the build, and nothing is published unless they succeed. The last job, "Verify the published release"
(`scripts/community/verify-release.sh`), downloads the release as GitHub serves it and checks its five assets, their hashes and versions, and that it is
not marked Latest. **Do not download or check the assets by hand:** `gh run watch --exit-status` exiting 0 is the check. On a red, read that job's log
(`gh run view <id> --log-failed`); the release exists but no install has it (section 5, "After publishing, before promoting").

Then Linux, about 5 minutes. It appears by itself within a minute of the green Windows run, titled `community-linux community-<version>`:

```
gh run list --repo kaltinril/everquest-companion --workflow community-linux.yml --limit 3
gh run watch <id> --repo kaltinril/everquest-companion --exit-status
bash scripts/community/release-complete.sh --tag "community-$v" --staged
```

The last command must print `READY TO PROMOTE`. A green Linux run alone is not the check: one started by hand without `publish=true` is green and adds
nothing.

**Mac is not waited for.** `community-mac.yml` starts by itself beside the Linux run and adds an Apple Silicon and an Intel dmg and zip when each is ready.
`release-complete.sh` names them in `info:` lines only. Red, slow or missing Mac files never hold back Latest (RELEASING.md, "The experimental Mac build").

## 4. Test what needs it, then mark it Latest

**The test install is needed only when the installer or the update path changed** since the previous release (owner-approved). Check:

```
prev=$(git describe --tags --abbrev=0 --match 'community-*' "community-$v^")
git diff --name-only "$prev" "community-$v" -- electron-builder.yml build/ \
  $(git grep -l -e electron-updater -e autoUpdater -- src/main)
git diff "$prev" "community-$v" -- package.json | grep -E '^[-+] *"electron(-builder|-updater)?":'
```

- Anything printed: **the agent does the test itself, now**, on GitHub's clean Windows runner. It is the one pause between the release and Latest, and
  it never waits for the owner. **Never install, start or remove the packaged app on the owner's PC.**

  ```
  gh workflow run installer-test.yml --repo kaltinril/everquest-companion --ref main_community -f tag="community-$v"
  gh run list --repo kaltinril/everquest-companion --workflow installer-test.yml --limit 1
  gh run watch <id> --repo kaltinril/everquest-companion --exit-status
  ```

  - About 3 minutes (0.1.89, the first run, 2026-12-28); the run is stopped at 45. The run is titled `installer-test community-<v>`; its page shows every check as PASS or FAIL.
    `RELEASING.md` step 6 says what it checks.
  - Exit 0: mark it Latest. **A FAIL: read the log (`gh run view <id> --log-failed`).** The app or the installer is at fault: leave it not Latest and tell
    the owner what failed. The test itself is at fault (GitHub down, a download that timed out): run it once more.
  - **Not covered, so say so in the release report:** SmartScreen and the browser's warning, antivirus programs, the installer's own windows and questions
    (it runs silently), Windows 10 and 11 themselves (the runner is Windows Server) and real players' settings and logs. That does not hold the release.
- Nothing printed: skip it and say so in the release report ("installer and update path unchanged since <prev>; the test install was skipped").

**Then mark it Latest, in the same session, without asking** (owner, 2026-12-28: "I almost never am up so always mark latest, unless you yourself are
going to do testing between release and marking latest"). **Only when the check passes:** while the Linux files are missing it stays not Latest (section 5,
"The Linux run"), unless the owner, told so, says to promote without them.

```
bash scripts/community/release-complete.sh --tag "community-$v" --staged &&
gh release edit "community-$v" --repo kaltinril/everquest-companion --latest
```

Then run the last check (section 6).

## 5. If it fails

- **Before "Publish the release":** nothing is public. Fix on a work branch, merge, push, then move the tag only if it was never published:
  `git push origin :refs/tags/community-$v`, `git tag -d community-$v`, tag again, push again.
- **The Linux run is red, or never appeared** (`release-tag.sh` exit 3). The Windows release stands, not Latest; players keep the previous one.
  1. Read it: `gh run view <id> --repo kaltinril/everquest-companion --log-failed`.
  2. Try again: `bash scripts/community/release-tag.sh --linux` (it starts `community-linux.yml` for this version with `publish=true`, watches it and
     checks the release).
  3. Still red: **tell the owner plainly** that the release has no Linux files, why, and that it is not Latest. The owner chooses: wait for a fix in
     the next version, or mark it Latest without Linux (Linux players' update check then fails until a release has the files). Never finish
     silently.
- **The Mac run is red.** The release is not held back. Read the log (`gh run list --repo kaltinril/everquest-companion --workflow community-mac.yml --limit 3`,
  then `gh run view <id> --log-failed`). "The job was not acquired by Runner": GitHub had no Mac free, and it
  asks again by itself for up to 6 hours, in new runs titled `(..., ask N)`; leave it. After that, or when a download failed, run it again with
  `gh workflow run community-mac.yml --repo kaltinril/everquest-companion --ref main_community -f tag="community-$v" -f chip=both -f publish=true` (or
  `chip=intel`, `chip=apple-silicon`); it never replaces a published app file. A fault in the app or script: the next version fixes it. Tell the owner either way.
- **After publishing, before promoting** (a red verify job, or the agent's own test failed): no install has it. Leave it unpromoted, tell the owner, and fix
  it in the next version.
- **After promoting:** a mistake is fixed by the next version (`0.1.N+1`), never by replacing an asset someone may have downloaded. Deleting a release is
  the owner's call.
- **`known-reds.sh` stops:** a new failing test that fails again alone is a real regression; a known red that now passes means
  `scripts/community/known-reds.txt` should shrink (a work branch off `main_community`).

## 6. After

**The last check, before calling the release done and before any issue is closed:**

```
bash scripts/community/release-complete.sh --tag "community-$v"
```

It must print `COMPLETE`: the release is Latest, every platform's files are on it, and each update feed names this version at the URL the app reads.
Each `MISSING` line names what is not there; fix it (section 5) or tell the owner. Right after promoting or uploading, GitHub can serve the old answer
for a few minutes: run it again. A release left not Latest (the owner said to hold it, its test failed, or Linux is still red) is not done: report it as
"staged, not done", with the reason.

Its `info:` lines say which Mac files are there. Report them too: both chips, one, or none yet and why (often: still asking GitHub for a Mac). Missing ones do not make the release incomplete.

Tell the owner the release URL (`https://github.com/kaltinril/everquest-companion/releases/latest` once promoted) and the run URL. The record of
releases is GitHub itself (`gh release list --repo kaltinril/everquest-companion`); nothing goes to an agent's private memory. The issues this release
fixed get their reply and close once that check passes, not before it shipped (owner), once the owner gives the word: short, per WORKFLOW.md, Owner's working
preferences, "Issue replies".

**Clean up the build and test data** (owner: only on a release, and keep the build data while it is used every day). In the main clone:

1. `bash scripts/community/target-trim.sh`: cleans the main clone's `engine/target` and the delta gate's `.claude/worktrees/.gate-engine-target` only when
   one is over 20 GB, so the next `cargo test` stays warm (WORKFLOW.md, "Engine target size"). Report each size it prints.
2. Delete `tests/e2e/artifacts/*` older than the release's own gate run.
3. List `.claude/worktrees/*` folders that `git worktree list` does not register, and any registered worktree whose branch is merged into
   `main_community`, with their sizes. **Delete only what this session made, or what the owner confirms:** another session may be using a worktree. Unlink a
   `node_modules` junction before removing its worktree (WORKFLOW.md).
4. Tell the owner how much space was freed.

## Fallback: publish from the owner's machine

`npm run dist` in the main clone (never a junctioned worktree), then `bash scripts/community/publish-release.sh` (dry run) and `--publish`, then step 4.
Same checks, same assets; use it only when Actions is unavailable. Such a release cannot get Linux files (`publish-linux.sh` wants a green Windows
run), so step 4's check fails: tell the owner, who chooses whether to mark it Latest without them.
