# Installing EQ Legends Companion CE on a Mac (experimental)

The Mac app is an experiment. **We have never tried it on a real Mac**, only on GitHub's build machines, so it may not work
for you. Those are all Apple Silicon: the Intel app was only started there, through Apple's translator. Please [report Mac issues](https://github.com/kaltinril/everquest-companion/issues), and tell us your Mac and macOS version.
Reporting needs a free GitHub account; downloading does not.

**You need** macOS 13 or newer, and EverQuest Legends running through CrossOver or another Wine app.

## Install

1. Open the [latest release](https://github.com/kaltinril/everquest-companion/releases/latest). Under **Assets**, download the file for
   your Mac. The Apple menu, **About This Mac**, says which one you have:
   - **Apple M1 or newer:** the file ending in `-mac-arm64.dmg`
   - **Intel:** the file ending in `-mac-x64.dmg`

   If a file is missing, it may still be on its way: it can come some hours after the release. If it is not there the next day, look at an
   [older release](https://github.com/kaltinril/everquest-companion/releases), or wait for the next one.
2. Open the dmg and drag the app to **Applications**.
3. Open the app. macOS blocks it, because it is not signed with a paid Apple certificate. Close that message.
4. Open **System Settings**, then **Privacy & Security**. Scroll down to the line about the app and click **Open Anyway**.
   macOS asks once more, and may ask for your password.
5. In EverQuest, type `/log on`.

If macOS says the app is **damaged** and shows no **Open Anyway**, please report it with the exact words.

To check the file first, download `SHA256SUMS-mac.txt` into the same folder, then in Terminal, in that folder:
`shasum -a 256 --ignore-missing -c SHA256SUMS-mac.txt`

**If it does not find the game,** use Preferences to pick the folder that holds `eqgame.exe`. It is inside the CrossOver bottle, usually
under `~/Library/Application Support/CrossOver/Bottles`. Press **Cmd+Shift+.** in the folder window to show hidden folders.

**Updates are by hand.** The Mac app cannot update itself. Download the new dmg, quit the app and drag the new one over the old one.
macOS will probably block it again: repeat step 4. Your settings stay.

## Not the same as on Windows

- Overlays do not hide when you leave the game, and the cursor ring does not show.
- Macros and spell sets cannot be sent to the game's files, because the app cannot tell whether the game is running.
- Reading numbers from a screenshot can get digits wrong (11 read as 1). Check what it filled in.
- The natural voice is not available. Spoken alerts use the system voice.
