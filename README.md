# GDG AAUP Head-Tilt Ski Slalom

Milestone 7 release candidate plus the requested action-gameplay upgrade:
polished camera/keyboard journey, arcade skiing obstacles, results/replay, and a
versioned browser-local leaderboard. Nothing is published yet. Physical
crowded-booth and event-laptop checks remain pending; see the progress record.

Permission is explicit and video stays local. Choosing keyboard stops the camera.
The visible sound toggle defaults to Off and retains its preference across
navigation; sound effects remain optional and unavailable. No audio is generated
and no camera frames or landmarks are recorded or uploaded. Completed scores are
stored only in this browser's localStorage.

## Play with the camera

1. Enter your name → Play → **Enable Camera**. Use the laptop's built-in camera
   at about arm's length, with good front lighting and no spectators in frame.
2. Wait for local model loading, then **Calibrate / Recalibrate**. Face forward
   and hold a comfortable neutral position for two stable seconds.
3. Check the meter by moving your head horizontally left and right. The title
   remains Head-Tilt Ski Slalom, but steering does not use roll or tilt.
4. Select **Start Camera Run**. The 3-2-1 countdown comes before the 60-second
   active timer. The mirrored preview and steering meter stay above the slope.
5. **P/Pause** pauses; Resume counts down again. A missing, stale, abruptly
   moving, off-region, or implausibly resized face first enters a brief grace
   period with steering centered, then pauses the run and active timer. Return
   to the guide and hold centered until the recovery meter completes; select
   **Resume** for a fresh 3-2-1 countdown.
6. **Use Keyboard Now** stops camera/tracking and preserves the round. If paused,
   select Resume. Home/results/page exit stop media tracks and release the model;
   Play Again after a camera run returns to camera setup and requires a fresh
   explicit camera enable and calibration.

One returned face is not verified identity. With `numFaces: 1`, a spectator can
still be selected, especially if they occupy the same calibrated center and
size region. The game conservatively pauses on detectable position/size
discontinuities, but FaceLandmarker cannot prove the returning face is the same
person. Keep spectators out of view, use good front lighting, and prefer
pausing/keyboard when uncertain. Verify physical left/right direction on the
actual laptop before use; if it feels wrong, choose keyboard and report it. Do
not substitute tilt controls.

## Play the keyboard version

1. Enter your name and select **Play**.
2. Select **Play with Keyboard**, then **Start Run**. No camera permission is needed.
3. Wait for **3-2-1 / GO**. Use **Left/Right arrows** or **A/D** to steer.
4. Pass through gate openings for **+10**, plus **+1 per completed active second**.
   Missed gates give zero. Dodge trees and gray rocks. Yellow ramps launch the
   skier over full-width fallen logs; a clean log jump adds **+5**. Blue ice
   reduces steering and adds temporary lateral drift, followed by a short grip
   recovery. The first tree, rock, or grounded-log crash ends the run; gate
   poles do not.
5. **P** or **Pause** stops gameplay. **Resume** starts another 3-2-1 countdown.
   Leaving the browser window or hiding the tab also pauses. Paused/countdown
   time never counts toward the maximum **60 active seconds**.
6. Results show score, gates passed, clean jumps, action bonus, survival time,
   end reason, and accurate save status. **Play Again** resets all round state.
   Home clears the active player session; saved local bests remain available
   from Leaderboard.

## Browser-local leaderboard

Completed attempts save one best result per cleaned, case-insensitive player
name. A higher score wins; equal scores use longer active survival milliseconds.
Exact score/time ties retain the earlier personal entry. Rankings sort by score,
survival, save time, then normalized name; exact score/time ties share competition
ranks. All entries are shown, with competition ranks 1–5 highlighted, including
ties at rank five.

Organizer **Clear Leaderboard** requires confirmation and provides Cancel. It
deletes only `gdg-aaup:ski-slalom:leaderboard:v1`; it never clears unrelated
browser data. Invalid/corrupt storage and browser read/write/delete failures are
shown honestly instead of claiming a save.

GitHub Pages is static hosting and does **not** provide a shared online
leaderboard. Scores belong to one browser profile on one device. Use the same
laptop/browser for an event-wide local board; refreshing or reopening that
browser retains data unless storage is cleared.

The authoritative specification is [the project plan](docs/GDG-AAUP-Ski-Slalom-Plan.md).
See [progress and verification](docs/progress.md) before starting another milestone.

## Setup

Use Node.js `^20.19.0 || >=22.12.0`, matching installed Vite 8.3.8's engine
requirement. Setup was checked with Node 24.16.0 and npm 11.13.0.

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
npm test
npm run test:browser
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Run the server in one terminal and checks in another. Open
<http://127.0.0.1:5173/> for development or <http://127.0.0.1:4173/> for preview.
Stop a server with Ctrl+C. On this Windows installation, PowerShell blocks
`npm.ps1`; use `npm.cmd` in place of `npm` in every command above. No execution
policy change is needed.

`npm test` runs mechanics (including fair action patterns), name-validation,
camera, calibration, tracking, and leaderboard unit tests.
`npm run test:browser` runs Playwright against installed Google Chrome using a
synthetic camera and simulated failures, with a separate Vite server on port
5180. Install Chrome if it is unavailable. These tests do not use the physical
webcam or verify actual browser permission prompts. Screenshots are generated
in ignored `test-results/`. The browser cases include the keyboard game, real
local model/WASM initialization, and controlled face-position integration.
The full keyboard round uses deterministic gates and a virtual clock; controlled
camera movement tests mock face results and do not validate physical movement.
The camera integration case also checks frozen active time during loss, stable
reacquisition, explicit Resume countdown, abrupt-change pause, live keyboard
fallback, track/model cleanup, result saving, and fresh-calibration replay.
On this Windows machine, every browser assertion has passed across focused runs,
but longer multi-case processes can hang after completion while Playwright closes
Chrome. Treat a teardown hang as unresolved tooling work, not an exit-0 suite.

## Structure and assets

- `src/main.js`, `src/style.css`: screens, navigation, and shared palette.
- `src/playerName.js`: Unicode normalization, whitespace cleanup, validation.
- `src/particles.js`: bounded CSS decoration with reduced-motion support.
- `src/game/`: Phaser rendering/lifecycle, pure mechanics, tunable constants.
- `src/vision/`: camera permission/cleanup, local FaceLandmarker, and pure calibration/steering.
- `src/leaderboard.js`: validated versioned localStorage best scores, sorting,
  competition ranks, and scoped clearing.
- `tests/`: unit and browser checks; see its README.
- `public/assets/branding/`: locally served GDG icon and provenance note.

The GDG icon added at the user's request is displayed without recoloring,
cropping, or stretching; its source and replacement note are documented beside
the asset. The shared UI palette is blue `#4285F4`, red `#EA4335`, yellow
`#FBBC05`, green `#34A853`, white `#FFFFFF`, text `#202124`, and border
`#E8EAED`.

Phaser 3.90.0 loads on demand when starting a run. Its production chunk
currently triggers Vite's >500 kB warning (about 1.20 MB, 322 kB gzip); the build
succeeds. Tasks Vision 1.2.3 loads only after camera permission and video startup.
The official float16/version-1 FaceLandmarker model is included in
`public/assets/vision/face_landmarker.task` (about 3.8 MB). `predev`/`prebuild`
verify its SHA-256 and copy the lockfile-pinned WASM/loaders from node_modules
into ignored `public/assets/vision/wasm/` (about 30 MB total). Run
`npm run prepare:vision` explicitly when reusing an already running dev server.

Runtime model/WASM requests use `import.meta.env.BASE_URL` on the same host;
there is **no runtime CDN dependency**. Initial npm installation and the original
model download require network access. Normal builds use the included model and
installed package files. See [asset provenance](public/assets/vision/README.md).

The implementation follows the [official FaceLandmarker Web API](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker?tab=Web)
and installed package types. Synchronous VIDEO inference consumes fresh frames
using monotonic timestamps, with no overlapping calls. It runs on the main
thread using CPU; actual laptop throughput still requires a manual check.
Steering and booth-safety constants are in `src/vision/calibration.js`: 2-second
baseline, 0.08 face-width deadzone, 0.6 face-width full steering, 120ms
smoothing, 200ms frame staleness, 450ms loss grace, and 900ms stable centered
reacquisition. Conservative checks compare face center and size with the
calibrated baseline and last accepted frame. Direction is clamped to [-1,1],
then the existing game's speed and course bounds cap movement. No head angles,
face transform matrices, or identity matching are used.

Arcade course constants are in `src/game/config.js`. Every action row retains a
bounded route from the previous required lane: rock walls leave a marked gap,
ramps align with mandatory logs, ice stays within the reachable line, and denser
paired rock walls begin later in the run. The same normalized direction input
feeds keyboard and head-position steering. Automated route checks use the
maximum course speed; random human play on the event laptop remains the final
difficulty/readability test.

Vite builds to generated `dist/`, which is ignored along with `node_modules/`.
The production base is `/gdg-aaup-ski-slalom/`, matching the confirmed public
project repository. Local Vite development redirects to that base automatically.
Nothing has been published at the time of this preparation record.

## GitHub Pages deployment

Target repository: <https://github.com/mariam05050/gdg-aaup-ski-slalom>

Expected project URL after a successful deployment:
<https://mariam05050.github.io/gdg-aaup-ski-slalom/>

`.github/workflows/deploy.yml` runs on pushes to `main` and manual dispatch. It
uses Node 24, `npm ci`, deterministic tests, the production build, and GitHub's
Pages artifact/deployment actions. The workflow publishes generated `dist/`;
`dist/` itself is not committed.

The exact repository subpath was previewed locally. That check loaded the
HTML/CSS/app bundle, on-demand Phaser chunk, GDG logo, local FaceLandmarker model,
and local WASM with no failed or remote runtime requests. Reproduce it with:

```powershell
npm.cmd run build
npm.cmd run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

In GitHub, repository administrators must set **Settings → Pages → Build and
deployment → Source** to **GitHub Actions** if it is not already selected. A
repository URL or expected Pages URL is not proof of deployment; see
`docs/progress.md` for the latest confirmed workflow/live-site status.

`.gitignore` excludes `node_modules/`, `dist/`, Vite/npm caches, coverage and
browser reports, logs, environment files, common certificate/private-key files,
AWS data, `local-data/`, and generated vision WASM copies. The included model,
license, provenance note, branding placeholder, source, lockfile, and docs remain
intentional project files.

## Manual review

Open the development URL. Check blank/long names, navigation, the sound toggle,
and keyboard focus. Enter a name and select Play: no permission prompt should
appear until Enable Camera is selected. On the actual laptop, allow and deny
permission, verify the mirrored preview and centered guide, then return Home or
choose Play with Keyboard and check that the camera indicator turns off.
Check a busy/unavailable camera and retry. Play several keyboard rounds with
random course layouts: test successful/missed gates, rock weaving, ramp launches,
clean and grounded log crossings, ice drift/recovery, near misses, all crash
types, the full timer, pause/resume, replay, focus loss, and readability/
performance on the event laptop.
Also verify neutral stillness, translation left/right, tilt without translation,
moving away, face loss, tab hiding, repeated navigation/calibration, and cleanup
after camera runs. For the milestone 5 booth review, walk out of frame, have a
friend stand nearby, return centered, and confirm that the game stays paused
until explicit Resume. Repeat in actual booth lighting and confirm that an
uncertain spectator does not silently steer; FaceLandmarker cannot guarantee
this when a spectator closely matches the calibrated player region.
Finish a keyboard and camera run, verify every result field and save message,
then replay both modes. Refresh the page and check the local ranking, improved
personal best replacement, survival tiebreak, exact tied ranks, all entries,
Clear cancellation, confirmed clearing, and preservation of unrelated site data.
Consult the progress record to distinguish automated checks from physical
webcam checks still pending.
