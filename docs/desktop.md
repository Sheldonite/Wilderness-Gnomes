# Desktop build and updates

The game ships two ways from the same Vite build: the GitHub Pages site and a Windows
desktop app. The desktop app is an Electron shell (`electron/main.cjs`) around `dist/`.

## Running locally

To play in a regular browser without a server, run `npm run build:local` and
double-click the project’s `index.html`. The build also creates a self-contained
`local-game/index.html` that opens on its own.

```bash
npm run dist
```

Builds the web bundle and then `release/Wilderness-Gnomes-Setup-<version>.exe`, a one-click
installer that adds a desktop shortcut. `release/win-unpacked/Wilderness Gnomes.exe` runs
without installing.

`npm run desktop` opens the Electron shell on the current `dist/` without packaging.
`npm run desktop:dev` opens it against the Vite dev server (`npm run dev` first).

## Getting game updates (no release needed)

Every push to `main` already builds the game and publishes it to GitHub Pages, together with
`bundle-manifest.json` (written by `scripts/write-bundle-manifest.cjs` at the end of
`npm run build`): the commit, and every file with its size and SHA-256.

The title screen's **Check for updates** button compares the commit of the build currently
loaded with that manifest. If main is newer it offers **Download update**, fetches the
changed files from Pages into `%APPDATA%\wilderness-gnomes\bundles\<commit>\` and verifies
each checksum. **Reload with update** opens the staged build and makes it the next startup
build after the page loads. An unchanged local file is reused only if it matches the checksum.
The previous build stays available for recovery. The exe also carries the build it shipped with.

The badge reads `build <commit> · app v<version>`: the first is the game bundle, the second
the shell.

## Publishing the app itself

The installer only needs a new release when `electron/` or the packaging changes. Bump
`version` in `package.json`, commit, then tag and push:

```bash
git tag v0.2.0 && git push origin main v0.2.0
```

The `Desktop release` workflow (`.github/workflows/release.yml`) builds on a Windows runner,
runs the tests, and publishes a GitHub Release with the installer plus `latest.yml`. The
small **Check app update** link under the main button reads that release feed and offers
**Download app update** then **Restart to update**. In the dev shell it reports that shell
updates need the installed app.

Windows SmartScreen warns on the unsigned installer the first time. Choose "More info" then
"Run anyway". Code signing would remove the warning but costs a yearly certificate.

## Progress survives updates

Progress (Market Day gold, rocks, unlocks, equipped gear) lives in the browser storage of
the app's profile folder, `%APPDATA%\wilderness-gnomes`, which the installer never touches
during an update or uninstall (`deleteAppDataOnUninstall: false`).

As a second copy, `src/desktop/saves.ts` mirrors every `wilderness-gnomes-*` storage key to
`%APPDATA%\wilderness-gnomes\saves\progress.json` a few seconds after any change and on
exit, keeping the previous version in `progress.previous.json`. On launch, the desktop app
restores missing keys from the latest readable snapshot. If the browser wallet is malformed,
the game first tries to recover a valid wallet from the desktop copies. If a backup write
temporarily fails, the app retries it. Copying the `saves` folder to a fresh profile moves progress with it.

The first launch after the save reset clears older game progress, preferences, and sprite debugging
settings. The game records a reset version in browser storage and the desktop copies. Subsequent
launches preserve progress earned after the reset.

Both mechanisms are keyed to `appId` in `electron-builder.yml`; changing it would start a new
profile folder, so leave it alone.

## Local build note

On this machine `npm run dist` can fail with `EPERM ... rename release\win-unpacked.tmp` while
Windows still holds files in the freshly extracted folder. Building to another drive works:

```bash
npx electron-builder --win --publish never --config.directories.output=C:/Temp/wg-release
```

The GitHub workflow is unaffected.
