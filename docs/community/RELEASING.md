# Releasing a community build

How a build of EQ Legends Companion CE (Community Edition) goes from `main_community` to a download
link anyone can use, on the fork's own Releases page:
<https://github.com/kaltinril/everquest-companion/releases>. The build, the version bump, the notes and the
release all come from `main_community`, the trunk (RULES.md, rule 1).

## What a community release is

The `everquest-companion-ce-Setup-<version>.exe` installer that `main_community` produces, attached
to a GitHub Release on the fork. Versions are plain `0.1.N`, which sorts above the old `0.1.0-test.N`. Its
identity is what makes it safe to hand to strangers:

- **It installs beside the original app, not over it.** Its own appId, product name, install
  folder and settings.
- **It updates itself from this fork's Releases page, and only from it** (since test.20).
  `electron-builder.yml` points the app's updater at a generic feed,
  `https://github.com/kaltinril/everquest-companion/releases/latest/download/`, so an install reads
  `test.yml` from the release marked Latest here, downloads the newer installer quietly and applies
  it when the app closes. Nothing points at the original repo. The updates are unsigned, which is the
  same trust a manual download from this page has: the fork's GitHub account and HTTPS.
- **Telemetry and feedback are gone.** Nothing is sent to the original author's servers. Two features
  send to the wiki, both the player's own choice: Loot to the wiki, off until the player turns it on, and Publish to
  wiki in Wiki Gaps, one edit a click.
- **It is not code-signed yet.** The pipeline signs as soon as the owner adds six secrets
  ("Code signing", below); until then the browser warns that the file "isn't commonly downloaded"
  (Edge: **...**, **Keep**, then **Keep anyway**), and Windows SmartScreen says "Windows protected
  your PC" on first run; the player clicks **More info**, then **Run anyway**. The release body says
  so and links the player guide [docs/INSTALL.md](../INSTALL.md) (written by `publish-release.sh`,
  so every release carries it; the README's install step links it too).

The licences permit this (see [licenses/LICENSING.md](../../licenses/LICENSING.md)): the fork's own work is MIT, and the original code's
FSL-1.1-MIT allows redistribution for any purpose other than a competing commercial product.

## The name changed; the ids did not

Players see **EQ Legends Companion CE**: the title bar, tray, Start menu, Apps list and installer
file. These keep the word "test" for good, because every install in players' hands is matched on
them (the reasons are in `plans/BASICALLY_DONE/2026-11-19-own-project.md`, Part 2):

- `appId` `com.kaltinril.everquest-companion.test`, and no `nsis.guid`
- `executableName` `EQ Legends Companion TEST`, so the exe and uninstaller keep their file names
- the package name `everquest-companion-test`: the install folder and the updater cache (a one-click
  install is named after the package, so sharing the original's name meant sharing its folder)
- the settings folder `%APPDATA%\everquest-companion-test` (`PROD_DIR_NAME`)
- `channel: test`, so the update file is `test.yml` on every release

`tests/communityIdentity.test.mts` pins them. `publish-release.sh` runs
`scripts/community/check-release-identity.mts` on the build it is about to publish and stops if
`test.yml`, the exe name or the updater settings inside `win-unpacked` are wrong.

## Why the tag is `community-<version>`

A GitHub Release always creates a tag, and only `community-*` tags start a release: they match only
`community-release.yml`. Never a `v*` tag. A tag starts the workflows of the commit it points at, and an older
commit (or `main`) still holds the original's `build.yml`, whose `release` job runs on `v*`. That job expects
the original app's file names, so it would fail and publish nothing.

## Procedure

**The steps are the `community-release` skill's** (`.claude/skills/community-release/SKILL.md`),
and its numbers are the ones to cite: section 0 the gates before anything, 1.1 to 1.7 before the
tag, 2 the tag, 3 watching the run, 4 testing what needs it and marking it Latest, 5 failures, 6 after. This file keeps the
reasons, what the workflow does, and the numbered outline below, whose numbers scripts still cite
("RELEASING.md step 1"). Two scripts do the mechanical part, each with `--dry-run`:
`scripts/community/release-bump.sh` (skill steps 1.4 to 1.6, and `--draft-notes`) and
`scripts/community/release-tag.sh` (skill steps 1.7 to 3).

**Two gates come first** (owner, 2026-10-22: "i never told you to release something, we should
ALWAYS do a delta scrape before a release"): a release is cut only on the owner's explicit word to
release, and only after a delta scrape has brought the data up to today's wiki. The owner's own request
to release IS that word: the chain runs through the tag, the watched runs and marking it Latest without a
confirming question. Never ask "release now?" unprompted (skill step 0.1).

**The GitHub pack compare AND the delta, every release** (owner, 2026-10-25: "wiki github pack
from eoz and delta scrape should always run before a release"; "should run when i ask"): the
compare, the delta with `--titles-from-compare`, then the compare once more with `--release`, which
exits 1 while anything is behind (`wiki-delta.sh` does all three; DATA_REFRESH.md). No age of the
pack stands in for the delta. The same pair runs whenever the owner asks for a delta or a data refresh. At
release prep a delta that is hours old runs again (owner, 2026-12-09; skill step 0.2): a release never
ships hours-stale wiki data.

**The two tradeskill guides, every release, after the delta** (owner, 2026-11-20: "as part of the
delta refresh we do from the wiki every time we release can we do a fresh pull from the google
sheets"): `npx tsx scripts/community/guides-pull.mts` in a work tree off `main_community`, once the
delta has merged (DATA_REFRESH.md, "The two tradeskill guides"; its three outcomes are in the
`wiki-delta` skill, "After").

**Why the gate starts before the bump** (owner, 2026-12-14: "how come it takes us 2-4 hours to get a
release out"; 2026-12-15: "as long as it doesn't miss something"): `release-gate.sh` runs every lane
at once (10 to 17 minutes) on the final trunk while the notes are written. The bump then changes only the
version, the notes and docs, which `release-carry.mts` proves from the changed lines, so the green result
carries to the bumped tree and only typecheck, lint, the unit suite and the version specs run again (about
5 minutes). Anything else merged after the bump makes the full gate run again, so the bump waits for the
final trunk (skill step 1.4). The delta, its quest review, the guides and the developer's route can ride one
branch gated once on its tip (`delta-gate.sh --final`; agent/DATA_REFRESH.md, "One release-prep branch";
skill step 0.2).

**Pushing branches never releases anything** (owner, 2026-10-08). Only the `community-*` tag starts
`community-release.yml`, which builds and publishes on GitHub; nothing is built on the owner's machine.
Pushing `main_community` starts only the informational "Cross-platform tests (beta)" below, so it is pushed
whenever the work is done and tested.

The outline, each step pointing at the skill:

1. **Prepare, gate, bump, carry:** skill steps 1.1 to 1.6 (the previous notes, unmerged work, the
   gate started on the final trunk, the notes, `release-bump.sh`, the carry and `--rerun` after a
   red). The notes commit `Community build 0.1.N: <one line>` is the release body players read, and
   `src/shared/communityReleaseNotes.ts` (What's new) is generated from it.
2. **The owner's word:** skill step 0.1.
3. **Push** `main_community` to `origin`: skill step 1.7 (`release-tag.sh` does it first).
4. **Tag and push the tag:** skill section 2 (`release-tag.sh`).
5. **What the workflow does** (only here; watching it: skill section 3):
   - It checks the tag names the `package.json` version, and runs typecheck, lint and the unit suite
     (`known-reds.sh`: only names in `scripts/community/known-reds.txt` may fail, and a failing test runs
     again alone once).
   - Beside them the `build` job builds the engine and the app, and the `package` job, on a clean Windows
     runner of its own, packs the installer from them (signed, and every signature checked, once the six
     `AZURE_*` secrets exist; "Code signing" below). There `publish-release.sh --check-build` checks the
     identity above, the asar (every runtime dependency `package.json` declares, and
     `node_modules/conf`) and the voice downloads.
   - The `release` job starts only when the checks and the package job are green. It takes the installer,
     `test.yml` and the blockmap as an artifact; it is the only job that can write, and it installs and
     runs no npm package. `scripts/community/publish-release.sh --publish --build-checked` checks those
     three files again, that the tagged commit is on `origin/main_community` and contains the
     version's notes commit, and that the tag has no release yet. Then it creates the release, **not
     marked Latest**, with five assets: the installer, `test.yml`, the blockmap, the previous release's
     blockmap (under the `-ce-` name the updater asks for) and `SHA256SUMS.txt`.
   - The last job runs `scripts/community/verify-release.sh --tag community-<version>` (also runnable by
     hand on a staged release): it downloads the release as GitHub serves it and stops unless it carries
     exactly those five assets, `SHA256SUMS.txt` matches the installer, `test.yml`'s version, sha512 and
     size match the installer, and the release marked Latest is still the previous one.
   - The npm and cargo caches it restores are saved on `main_community` by
     `.github/workflows/community-cache-seed.yml` (twice a week and by hand): a tag run cannot read a
     cache another tag saved. Both restore by prefix (`npm-release-<os>-`, `cargo-release-<os>-`), so a
     bump's lockfile change still finds the newest seeded cache. Run it by hand (`gh workflow run
     community-cache-seed.yml --repo kaltinril/everquest-companion --ref main_community`) only after a big
     dependency or toolchain change.
   - When the run is green, `community-linux.yml` starts by itself and adds the Linux files ("The Linux beta"
     below).
6. **The agent tries it before anyone gets it**, never on the owner's PC and never waiting for the owner, WHEN the
   release changes the installer or update path (`electron-builder.yml`, `build/installer.nsh` or another
   installer script, the updater code in `src/main`, the `electron` / `electron-builder` /
   `electron-updater` versions): skill section 4 has the check. Otherwise the test is skipped
   and the release report says so, because the verify job already checks every file the updater reads.
   - The command is `gh workflow run installer-test.yml --repo kaltinril/everquest-companion --ref main_community
     -f tag=community-<version>`. About 3 minutes (0.1.89, the first run, 2026-12-28; the run is stopped at 45).
   - On a clean GitHub Windows runner it checks both installers against `SHA256SUMS.txt`, then: a fresh
     install (folder, version, engine, shortcuts, uninstall entry), the app started and reading a log, and a silent
     uninstall that keeps the settings; the new installer over the previous release; and the previous
     release's own updater taking the new one, both by "restart to update" and on close. A changed setting must
     survive each update.
   - The updater step uses the real updater and the real release. Only the address in the test install's `app-update.yml`
     is changed, to the release's own download page, because the feed serves the previous release until step 7.
   - It does not cover SmartScreen and the browser's warning, antivirus programs, the installer's own windows and
     questions (it runs silently), Windows 10 and 11 themselves (the runner is Windows Server, with an
     administrator account), or real players' settings and logs.
7. **Mark it Latest, in the same session and without asking, once every platform's files are on it**
   (`release-complete.sh --staged`) and step 6 passed or was not needed: skill section 4. The request to
   release covers it, unless the owner said to hold it. This is the step that reaches players, within
   hours, and it has no undo: `allowDowngrade` is off, so from here a fault is fixed by the next
   version.
8. **Share** <https://github.com/kaltinril/everquest-companion/releases/latest>, which follows the
   release marked Latest, once `release-complete.sh` passes: skill section 6.

**Fallback, when Actions is unavailable:** `npm run dist` in this clone (never a junctioned
worktree, RULES.md rule 16), then `scripts/community/publish-release.sh` as a dry run and again
with `--publish`, then steps 6 and 7. Same checks, same assets. The Linux files need Actions, and
`publish-linux.sh` wants a green Windows run: such a release has none, and the owner is told so.

A release with a mistake is corrected by publishing the next 0.1.N, not by replacing an asset
someone may already have downloaded. A staged release found faulty before step 7 is simply left
unpromoted. Deleting a release is the owner's call.
A release the owner took back (0.1.86) keeps its tag and is named in `WITHDRAWN` in
`community-release-notes.mjs`: What's new leaves it out, and the next version's notes carry what it had.

## Cross-platform tests (beta)

`.github/workflows/xplat-ci.yml` ([Linux and Mac plan](plans/2026-12-22-linux-mac.md)) runs:

- on `ubuntu-latest`, the engine's
  `cargo test --workspace`, the release engine build, `npm run typecheck` and `npm test`;
- on `ubuntu-latest`, the e2e suite under Xvfb, the app run from its build (no package);
- on `ubuntu-22.04`, the Linux AppImage, checked for its engine, started once (`linux-smoke.mts --kwin`: under
  KDE's window manager, an overlay dragged by its edges) and kept 7 days as the artifact `appimage-linux`
  (`gh run download <id> --repo kaltinril/everquest-companion -n appimage-linux`).

There is no Mac job here (owner, 2026-12-28). The Mac files have workflows of their own: "The experimental Mac build" below.

It runs on a push to `main_community` that touches the app, engine, tests, protocol, build files or the workflow,
and by hand (`gh workflow run xplat-ci.yml --repo kaltinril/everquest-companion --ref main_community`); never on a
tag, and a newer push cancels the run in progress.

**It is informational and never part of a release.** Nothing in the release path reads it
(`tests/xplatCi.test.mts` keeps it that way), it publishes nothing, and every job is
`continue-on-error`. A red Linux job never blocks a Windows release.

**Reading it:** the run's own tick is green even when a job failed, so open the run and look at the
three jobs (`Engine, typecheck and unit tests (ubuntu-latest)`,
`E2e tests (ubuntu-latest, Xvfb)` and `Linux AppImage (ubuntu-22.04)`). Each step after the install runs even
when an earlier one failed, so one run shows every red; the unit suite's summary at the end of "Unit tests"
names the failing files. A red e2e run uploads `tests/e2e/artifacts` as `e2e-artifacts-linux` (kept 7
days). Compare the reds with the plan's list,
["Known Linux test reds"](plans/2026-12-22-linux-mac.md#known-linux-test-reds): a
red not on it is new (a portability slip in a recent merge, or one the list missed), and goes on the list or
gets fixed. A fixed red comes off the list. The list is maintained by hand; it gates nothing.

## The Linux beta

**Every release has its Linux files, and is marked Latest only once they are on it** (owner, 2026-12-28: "make sure
the releases for all [the] versions we currently support exist and are [marked] latest after a release"). The
owner's request to release covers them. 0.1.88 and 0.1.89 went out without: the step was by hand and only in this
file, not in the skill, and a run without `publish=true` is green and adds nothing. A Linux install asks
Latest for `test-linux.yml`, so its update check failed with a 404 (issue #61).

`.github/workflows/community-linux.yml` starts by itself when a `community-release.yml` run ends in success:

1. It takes the tag from the finished run, checks it, and stops if the tag has moved off the commit that run built.
2. It builds the AppImage from the tag and starts it (`scripts/community/linux-smoke.mts`).
3. `scripts/community/publish-linux.sh` adds the AppImage, `test-linux.yml` (the Linux update feed) and
   `SHA256SUMS-linux.txt`, and a "Linux (beta)" section at the end of the notes. It never replaces a file and
   never moves Latest.

**It cannot break or hold up the Windows release.** It is a run of its own that begins when the Windows run is
over, and nothing in the Windows release knows it (`tests/xplatCi.test.mts` pins both). A red here leaves the
Windows release published, whole and not Latest.

**While a release waits for Latest, players see the previous one:** the updaters read
`releases/latest/download/`, and the README's and INSTALL.md's links are `releases/latest`; both follow Latest. Only
the full Releases list shows the new one.

**By hand,** to retry, or to give an older release its files (this never makes it Latest):

```
gh workflow run community-linux.yml --repo kaltinril/everquest-companion --ref main_community \
  -f tag=community-<version> -f publish=true
```

`bash scripts/community/release-tag.sh --linux` does it for the version in `package.json`, watches the run and checks
the result. Without `publish=true` the run only builds and tests. It runs the tag's own `publish-linux.sh` and app
code, so a fault in those is fixed by the next version. If a run stopped halfway through adding files, the next is
refused ("already has"): what to do then is the owner's call.

**The check over all platforms** is `scripts/community/release-complete.sh --tag community-<version>`: Latest, every
platform's files, checksums, and each update feed at the URL the app reads (`--staged` before promoting). Its table is
the one list of the platforms a release must have (Mac is not one). A by-hand `verify-release.sh` stops at "exactly the five assets" once
the Linux files are there; it belongs before them. Players' page: [INSTALL-LINUX.md](../INSTALL-LINUX.md).

## The experimental Mac build

**Every release from 0.1.91 on also builds for Mac** (owner, 2026-12-29: "Fix it so windows Linux and Mac build going forward with
tonight's release"). Unsigned, updated by hand, and never tried on a real Mac by us. Players' page: [INSTALL-MAC.md](../INSTALL-MAC.md).
What works and what is left: [the plan](plans/2026-12-22-linux-mac.md).

`.github/workflows/community-mac.yml` starts by itself when a `community-release.yml` run ends in success, beside the Linux one. For Apple
Silicon and for Intel, each in its own job, `community-mac-chip.yml`:

1. checks the tag as the Linux workflow does, builds the dmg and zip from it, checks what was packed and starts the app
   (`scripts/community/mac-smoke.mts`);
2. runs `scripts/community/publish-mac.sh`, which adds that chip's two files and writes `SHA256SUMS-mac.txt` for every Mac file on the release.

**Both chips are built on Apple Silicon machines,** because GitHub's Intel Mac took none of our jobs on 2026-12-28 and 29. The Intel app starts under
Rosetta, and the smoke test checks that app and engine ran as Intel programs. No real Intel Mac has run it.

**Nothing waits for it.** Windows, Linux and marking the release Latest neither know it nor fail with it (`tests/macRelease.test.mts`).
`release-complete.sh` prints the Mac files as `info:` lines, never as a fault. The files may arrive after the release is Latest.

| What goes wrong | What the release gets |
| --- | --- |
| A chip does not build, or its app does not start | Nothing for that chip; the other is published. The run is red. Its files stay on the run for 14 days, for a look |
| GitHub has no machine for a chip | Nothing yet: that chip asks again by itself (below); the other does not wait |
| Somebody cancels a run | Nothing more for the chips that were not done, and no asking again |
| Adding files stops halfway | What was added stays. Run it again: it adds what is missing |
| The same chip runs twice | The published files stay, and the checksum file is written again to match them |

**No Mac free: it asks again.** GitHub drops a job that no machine took within about 15 minutes ("The job was not acquired by Runner of type
hosted even after multiple attempts"; both chips, 2026-12-29). The run is then red, and a small job in it (`scripts/community/retry-mac.mjs`) starts a
new run for that chip alone, with the same tag, commit check and publish choice, titled `community-mac community-<version> (intel, ask 2)`.

- It stops after 24 asks or 6 hours, whichever comes first. There is no pause between asks: the 15 minutes in GitHub's queue are the pause.
- **Only that case.** A failed build, check or start is not tried again, and neither is a run somebody cancelled. **To stop it, cancel the run that is
  waiting.** It also stops when the release already has that chip's files.
- **Only a release build** (a tag, with publish). A test build is started again by hand.
- When it gives up, the last run carries a warning. Start it by hand.

**By hand,** to retry, or to only build and test (leave out `publish=true`):

```
gh workflow run community-mac.yml --repo kaltinril/everquest-companion --ref main_community \
  -f tag=community-<version> -f chip=both -f publish=true
```

`chip` is `both`, `apple-silicon` or `intel`. Without a tag it builds the branch named by `--ref`, for no release. A run uses the tag's own code and
`publish-mac.sh`, so a fault in those is fixed by the next version. A release older than 0.1.91 has no Mac build. Files on a run need a GitHub
account to download; files on a release do not.

**There is no Mac update feed, on purpose:** the app cannot update itself unsigned. The Windows and Linux updaters ask only for `test.yml` and
`test-linux.yml` and the file named there, so Mac files on a release mean nothing to them.

## Code signing

**Wanted since 2026-12-05** (owner: "i dont' care about putting it on the store, i just want it
signed"), through Azure Artifact Signing, Basic tier, US$9.99 a month, under the owner's legal name
as an individual. The research, prices and what players see are in
[plans/2026-12-05-code-signing.md](plans/2026-12-05-code-signing.md).

**The pipeline is ready and switched by the secrets.** Until the six
secrets below exist, `community-release.yml` builds the same unsigned installer as before. Once they
exist, every release:

- installs Microsoft's `ArtifactSigning` PowerShell module (pinned, its signature checked), and
  `scripts/azure-sign.cjs` signs every file electron-builder hands it: the installer, the
  uninstaller, the app exe, `engined.exe`, `elevate.exe`, Electron's DLLs and koffi's `.node`, each
  once, SHA256, timestamped (`electron-builder.yml` `win`);
- then `scripts/community/verify-signatures.ps1` opens the installer as shipped and stops the
  release, before anything is published, unless every one of those is Valid, timestamped and
  signed by one subject (printed in the log);
- stops at once if only some of the six secrets are set, naming the missing ones.

Phase 1 adds no `publisherName`, so the updater keeps today's check (the sha512 in `test.yml` over
HTTPS): installs from before signing take the signed releases normally, and signing can stop later
without stranding anyone. Phase 2 (the updater also checks the signature) waits for the owner's
word. A local `npm run dist` never signs.

### The owner's checklist (only the owner can do these)

About 1.5 to 2 hours, plus the wait for the identity check. Billing starts at step 3 and a month is
charged in full whatever day it starts.

1. **Azure subscription with an individual billing account.** Sign in to <https://portal.azure.com>
   with your personal Microsoft account and create a **pay-as-you-go** subscription (free, trial
   and sponsored ones are refused). In **Cost Management + Billing**, open the billing account and
   check its **Account type is Individual**, and that its legal name and sold-to address match your
   photo ID exactly: the identity check copies them from there and they cannot be edited in the form.
2. **Register the provider.** **Subscriptions** > your subscription > **Settings** > **Resource
   providers** > `Microsoft.CodeSigning` > **Register**.
3. **Create the Artifact Signing account.** Search **Artifact Signing Accounts** > **Create**: your
   subscription, a new resource group, a globally unique name (3 to 24 letters and digits, starting
   with a letter), a US region (for example **West US 2**), **Pricing: Basic**. Note the region's
   endpoint from the quickstart's table (West US 2 is `https://wus2.codesigning.azure.net`, East
   US `https://eus.codesigning.azure.net`).
4. **Give yourself the Identity Verifier role.** On the account: **Access control (IAM)** > **Add**
   > **Add role assignment** > **Artifact Signing Identity Verifier** > assign to your own user. (The
   **New identity** button stays grey without it.)
5. **The identity check.** On the account: **Identity validations** > change **Organization** to
   **Individual** > **New identity** > **Public** > pick the billing account; check the
   **Certificate subject preview** (your name, city, state, country; email and street are not
   included) > **Create**. When the status turns **Action Required**, click your name, follow
   "Please complete your verification here", sign in with the same email, and go through AU10TIX
   (email PIN, phone number, photo ID and a live selfie on the phone), then add the Verified ID to
   Microsoft Authenticator and **Share** it. The portal shows **Completed** a few minutes after
   "Verification Successful". A proof of address (a utility bill or bank statement from the last 3
   months) may be asked for. If it fails, delete the request and start a new one.
6. **The certificate profile.** On the account: **Certificate profiles** > **Create** > **Public
   Trust**: a name (5 to 100 letters and digits), **Verified CN and O** = your completed
   validation, leave **Include street address** and **Include postal code** unticked > **Create**.
   Copy the **Certificate Subject Preview** text for the helper (it is what the release log will
   print; it is your public name on every file, so it goes nowhere else).
7. **The CI login.** **Microsoft Entra ID** > **App registrations** > **New registration** (any
   name, for example `eqc-release-signing`, single tenant) > **Register**. From its **Overview** copy
   the **Application (client) ID** and the **Directory (tenant) ID**. **Certificates & secrets** >
   **New client secret** (choose the longest expiry offered) > copy the **Value** at once (it is
   shown once) and **put the expiry date in your calendar**, a week early: when it lapses, every
   release fails at signing until a new secret replaces it.
8. **Let that login sign.** On the Artifact Signing account: **Access control (IAM)** > **Add** >
   **Add role assignment** > **Artifact Signing Certificate Profile Signer** > **Members** > **User,
   group, or service principal** > select the app registration by name > **Review + assign**.
9. **The six GitHub secrets.** <https://github.com/kaltinril/everquest-companion/settings/secrets/actions>
   > **New repository secret**, once for each (names exactly as written):

   | Secret | Value |
   |---|---|
   | `AZURE_TENANT_ID` | Directory (tenant) ID (step 7) |
   | `AZURE_CLIENT_ID` | Application (client) ID (step 7) |
   | `AZURE_CLIENT_SECRET` | the client secret's Value (step 7) |
   | `AZURE_SIGNING_ENDPOINT` | the region's endpoint (step 3), for example `https://wus2.codesigning.azure.net` |
   | `AZURE_SIGNING_ACCOUNT` | the Artifact Signing account name (step 3) |
   | `AZURE_SIGNING_PROFILE` | the certificate profile name (step 6) |

10. Tell the helper it is done, and say "release" when you want the first signed one.

### What a helper does next

1. **Before the first signed release**, on a work branch: the sentences that say the installer is
   not code-signed (`publish-release.sh`'s release body, `README.md`'s install step and update note,
   `docs/INSTALL.md`'s "Why the warnings?") become "signed, and Windows may still warn while the
   new signature builds reputation"; this section's "not code-signed yet" goes too.
2. **The first signed release**, on the owner's word to release (the Procedure above; the workflow
   never marks a release Latest, so the checks in 3 come first). In its run log, job "Package the installer": the installer step prints "Code signing: on",
   azure-sign prints one "signed" line per file, and "Check the signatures" prints every file Valid
   with one signer, the owner's subject from step 6.
3. **The agent's checks on it, before promoting:** download the installer from the release page
   and run `pwsh -NoProfile -File scripts/community/verify-signatures.ps1 -Installer <the download>`
   (OK, the owner's subject); then run the installer test (step 6 of the Procedure), whose updater
   phases take it from the previous, unsigned release: unsigned to signed must update normally. SmartScreen's box naming the owner
   instead of "Unknown publisher" is for the owner to see on a browser download, whenever they can; it does
   not hold the release.
4. **Promote** (step 7 of the Procedure). From then on every release signs; the
   SmartScreen box fades as reputation builds over weeks.
5. **If a signed release fails at signing**: "N of 6 secrets" names what to add; an authentication or
   permission error from the signing client is the client secret expired or the Signer role
   missing (steps 7 and 8); a
   ".NET 10 runtime" message means the runner image changed (add `actions/setup-dotnet`, pinned);
   "not validly signed ... UnknownError" from the check means the runner did not trust the chain.

**Turning it off:** delete the six secrets; the next release ships unsigned and installs keep
updating (no `publisherName`). Then delete the Artifact Signing account in Azure (billing stops at
the end of the month in progress). Files already signed stay valid (timestamped).

## Not done, and why

- **The Microsoft Store**, which signs for free, is parked ([MS-STORE.md](MS-STORE.md)): it signs only the
  Store's MSIX, never this installer, and the owner wants the installer signed (2026-12-05). Free signing
  services (SignPath Foundation) require an OSI licence, which the original code's FSL is not (until it
  converts in 2028).
- **`publisherName` stays out of the build** while releases are unsigned: with it every unsigned update is
  rejected.

## Older installs

- An install older than test.20 never updates: those players download once by hand.
- Each release also carries the previous release's `.blockmap`, so an install one version behind downloads
  only what changed; one further behind gets the whole installer.
- *An older TEST build* (test.19 and before) lived in `%LOCALAPPDATA%\Programs\everquest-companion`,
  the original app's folder. The installer (`build/installer.nsh`, `eqLeaveSharedFolder`) moves it to
  `everquest-companion-test`; settings are untouched.
- *Both apps installed*: the original app's files in the shared folder are left alone; only the
  TEST exes are removed. The TEST settings are kept and win, since they already exist. An
  original app that an earlier TEST install had overwritten needs one reinstall from the
  original repo's Releases page.
- *Only the original app*: on first launch this build copies the original app's settings,
  learned messages, resist history, item cache, installed sound packs, the player's own imported
  sounds (`my-sounds`) and UI choices (`userDataSeed.ts` `SEED_ENTRIES`); the original app is
  never changed.

The front page is the root `README.md` on `main_community`; there is no `.github/README.md`, which GitHub
would show in its place.
