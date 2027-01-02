# Security

EQ Legends Companion is a desktop app that reads your EverQuest log file and shows
you what happened. This document is an honest description of what it touches, what
it does not, and how to check a download against its release.

## Reporting a vulnerability

Use GitHub's private report form:
**[Report a vulnerability](https://github.com/kaltinril/everquest-companion/security/advisories/new)**
(the repository's Security tab, then "Report a vulnerability"; it needs a free GitHub account). Only you and
this project's maintainers can see the report, so the problem can be confirmed and fixed before
anything is public. Say how to reproduce it. Please don't file it as a public issue.

This project is a community fork. Don't send reports to the original app's author, who no longer
works on it.

This is a small hobby project maintained by one person. There is no bounty and no
guaranteed response time, but reports are taken seriously and credited unless you
ask otherwise.

## What the app touches

**On your machine**

| Thing                                              | Access                                 |
| -------------------------------------------------- | -------------------------------------- |
| Your EverQuest log file(s)                          | read-only, never uploaded; moved into the archive only if you turn that on (below) |
| Other files in your EverQuest folder                | read: `/outputfile` lists, UI settings, character files, maps, spell data; written only when you ask (below) |
| `%APPDATA%\everquest-companion-test\`               | read/write — your settings and progress |
| `%APPDATA%\everquest-companion\`                    | read once, if the original app was installed: your settings are copied from it |
| `%LOCALAPPDATA%\Programs\everquest-companion-test\` | the install directory                   |
| `%LOCALAPPDATA%\everquest-companion-test-updater\`  | downloaded updates                      |
| Windows registry (`HKCU`, uninstall entry)          | written by the installer only; the app reads the registry to find the game |
| A loopback port (`127.0.0.1`)                       | the app and its own data engine talk over it, behind a secret made at each start; not reachable from the network |

On Linux the settings folder is `~/.config/everquest-companion-test/`, on a Mac
`~/Library/Application Support/everquest-companion-test/`.

The app installs **per-user**. It never asks for administrator rights, and there is
no UAC prompt at install, update, or uninstall time — the installer is built with
`perMachine: false`, so it has no elevation manifest at all.

**What it writes in the game folder**, each only after you ask for it:

- **Summarize and archive log** (off by default) moves a log that passed 100 MB (or the
  size you choose there) into
  `Logs\companion-archive`, and an empty one takes its place.
- **Macros** and **Spell sets** write into one character's game file when you press
  Send or put a copy back. A copy of the file is made first, and the write is refused
  while EverQuest runs or when the app cannot tell.
- **Cartographer** writes a map set into a folder of its own in the game's `maps` folder.

Log contents are parsed locally. What leaves your machine is only what the two opt-in
sends below carry: loot and kill records, never log lines, and a wiki page you reviewed.

**Over the network** — all HTTPS. Everything the app does on its own is a read-only GET:

| Host                                             | Why                                                   |
| ------------------------------------------------ | ----------------------------------------------------- |
| `github.com` and its download hosts              | update checks and installer downloads; the first voice pack, on first launch; sound packs and the natural voice, when you install them |
| `peonping.github.io`, `raw.githubusercontent.com`| the sound-pack list and previews, when you open **Sound packs…** |
| `eqlwiki.com`                                    | reads that need your own wiki key: a Wiki Gaps **Copy**, the key's **Test**, and drop numbers on a mob's page if you turned them on; and the two opt-in sends below |
| `download.visualstudio.microsoft.com`            | a Microsoft runtime, when you install the natural voice and your PC lacks it |

**Two opt-in sends**, both to `eqlwiki.com`, both under your wiki account with a bot
password you make and save:

- **Send my loot to the wiki** posts your loot and kills (item, tier, quantity, mob, zone,
  instance, server and time, with the app's version) to the wiki's drop database. Your
  character's name goes along only if you turn that on too. It is off by default; the
  card in Preferences lists every field.
- **Publish to wiki**, on a Wiki Gaps row, saves one wiki page after you have reviewed the
  change and pressed Publish.

The app has no usage analytics, no crash reporting and no feedback upload: that code and
the servers it used were removed.

Item icons and boss portraits ship inside the app, and spell icons come from your own
EverQuest folder. The installed app fetches no picture from any site.

## What the app never does

- It asks for no account of its own. The credentials it can hold are the two you may give
  it for eqlwiki, a bot password (the two sends above) and a wiki key (the reads above).
  Each is encrypted with the system's per-user protection (Electron `safeStorage`: Windows'
  own, the Mac keychain, or a Linux keyring; on Linux without a keyring it refuses to save).
- **No analytics, no crash dumps, no session recording, no click stream.**
- **Your log is not uploaded.** The only gameplay data that can leave your machine is in
  the two opt-in sends described above.
- It does not inject into the EverQuest client, read its memory or play for you. It writes
  to the game's files only in the ways listed above.
- It does not run with administrator privileges.
- It does not accept an update feed URL from settings, from the UI, or from any
  file on disk. The update source is compiled in.

## How updates are verified today

1. The app polls **only** the GitHub Releases of this repository, over HTTPS. The
   feed location is fixed at build time (`electron-builder.yml`); nothing in the
   settings store or the renderer process can point it elsewhere.
2. The feed (`test.yml`, on Linux `test-linux.yml`) carries a **SHA-512** for the download.
   `electron-updater` streams the download through a digest transform and aborts
   with `ERR_CHECKSUM_MISMATCH` on any mismatch. The same check is applied to
   differential (block-map) downloads and re-applied to an already-staged
   installer before it is ever run. The Mac app does not update itself.
3. Downgrades are refused (`allowDowngrade = false`), so a re-published or
   rolled-back release cannot walk an installation backwards.
4. Every release also ships **`SHA256SUMS.txt`** (and `SHA256SUMS-linux.txt` and
   `SHA256SUMS-mac.txt` for those files) so you can check a manual download yourself:

   ```powershell
   certutil -hashfile everquest-companion-ce-Setup-<version>.exe SHA256
   ```

   ```sh
   sha256sum -c SHA256SUMS.txt
   ```

## Code signing and the update trust chain

**This fork's community builds are not code-signed yet.** The release workflow
(`.github/workflows/community-release.yml`, on `community-*` tags) signs with
Azure Artifact Signing as soon as the project's six signing secrets exist; the
certificate will name the project owner as an individual (legal name, city,
state, country; Artifact Signing allows no custom name). Once signed, the
workflow checks every signature in the installer and refuses to publish a
release where any is missing or invalid. (The original app's releases were
signed this way under its author's name, with the updater check described
below; this fork does not use that certificate.)

1. SmartScreen: unsigned installers warn ("Windows protected your PC", *More
   info → Run anyway*); a signed one shows the publisher's name, and may still
   warn while its reputation is new. Signature details are on the exe
   (right-click → Properties → Digital Signatures).

2. The update path: `electron-updater` checks every download byte-for-byte
   against the sha512 in the release feed (`test.yml`), over HTTPS from this
   repo's Releases page. `publisherName` is NOT set (phase 1 of the signing
   plan), so an installed app does not also check the update's Authenticode
   publisher: an update is exactly as trustworthy as a manual download from the
   Releases page, which rests on this repo's GitHub account. Adding the
   publisher check is a later, separate decision; when set, a compromised
   GitHub account alone could no longer ship an update to existing installs.

- **Release-pipeline hardening.** CI publishes only for a pushed `community-*` tag;
  only the jobs that put files on the release hold a token that can write to the
  repository's contents: one for Windows, and the ones that add the Linux and Mac files
  after it. Those jobs install and run no npm packages; they publish files that read-only
  jobs built. All third-party GitHub Actions are pinned to commit SHAs; dependency install
  scripts are disabled (`.npmrc`, `ignore-scripts=true`) so a compromised npm
  package cannot run code just by being installed.

To check a specific download, compare it with `SHA256SUMS.txt` on the release page and with
the SHA-256 GitHub itself records for each asset. Both rest on this repo's GitHub account,
as the update path does.

## Supply chain

- Dependencies are installed with `npm ci` from a committed lockfile; every entry
  carries a `sha512` integrity hash and resolves to `registry.npmjs.org`.
- `ignore-scripts=true` — no dependency's install hook executes on a developer
  machine or in CI. See `.npmrc`.
- All GitHub Actions are pinned to full commit SHAs, not mutable tags.
- Dependabot watches npm and Actions weekly (`.github/dependabot.yml`).
- What `npm audit` reports, and why the plain number is the one that matters here, is in
  [Known dependency advisories](#known-dependency-advisories).

## Known dependency advisories

**On 2027-01-01 (0.1.93) `npm audit` lists 20 packages: 11 high, 9 moderate.** None is
`electron`. One chain ships in the app: `semver`, through `electron-updater` (moderate, slow
parsing of a crafted version range). The rest are build, lint and scraper tools: `tar` and
`minimatch` under `electron-builder` and `eslint`, and `cheerio` with its parsers. This
section says how they are judged, because the default reading of the numbers is wrong for
this project in one specific way.

**`--omit=dev` is not the runtime.** npm and Dependabot classify a package by
which block of `package.json` it sits in, and `electron` sits in
`devDependencies` — that is correct for how it is *installed* (it is not
`require`d from the packaged app's `node_modules`; it *is* the packaged app). The
consequence is that `npm audit --omit=dev` hides every Chromium advisory in the
thing users actually run. So the number quoted here is the plain `npm audit`,
and an electron advisory is treated as a **shipping** vulnerability regardless of
which block it was found in. `vite`, `esbuild`, `electron-builder` and friends
genuinely are build-time only: nothing they contain is copied into the installer.

**Electron is held to the supported line, not to the minimum patch.** Electron
takes Chromium security fixes on the newest three majors only. Pinning to the
exact version an advisory names would park us on a line that has stopped
receiving them, so the target is the current supported major even when that is a
larger jump. Majors are still hand-driven (`.github/dependabot.yml` ignores
`electron` / `electron-builder` majors on purpose) and are verified by building
and packaging, not by reading a changelog: `npm test`, `npm run test:e2e`
against a real boot, and `npm run dist:dir` through to a launchable
`win-unpacked`.

**Unreachable is stated, not assumed.** Where an advisory does not apply, the
reason is written down with the fix rather than used to skip it — for example
`GHSA-7g7r-gx96-252g` (`app-builder-lib`) is an `AppImage` `AppRun` bug, and at the
time `electron-builder.yml` built only Windows `nsis` `x64` (it builds a Linux AppImage
too now, so that reason would no longer hold). It was upgraded anyway. "Not reachable" is
a note in the commit, not a reason to leave a version behind.

## Scope

In scope: anything that lets someone else read your data, run code on your machine
through this app, or tamper with an update. Out of scope: SmartScreen warnings on
unsigned builds (known, documented above), and anything requiring an attacker who
already has code execution on your machine.
