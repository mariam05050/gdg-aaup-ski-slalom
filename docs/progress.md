# Progress

## 2026-11-21 — Milestone 8 deployment prepared; initial push pending

The target is confirmed as the public, empty repository
<https://github.com/mariam05050/gdg-aaup-ski-slalom>. The remote has no branches
or tags, so a new `main` branch will not overwrite unrelated history.

- `vite.config.js` now uses `/gdg-aaup-ski-slalom/`, matching the project Pages
  URL `https://mariam05050.github.io/gdg-aaup-ski-slalom/`.
- `.github/workflows/deploy.yml` triggers on `main` and manual dispatch, uses
  Node 24, `npm ci`, `npm test`, `npm run build`, a separate Pages artifact and
  deployment job, required permissions, the `github-pages` environment, and
  deployment concurrency. Official action commits are SHA-pinned with their
  current major versions documented inline.
- `npm.cmd ci` succeeded after stopping only the two verified local Vite
  processes that held the native Rolldown binary: 21 packages installed, 22
  audited, zero reported vulnerabilities.
- `npm.cmd test` exited 0 with 49 passed and 0 failed. The repository-base build
  exited 0 with 17 modules transformed; the known 1,210.74 kB Phaser chunk
  warning remains nonblocking.
- A Chrome production-preview check at the exact repository subpath loaded the
  landing, logo, Phaser game chunk, local FaceLandmarker model, and local WASM.
  It recorded nine same-origin requests, no failed requests, no runtime remote
  requests, and no page errors. The camera was synthetic, not the real webcam.

GitHub CLI is not installed. Git Credential Manager is configured by Git for
Windows, but no stored GitHub credential is available noninteractively. Source
commit/push, Pages source confirmation, workflow monitoring, live URL checks,
and physical HTTPS webcam/full-round testing remain pending and must not be
reported as deployed until confirmed.

## 2026-11-21 — Landing branding and first-name copy refined

- Replaced “What should we call you?” with the explicit label and placeholder
  “Enter your first name” and enabled the browser's `given-name` autocomplete.
- Split the landing title into the requested color order: blue “Dev”, green
  “Fest”, red “GDG”, and yellow “AAUP”, while retaining the arcade
  typography, subtle motion, and reduced-motion behavior.
- Added the locally served, base-aware `public/assets/branding/gdg-logo.png`
  above the title. The downloaded pixels and square proportions are unchanged;
  CSS only controls display size. Asset provenance and the organizer replacement
  note are in `public/assets/branding/README.md`.
- Updated browser selectors for the new accessible input label. No gameplay,
  camera, leaderboard, scoring, or navigation behavior changed.

Checks: `npm.cmd test` passed all 49 unit cases; `npm.cmd run build` completed
successfully. The landing browser check passed with the logo loaded at its
base-aware path. Nothing was published.

## 2026-11-21 — Action-oriented core gameplay upgrade complete

At the user's request, work paused before the next original milestone. The full
plan, existing implementation, and progress record were inspected first. This is
an additive upgrade to the completed Phaser/mechanics architecture, not a game
rewrite: camera permission, horizontal head-position tracking, keyboard fallback,
pause/reacquisition, gates, survival scoring, results, replay, leaderboard, and
cleanup paths remain in place. Nothing was published.

### Smallest clean change set implemented

- `src/game/config.js` holds the new tunable action constants: rock radius,
  action/dense-section start rows, ramp/log/ice dimensions, 1.1-second jump,
  +5 clean-log bonus, ice steering/drift/recovery, and near-miss distance.
- `src/game/mechanics.js` extends the existing deterministic round model with
  explicit airborne, landing, sliding, recovery, near-miss, action-bonus, and
  crash-type state. Gate scoring remains +10 once, active survival remains +1
  per completed active second, missed gates remain zero, and gate poles remain
  nonfatal. A successful airborne log clearance adds +5. Grounded log contact,
  rocks, and trees end the run on first swept contact.
- Course rows still use the original gate/tree base. Later rows layer one of
  three readable patterns: rock walls with a safe gap, a yellow ramp aligned to
  a full-width fallen log, or a blue ice strip with bounded drift. From row 12,
  occasional paired rock walls demand a faster left/right response. Required
  lanes and the next gate are clamped using worst-case speed and available
  steering distance, so generation always preserves a reachable route.
- Ice temporarily reduces steering to 45%, applies lateral drift, then decays
  that drift during grip recovery. Movement still consumes the same normalized
  `[-1, 1]` direction and the same playfield bounds, so keyboard and existing
  head-position controls share one behavior path.
- `src/game/SkiGame.js` adds original vector rendering for gray rocks, brown
  logs, yellow ramps, and translucent ice. The skier visibly lifts and casts a
  smaller shadow while airborne; landing snow, slide spray, near-miss, clean
  jump, restored-grip, and type-specific crash feedback make state changes
  visible without adding external art or another animation loop.
- `src/main.js` and `src/style.css` add an Action HUD state, concise in-slope
  feedback, updated instructions, and result fields for clean jumps/action
  bonus. Result crash copy distinguishes tree, rock, and log contact. The HUD
  remains responsive and the feedback is static under reduced motion.
- `tests/mechanics.test.js` adds deterministic cases for ramp launch/landing,
  clean-log scoring, grounded-log crash, ice steering/drift/recovery, near
  misses, action-pattern route reachability, late dense sections, and bounded
  entity count through a full safe run. The browser full-round assertion now
  includes the clean-jump bonus.
- `README.md` and `tests/README.md` describe the new controls, score extension,
  course guarantees, automated coverage, and manual difficulty checks.

### Commands and actual outcomes

| Check | Actual outcome |
| --- | --- |
| `npm.cmd test` | Exit 0; **49 passed**, 0 failed (15 mechanics cases) |
| `npm.cmd run build` | Exit 0; model verified, WASM copied, 17 modules transformed, build completed in 635 ms |
| Production warning | On-demand Phaser chunk is 1,210.74 kB / 324.13 kB gzip and remains over Vite's 500 kB warning threshold; build succeeds |
| `npm.cmd run test:browser -- tests/browser/skiing.spec.js --reporter=line` | The original crash/replay/navigation case completed and the full 60-second action round completed, allowing the runner to start case 3. The final narrow/pause/fast-exit case then stalled without a result summary. A focused retry also stalled without a summary; both processes were interrupted, so neither command has an exit-0 claim |
| Development URL | Existing server returned HTTP 200 at <http://127.0.0.1:5173/> |
| Production preview URL | Rebuilt output is available from the existing preview at <http://127.0.0.1:4173/> |

The deterministic center route completed exactly 60 active seconds with all 42
gates, 11 clean log jumps, +55 action bonus, no crash, and a bounded maximum of
32 live entities. This verifies the route contract and scoring with fake
timestamps; it is not a claim that every random run has been human-played.

### Visual review and remaining manual checks

The captured 1366×900 Chrome gameplay frame was inspected. The five-part HUD
fits, the skier/gates remain clear, and rocks plus the ice strip are visually
distinct at course depth. Browser automation completed the original crash flow
and the full deterministic 60-second route. The narrow case has prior Milestone
7 coverage, but its post-upgrade attempt did not produce a result summary. A
human still needs to play several
random rounds on the actual event laptop and judge reaction time, weave spacing,
ramp/log readability, ice recovery, late dense sequences, near misses, and each
crash type. The same checks should be repeated with physical webcam steering;
no real webcam test was performed here, so direction, latency, lighting, and
spectator behavior retain their existing manual status.

There is no known deterministic gameplay or build blocker. The existing
Windows Playwright teardown issue, Phaser bundle warning, physical
booth/laptop checks, and absent Git repository/deployment
inputs remain. The next original milestone (publication) was not started.

## 2026-11-21 — Milestone 7 implementation complete; physical release checks pending

The authoritative plan and complete progress record were read before changes.
This milestone polishes and audits the release candidate without changing any
gameplay rule, publishing, creating a Git repository, adding a deployment
workflow, or claiming a physical webcam test.

### Polish and cleanup delivered

- `src/game/SkiGame.js`: improved the original vector rendering with layered
  snowfield depth, fixed-count scrolling snow sparkles, clearer course edges,
  higher-contrast inward-facing gate flags and striped poles, stronger tree/gate
  shadows, and a larger outlined skier silhouette with visible helmet, jacket,
  scarf and skis. Crash feedback now adds a readable red wash, double ring, X,
  and fixed snow-burst marks. Mechanics, collision radii, gate openings, spawn
  rules, scoring, speeds and timing are unchanged.
- `src/style.css`: added the four-color header rail, panel hierarchy, subtle
  screen entrance, color-grouped HUD, clearer webcam guide/center marker,
  stronger gameplay/camera framing, narrow HUD/camera rules, and responsive
  leaderboard text. Reduced-motion mode disables the new entrance and existing
  title/particle motion. No JavaScript animation loop was added.
- `src/main.js`: reorganized camera setup into a two-column laptop layout so the
  preview, permission/fallback controls, calibration, meter, privacy copy and
  Home action fit together at 1366×900. It collapses to one column on narrow
  screens. IDs, permission behavior, local-only video processing and cleanup
  paths are unchanged. The stale “coming later” sound helper now states that
  effects are disabled in this build; the visible preference remains muted by
  default and no audio autoplays.
- `index.html`: replaced the old setup-preview description with an accurate game
  description.
- `.gitignore`: retained `node_modules/`, `dist/`, caches, coverage, reports,
  logs, environment files, AWS data, local event data and generated WASM ignores;
  added common `.pem`, `.key`, `.p12` and `.pfx` credential patterns.
- Removed the unused `.future-action` demo CSS. Source audit found no TODO/FIXME,
  debug logging, or other placeholder implementation in `src/`.
- `tests/browser/skiing.spec.js`: the full virtual round now returns Home and
  resumes its fake clock after assertions as an additional cleanup attempt. The
  Windows post-test Chrome-close hang still occurs and is documented below.
- `README.md`: completed release-candidate setup, controls, privacy, booth
  positioning, local leaderboard scope, testing limitation, ignore policy,
  representative subpath verification, and Milestone 8 preparation. No live URL
  or deployment success is claimed.

No supplied branding appeared: `public/assets/branding/` still contains only
`.gitkeep`. No logo was fabricated or recolored.

### Commands and verified outcomes

| Check | Actual outcome |
| --- | --- |
| `npm.cmd test` (final) | Exit 0; **45 passed**, 0 failed |
| `npm.cmd run build` (final root build) | Exit 0; local model verified, WASM copied, 17 modules transformed, generated in 578 ms |
| Production warning | On-demand Phaser chunk is ~1,204 kB / 322 kB gzip and remains above Vite's 500 kB warning threshold; build succeeds |
| Polished crash/replay Chrome case | Exit 0; **1 passed** in 26.4s with no page errors |
| Full onboarding audit | Exit 0; **7 passed** in 15.7s: required name, navigation, explicit permission, synthetic preview/cleanup, denied/missing/busy/pending/unsupported states, fallback, focus, widths and reduced motion |
| Final camera-layout regression | Exit 0; **2 passed** in 8.5s: synthetic camera cleanup plus responsive/focus/reduced-motion coverage |
| Leaderboard audit | Exit 0; **1 passed** in 6.3s: persistence, competition ranks, rank-five ties, clear/cancel and scoped storage |
| Full vision file | All **6/6 assertions passed**: real local runtime, calibration/direction, tracking loss/recovery, fallback, reset, camera replay cleanup, model failure and WASM failure. Windows hung after the cases while closing Chrome, so the run was interrupted and no exit-0 claim is made |
| Isolated virtual 60-second round | All assertions passed in 48.7s: speed ramp, gates, survival points, exact timer finish, results and leaderboard. Windows again hung after the passed case while closing Chrome; no exit-0 claim is made |
| Representative subpath build | `npm.cmd run build -- --base /ski-check/` exit 0; 17 modules transformed |
| `/ski-check/` production browser audit | Exit 0; **2 passed** in 9.4s: Phaser/narrow/focus-loss navigation and real VIDEO FaceLandmarker loading local model/WASM with no runtime remote request |
| Final root production preview | `http://127.0.0.1:4173/` started successfully |
| Final preview asset audit | HTML, hashed CSS/app/Phaser/vision bundles, model, both loaders and both WASM binaries all returned HTTP 200 with expected nonzero sizes |
| Git inspection | No `.git` repository, branch or remotes exist; no history, remote or publication was changed |

The final normal `/` build was restored after the representative subpath test.
The production preview was left running at <http://127.0.0.1:4173/> for review.

### Visual and responsive review actually performed

Fresh 1366×900 screenshots of the settled landing and active game were generated
and visually inspected. The grid/particles remain behind content, four-color
accents are restrained, the complete slope fits, HUD groups are readable, gate
openings are clear, and the skier remains visible against the snow. A synthetic
camera screenshot was inspected after the two-column change: the centered guide,
mirrored-preview label, permission status, fallback, calibration controls, meter,
privacy statement and Home action fit in the laptop viewport. The first ad-hoc
synthetic screenshot attempt lacked the suite's software-graphics flags and
timed out; repeating with the tested flags succeeded. The automated 390px case
confirmed no horizontal overflow and a graceful one-column camera/game layout.

These were Chrome automation and image inspection, not a physical webcam,
screen-reader, or human full-round usability session.

### Release blockers and required manual checks

1. **Physical event laptop not tested here.** The user must allow/deny the real
   permission prompt, verify the built-in webcam and hardware indicator, confirm
   neutral/left/right horizontal motion and tilt independence, move toward/away,
   lose/reacquire the face, hide the real tab, replay repeatedly, and inspect
   cleanup after Home/results/page exit.
2. **Crowded booth not tested here.** Walk out of frame, have a spectator enter,
   return, and repeat under actual booth lighting. Confirm detectable uncertainty
   pauses instead of steering and explicit Resume is required. FaceLandmarker
   cannot authenticate identity or reliably reject a similarly positioned
   spectator; that limitation remains.
3. **Human game/readability check pending.** Play random full keyboard and camera
   rounds on the actual display; judge difficulty, performance, snow/gate/skier
   clarity, crash feedback, camera-panel fit, sound preference messaging, results,
   replay and local leaderboard clear/cancel with disposable data.
4. **Repository/deployment inputs are absent.** Confirm GitHub owner, repository,
   visibility and intended Pages path before initializing/connecting Git, setting
   Vite base, or adding the Actions workflow. HTTPS/live-camera checks belong to
   Milestone 8. Nothing is published.
5. **Automation teardown issue.** Individual/focused browser commands exit 0 and
   all 17 assertions have passed across this audit, but longer MediaPipe or
   virtual-clock processes can hang after completion while Windows closes Chrome.
   Resolve or isolate that runner behavior before requiring one monolithic CI
   browser command.
6. Official branding is still missing. The large Phaser chunk warning is
   nonblocking because the chunk loads on demand, but remains a performance item
   for the real laptop review.

### Next milestone — not started

Milestone 8 is publication to a confirmed GitHub repository and GitHub Pages.
It requires explicit repository details, Git initialization/remote verification,
the deployment workflow, successful Actions run, live HTTPS URL, and deployed
camera/game/leaderboard checks. Stop here until that separate instruction.

## 2026-11-21 — Milestone 6 complete

The authoritative plan and existing progress record were read before changes.
This milestone completes results, replay, Home reset, and the browser-local
leaderboard only. It does not add a backend, shared online rankings, release
polish, deployment, or publication.

### Changes delivered

- `src/leaderboard.js`: implemented the versioned
  `gdg-aaup:ski-slalom:leaderboard:v1` store. Names reuse the existing Unicode
  NFC/whitespace validation and compare case-insensitively. Each normalized name
  keeps one best result: higher score first, then longer integer active survival
  milliseconds. Exact personal ties retain the earlier entry without another
  write. Entries sort by score, survival, saved timestamp, then normalized name.
- Stored data is schema-validated, including unique normalized names, nonnegative
  integer scores/timestamps, and active time within the 60-second round. Invalid
  JSON/records and storage read/write/delete exceptions return explicit errors
  instead of being silently trusted or reported as successful.
- Exact score/survival ties receive shared competition ranks. All entries remain
  visible; UI rows with competition ranks 1–5 are highlighted, including every
  tie at fifth rank.
- `src/main.js`: completed attempts save exactly once behind both the scene's
  finish guard and a navigation-generation finish guard. Results display player,
  score, gates, active survival time, crash/timer reason, and accurate saved/new
  best/existing best/error status. Keyboard replay creates a fresh round. Camera
  replay first closes its model/tracks and returns to camera setup with Start
  disabled until the player explicitly enables and recalibrates.
- Home now stops camera/tracking through the existing lifecycle, destroys the
  game, clears the temporary result/player/control session for the next person,
  and leaves versioned local bests intact. A blank name still cannot start.
- The leaderboard loads on every visit/refresh. Organizer **Clear Leaderboard**
  opens an accessible confirmation with explicit Confirm Clear and Cancel.
  Confirm uses `removeItem` for only this game's key; `localStorage.clear()` is
  never called. Cancel changes no scores and reports that outcome.
- `src/style.css`: added readable ranked-table, highlighted-rank, save-status,
  destructive-action, and confirmation styles using the existing palette.
- `tests/leaderboard.test.js`: seven deterministic unit cases for name
  normalization, best replacement, survival tiebreaks, exact/duplicate attempts,
  competition ties, invalid/corrupt data, storage failures, and scoped clear.
- `tests/browser/leaderboard.spec.js`: persisted seven-row test data, verified
  deterministic ranks `1, 2, 2, 4, 5, 5, 7`, all entries and fifth-rank ties,
  Cancel, confirmed clear, unrelated-key preservation, and empty state after a
  real page refresh.
- Existing onboarding, skiing, and vision browser cases were updated for Home
  reset, saved results, leaderboard display, and camera replay recalibration.
- `README.md`, `tests/README.md`, and this record now explain the local-only
  leaderboard and actual checks. GitHub Pages remains static hosting and cannot
  share these scores between browsers/devices.

### Commands and actual outcomes

| Check | Actual outcome |
| --- | --- |
| `npm.cmd test` (final) | Exit 0; **45 passed**, 0 failed, including 7 leaderboard cases |
| `npm.cmd run build` (final) | Exit 0; local model verified, WASM copied, 17 modules transformed, production output generated in 603 ms |
| Build warning | Existing on-demand Phaser chunk remains ~1,203 kB / 322 kB gzip and exceeds Vite's 500 kB warning threshold; build succeeds |
| `npm.cmd run test:browser -- tests/browser/leaderboard.spec.js` | Final exit 0; **1 passed** in 5.4s. The first run correctly exposed a test reseeding-on-refresh issue; the fixture was fixed to seed once per browser session |
| Keyboard result/replay focused Chrome case | Exit 0; **1 passed** in 18.0s: crash-ended round, results, save status, replay reset, Home/player reset, and leaderboard row |
| Camera result/replay focused Chrome case | Final exit 0; **1 passed** in 19.6s: camera-controlled crash, save once, track cleanup, camera setup replay, and disabled Start until recalibration. Two earlier steering attempts missed the deterministic tree and were corrected to use a small steady displacement |
| Required-name/Home navigation focused Chrome case | Exit 0; **1 passed** in 6.8s |
| Development HTTP checks | `/`, `/src/main.js`, and `/src/leaderboard.js` returned 200; served source contains the clear flow and versioned key |
| Full 17-case browser command | Not rerun because the documented Windows Playwright/software-rendered virtual 60-second case and teardown remain unreliable; no full-suite pass is claimed |
| Repository check | Workspace still has no Git repository; no commit, remote, deployment, or publication was attempted |

### Verification performed and its limits

Browser automation completed two real Phaser rounds by first collision: one
keyboard and one synthetic-camera run. It inspected result fields/save status,
performed keyboard replay, proved camera replay requires new setup/calibration,
verified tracks ended, returned Home, and read the saved row. Separate browser
automation refreshed ranked test data and exercised clear/cancel. These are
automated Chrome checks, not a human event-laptop review. The historical virtual
60-active-second timer case was not re-passed in this milestone; deterministic
mechanics still cover the exact 60-second finish.

Still manual: finish random keyboard and physical-webcam rounds; inspect result
copy/layout; replay both; refresh/reopen the actual event browser; create same-name
case/whitespace variants, higher/lower/equal-score attempts and survival
tiebreaks; inspect tied rank five with realistic names; and test clear/cancel
using disposable event data. Also verify private/restricted storage errors in the
target browser. Prior webcam direction, lighting, spectators, tab switching,
performance, reduced-motion, and hardware camera-indicator checks remain open.

### Review, blockers, and next milestone

Open <http://127.0.0.1:5173/>. Enter a required name, finish a run, inspect the
save message, select Play Again, then Home and Leaderboard. Refresh and verify
the result persists. Use disposable data to test Clear Leaderboard → Cancel and
then confirmed clearing; confirm unrelated site settings remain untouched.

There is no known Milestone 6 functional blocker. The physical event-laptop
review, missing official branding, nonblocking Phaser bundle warning, and the
Windows full-browser-run issue remain documented. Milestone 7 is next: polish,
full test/release audit, and actual laptop checks. It was not started.

## 2026-11-21 — Milestone 5 complete

The authoritative plan and existing progress record were read in full before
changes. The inspected workspace already contained the milestone 4 local
FaceLandmarker/calibration implementation even though this record had not yet
been updated past milestone 3. This milestone adds crowded-booth safety and
pause/reacquisition only; it does not add leaderboard persistence, publication,
or face identification.

### Changes delivered

- `src/vision/calibration.js`: added a deterministic one-player tracking guard
  with a 200 ms stale-frame threshold, 450 ms loss grace, centered steering
  hold during grace, and a 900 ms stable centered reacquisition. It rejects
  missing/out-of-region faces, unreasonable calibrated size changes, and abrupt
  center/size discontinuities. Recovery must remain near the calibrated neutral
  center and size, and reaching ready state does not resume automatically.
- `src/main.js`: camera runs now arm that guard, show uncertainty/lost/recovery
  status and a live reacquisition meter, freeze steering during uncertainty,
  require explicit Resume, then use the existing 3-2-1 countdown. The exact
  message “Tracking lost — return to the center” appears in the run UI. The
  player can switch the same paused round to keyboard at any time; doing so
  closes the tracker and stops camera tracks. Home, results, pagehide, bfcache
  return, HMR disposal, and repeated screen navigation retain cleanup guards.
- Existing `src/game/SkiGame.js` pause semantics are used for tracking loss,
  browser blur, and hidden tabs: held controls clear, collision processing and
  active time stop, and Resume restarts through countdown. Listener/canvas
  destruction and the navigation generation guard prevent duplicate loops,
  starts, results, and event listeners.
- `src/style.css`: added accessible recovery-progress presentation in the
  compact camera run panel.
- `tests/trackingGuard.test.js`: seven fake-timestamp state-transition tests for
  grace/loss, stable recovery, abrupt center/size/region rejection, explicit
  resume, reacquisition reset, stale frames, invalid ordering, and full reset.
- `tests/browser/vision.spec.js`: expanded controlled camera integration through
  loss grace, frozen active time, stable centered recovery, explicit Resume and
  countdown, abrupt-change pause, same-round keyboard fallback, and cleanup.
  Movement changes are stepped through center so the synthetic input represents
  plausible physical movement rather than an impossible single-frame jump.
- `playwright.config.js`: raised the serial suite budget from 120 to 300 seconds;
  the renderer/model suite now exceeds two minutes on this Windows machine.
- `README.md`, `tests/README.md`, and this record document the behavior,
  thresholds, identity limitation, checks, and physical booth review.

MediaPipe still requests one face, but one returned face is not authenticated
and is not proof of identity. The guard only detects conservative geometric and
temporal discontinuities. A similarly positioned spectator can still be
selected, so the UI prioritizes pausing when uncertainty is detectable and
continues to instruct organizers to keep spectators out of frame.

### Commands and actual outcomes

| Check | Actual outcome |
| --- | --- |
| `npm.cmd test` | Exit 0; **38 passed**, 0 failed, including 7 new booth-guard transition cases |
| `npm.cmd run build` | Exit 0; local model verified, WASM copied, 16 modules transformed, production output generated |
| Build warning | Phaser chunk remains ~1,203 kB / 322 kB gzip and exceeds Vite's 500 kB warning threshold; build succeeds |
| `npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort` | Started successfully; Vite 8.3.8 ready in 209 ms at `http://127.0.0.1:5173/` |
| Development HTTP checks | `/` and `/src/main.js` returned 200; served source contains the tracking guard and loss status |
| Focused camera recovery browser case | Exit 0; **1 passed** in 33.5s after correcting the synthetic movement and timer-preservation assertions |
| Focus-loss/rapid-navigation browser case | Exit 0; **1 passed** in 16.6s |
| Browser suite excluding historical virtual 60-second case | All **14/14 assertions passed**, including local FaceLandmarker and all milestone 5 flows; Windows then hung while Playwright closed Chrome, so the process was interrupted and no exit-0 claim is made |
| Initial full browser suite | With the former 120s budget, 8 passed and 7 did not run before global timeout; after raising the budget, the run again stalled around the software-rendered virtual full-round case and was interrupted |
| Isolated virtual 60-second browser case | Stalled in Playwright clock/software-renderer execution and was interrupted; its deterministic mechanics coverage passes, and its prior milestone 3 browser pass remains recorded below, but it was not re-passed in this milestone |
| Repository inspection | The workspace still has no Git repository, so no status/commit/publish action was possible or attempted |

The managed Playwright process emits benign `NO_COLOR`/`FORCE_COLOR` warnings.
The real local model case also emits expected MediaPipe/TFLite CPU delegate and
feedback-tensor diagnostics. No runtime CDN request was observed; model and WASM
remain same-origin and base-aware.

### Verification performed and its limits

Automated checks prove the guard's simulated state transitions, timer freeze,
explicit recovery action, countdown restart, abrupt-change handling, keyboard
continuation, focus-loss pause, rapid navigation, local model loading, and
camera/model cleanup. The focused milestone 5 Chrome case completed with no page
errors. The mute control remains visible, defaults to off, and no audio starts.

No physical webcam or human booth test was performed. The user must check on the
actual event laptop: calibrate and verify horizontal direction; walk out of
frame; let a friend stand nearby; return centered; confirm active time remains
frozen and the game does not resume until the player selects Resume; repeat with
the friend entering before/during loss; hide and restore the real browser tab;
and repeat rounds/navigation while checking the hardware camera indicator turns
off. Test seated/standing players, distance changes, glasses, actual booth front
lighting and background motion. FaceLandmarker cannot reliably distinguish a
spectator who appears in the same center/size region, so that limitation cannot
be automated away or marked passed here.

### Review, blockers, and next milestone

Run `npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort` and open
<http://127.0.0.1:5173/>. Enter a name, enable the camera, calibrate, and start a
camera run. During play, leave the guide until the game pauses, return centered,
wait for the recovery meter, and select Resume. Test **Use Keyboard Now** before
and after loss. Camera permission is still user-initiated and frames remain
local; nothing was recorded, uploaded, or published.

Milestone 5 implementation has no known functional blocker. The physical
crowded-booth review and Windows Playwright full-suite/virtual-clock teardown
issue remain open and are not claimed passed. Missing official branding and the
nonblocking Phaser bundle warning also remain. Milestone 6 is next: results and
browser-local leaderboard persistence. It was not started.

## 2026-11-20 — Milestone 3 complete

The authoritative plan and prior progress were read before changes. This is the
keyboard prototype only; no webcam steering, MediaPipe initialization,
calibration, local leaderboard persistence, or publication was added.

### Changes delivered

- `src/game/config.js`: centralized course/render dimensions, movement bounds,
  420 px/s steering, 220–340 px/s gradual active-time speed ramp, 60-second limit,
  3-second countdown, 50 ms maximum accepted frame delta, scoring, and spacing.
- `src/game/mechanics.js`: renderer-independent round lifecycle, timestamp-based
  countdown and active play, +10 once per gate, +1 per completed active second,
  zero for misses, first tree/rock contact ending once, pause/resume, and reset.
  Swept collision finds the earliest contact within each step and freezes there;
  later gates/time do not score. Gate poles are excluded from crash detection.
- Procedural alternating red/blue gate rows use 210-unit openings and 390-unit
  spacing, bounded center changes, and trees outside a safe corridor. At maximum
  speed, rows remain more than one second apart; adjacent gates are reachable.
  Old rows are discarded and the active entity count stays bounded.
- `src/game/SkiGame.js`: on-demand Phaser 3 scene with original vector skier,
  perspective-scaled green trees and gates, snowy mountains, diagonal shadows,
  scrolling snow, course bounds, and visible frozen crash/finish feedback.
  Arrow keys/A-D steer; P pauses. Focus loss/hidden tab pauses and clears held
  inputs; explicit Resume gives another 3-2-1 countdown. Scene and listeners are
  destroyed when leaving the run. Phaser audio is disabled for this prototype.
- `src/main.js`: Start Run, 3-2-1/GO, top score/time/speed/tracking HUD, position
  meter, pause/resume, and results with Play Again/Home/Leaderboard. Valid names
  are required. Results explicitly say they are not saved. Async scene loading
  uses a navigation generation guard to prevent stale or duplicate starts.
- `src/style.css`: laptop-height-aware slope layout, narrow HUD, countdown,
  results, and game controls. Existing mute preference stays visible; sound
  effects remain unavailable and no sound autoplays.
- `tests/mechanics.test.js`: 11 deterministic unit tests.
- `tests/browser/skiing.spec.js`: 3 browser game cases; prior onboarding test
  updated to expect an enabled Start Run button.
- `README.md`, `tests/README.md`, and this log describe actual behavior/checks.

The original plan and companion prompts remain byte-for-byte unchanged (matching
SHA-256 hashes). Branding is still absent; no supplied assets were altered and
no logo was fabricated. Existing camera onboarding/cleanup remains in place.

### Commands and actual outcomes

| Check | Result |
| --- | --- |
| `npm.cmd test` (final run) | Exit 0; **20 passed**, 0 failed (11 game tests + 9 existing tests) |
| `npm.cmd run test:browser` (final run) | Exit 0; **10 passed** in 19.3s, including existing onboarding regressions |
| `npm.cmd run build` (final run) | Exit 0; 13 modules transformed and production assets generated |
| Vite production warning | Phaser scene chunk ~1,203 kB / 322 kB gzip exceeds the 500 kB warning threshold; it loads only when starting a run |
| HTTP GET existing development `/` and `/src/game/SkiGame.js` | Both 200; current Phaser scene code confirmed |
| Original document hashes | Match the pre-change hashes from milestone 1 |

Browser tests ran with approved Windows process permissions. Benign
NO_COLOR/FORCE_COLOR environment warnings were emitted. No dependencies or
deployment settings changed. Build outputs and test screenshots are ignored.

### Verification performed and its limits

Automated game checks exercised countdown exclusion, completed survival seconds,
gate success once/miss/pole behavior, swept collisions, first crash freezing,
pause/resume exclusion, exact 60-second finish, score freezing after finish,
delta caps, left/right bounds, equal movement across frame sizes, 500 generated
rows with safe openings, and fresh round reset.

Chrome actually rendered and ran the game with arrow/A-D input, pause/resume,
a tree crash, frozen results, replay, and Home navigation. A full **60 active
seconds** completed in-browser using a **virtual clock and deterministic centered
gates**: gate points, survival points, increasing speed, timer end, and result
totals were checked. This was automated, not a human real-time playtest. The
desktop keyboard-game screenshot was visually inspected; after a layout
adjustment, the full slope fits the tested 1366×900 viewport. Narrow 390px game
layout, P pause, focus-loss pause, single-canvas lifecycle, and quick exit during
module loading were also checked. No game/navigation page errors were reported
in the instrumented browser case.

Still pending: a human full-length run on the actual event laptop with random
gate layouts, subjective difficulty and smoothness, smaller laptop-height visual
review, actual browser-tab switching, and physical webcam/booth checks from prior
milestones. Automated blur events and synthetic camera streams do not establish
those checks. Face tracking/calibration and leaderboard tests remain for their
implementation milestones. No manual check is marked passed unless performed.

### Review, blockers, and next milestone

Open <http://127.0.0.1:5173/>. Enter a name → Play → Play with Keyboard → Start
Run. Wait for GO, steer with arrows or A/D, and use P/Pause to pause. Resume
counts down again. Test a gate pass/miss, a tree crash, a full timer, and Play
Again. Camera steering is still unavailable. Results are not persisted.

No remaining milestone 3 implementation blocker. Missing branding and the
nonblocking Phaser bundle warning remain documented. Milestone 4 is next:
FaceLandmarker, stable neutral calibration, and horizontal head-position steering
while preserving this keyboard game. Not started; nothing published.

## 2026-11-20 — Milestone 2 complete

The plan and prior progress were read before implementation. This milestone
adds landing/navigation and camera onboarding only. No game scene, physics,
tracking, calibration, leaderboard storage, or publishing was implemented.
The original plan and companion prompts remain unchanged (SHA-256 hashes still
match milestone 1). No new repository instructions or branding assets were found.

### Delivered behavior and files

- `src/main.js`: landing, How to Play, camera setup, keyboard placeholder,
  leaderboard placeholder, focus on screen navigation, and visible sound toggle.
  Sound starts Off and the setting survives screen navigation within the page;
  sound effects are explicitly unavailable. No audio is generated.
- `src/style.css`: white/light-gray grid, Google palette, centered bold arcade
  title and subtitle, gentle title animation, responsive controls/preview,
  visible keyboard focus, and reduced-motion rules.
- `src/particles.js`: twelve noninteractive particles/code symbols, behind
  content and only on the landing screen. CSS animation only; no animation
  loop/listeners. The layer is removed on navigation to prevent duplication.
- `src/playerName.js`: required name, Unicode NFC normalization, edge trimming,
  collapsed whitespace, and 30-code-point limit. Overlong names show an error;
  Play stays disabled for invalid names. Name is retained in memory during
  navigation and displayed via textContent, without HTML interpolation.
- `src/vision/camera.js`: explicit video-only permission, loading, unsupported,
  denied, unavailable/busy, connected, and disconnect states; retry and stream
  cleanup. Late permission results are stopped after leaving the screen.
  Main connects a mirrored inline preview with centered face guide and offers
  Turn Camera Off, Home, and Play with Keyboard. Leaving camera mode stops tracks.
- `tests/camera.test.js`, `tests/playerName.test.js`: nine unit tests.
- `tests/browser/onboarding.spec.js`, `playwright.config.js`: seven Chrome
  browser tests with synthetic media and screenshots.
- `package.json`, `package-lock.json`: pinned Playwright 1.65.1 development
  dependency and `test:browser` script; runtime dependencies unchanged.
- `.gitignore`: excludes browser test results/reports.
- `index.html`, `README.md`, `tests/README.md`, and this progress record updated.

Branding is still absent: `public/assets/branding/` contains only `.gitkeep`.
The UI uses plain event text and reports the missing logo; none was fabricated.
FaceLandmarker/model loading remains in milestone 4 and is not claimed to work.
Keyboard mode explains that play arrives in milestone 3; Leaderboard explains
that scoring/storage arrive in milestone 6. Neither shows fabricated results.

### Commands and actual results

| Command/check | Actual outcome |
| --- | --- |
| `npm.cmd install --save-dev --save-exact @playwright/test` | Exit 0; 3 development packages added, 22 audited, 0 vulnerabilities reported |
| `npm.cmd test` (final run) | Exit 0; 9 passed, 0 failed |
| `npm.cmd run test:browser` (final run) | Exit 0; 7 passed in 6.6s, installed Chrome, synthetic camera |
| `npm.cmd run build` (final run) | Exit 0; 8 modules transformed; generated production HTML/CSS/JS |
| `npm.cmd ls --depth=0` | Exit 0; Vite 8.3.8, Phaser 3.90.0, Tasks Vision 1.2.3, Playwright 1.65.1 |
| `npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort` | Existing server already occupied 5173, so second startup exited 1; existing server reused |
| HTTP GET `/` and `/src/main.js` on port 5173 | Both 200; response contains current milestone 2 camera setup code |
| Original document SHA-256 comparison | Both supplied documents unchanged |

The first sandboxed browser run reported all seven cases passing but hung during
Windows process shutdown, so it was interrupted. Approved runs outside the
sandbox completed successfully, including the final exit-0 run above. A
sandboxed attempt to inspect process command lines was denied; it did not affect
the app or final verification. The runner emits benign NO_COLOR/FORCE_COLOR
environment warnings. Its temporary test server uses port 5180.

### Browser evidence and remaining manual checks

Automated Chrome checks actually performed:

- Required/blank/overlong names, Unicode name cleanup, navigation, keyboard-mode
  placeholder, leaderboard availability message, and sound preference retention.
- No camera call until Enable Camera; synthetic video displays with nonzero
  dimensions, mirrored CSS, no audio requested, tracks ended after keyboard exit.
- Simulated denied/missing/busy camera errors, pending permission fallback, and
  absent mediaDevices support, all retaining keyboard navigation.
- Keyboard Tab focus, screen heading focus, reduced-motion CSS, bounded particle
  count after repeated navigation, and no landing/navigation page errors.
- No horizontal overflow on landing at 320, 390, 768, 1366px, or camera setup at
  390px. Desktop and mobile landing and mobile setup screenshots were generated
  in ignored `test-results/` and visually inspected: readable content, centered
  guide, visible fallback, no overlapping controls. Screens may scroll vertically.

Unit tests also exercise stale permission approvals, overlapping generations,
disconnect/retry, and cleanup. These use fake streams, not physical hardware.

Still pending on the actual event laptop: manually allow/deny the real browser
prompt, confirm the built-in webcam and mirrored image, test busy/unavailable
camera recovery, and confirm the hardware camera indicator turns off after Home,
keyboard selection, Turn Camera Off, and page exit. No physical webcam, manual
permission-prompt, screen-reader, or booth check is marked passed. No full manual
interactive browser session was performed beyond screenshot inspection.

Review at <http://127.0.0.1:5173/>. Enter a name, select Play, then explicitly
Enable Camera. Try Home and Play with Keyboard. Check How to Play, Leaderboard,
keyboard focus, narrow widths, and OS reduced-motion settings.

No remaining implementation blocker for milestone 2. Official branding is still
missing, and the physical webcam checks remain pending. No gameplay-rule
deviations, remote changes, or deployment.

### Next milestone — not started

Milestone 3: the complete keyboard skiing prototype (snowfield, gates, trees,
HUD, scoring, active-play timer, immediate crash ending). Stop here until a
separate milestone 3 instruction.

## 2026-11-20 — Milestone 1 complete

Scope: setup, dependency compatibility, modular placeholders, and asset audit
only. No gameplay, camera access, landing navigation, or publication was added.
The full authoritative plan was read before changes. Neither supplied document
was modified; before/after SHA-256 hashes match.

### Initial inspection

- Only `docs/GDG-AAUP-Ski-Slalom-Plan.md` and its companion prompts existed.
- No existing Vite project, package files, source, assets, or Git repository.
- No `AGENTS.md` found in the workspace or its ancestor directories.
- No supplied logos or other branding files. `public/assets/branding/` did not
  exist; it now contains only `.gitkeep`. No official branding was invented.
- Shared Google-inspired palette is defined in `src/style.css` using all seven
  exact plan colors. Future logos must retain filenames, colors, and proportions.
- FaceLandmarker model is missing; local model/WASM strategy is deferred to
  milestone 4. No runtime model download or CDN dependency is introduced here.

### Delivered files

- `package.json`, generated `package-lock.json`, `vite.config.js`, `.gitignore`,
  and root `index.html`.
- `src/main.js`, `src/style.css`: minimal responsive setup status page.
- Reserved modules: `src/particles.js`, `src/leaderboard.js`,
  `src/game/{SkiGame,mechanics,config}.js`, and
  `src/vision/{camera,faceTracking,calibration}.js`.
- `tests/README.md`, `public/assets/branding/.gitkeep`, `README.md`, and this log.
- `node_modules/` and generated `dist/` exist locally and are ignored.

### Commands and actual outcomes

| Check | Outcome |
| --- | --- |
| Workspace inventory, full plan read, instruction search | Completed before edits; existing docs preserved |
| `git status --short` | Reported no Git repository; no Git initialization or publication performed |
| `node --version` | `v24.16.0` |
| `npm --version` | PowerShell blocked `npm.ps1`; used `npm.cmd` thereafter |
| `npm.cmd --version` | `11.13.0` |
| Initial `npm.cmd view` calls | Failed with EPERM writing npm's cache outside the workspace; repeated with approved escalation |
| Package metadata queries | Vite `8.3.8`, engine `^20.19.0 || >=22.12.0`; Phaser `3.90.0`; Tasks Vision `1.2.3` |
| `npm.cmd install` | Exit 0; 18 packages added, 19 audited, 0 vulnerabilities reported |
| `npm.cmd ls --depth=0` | Exit 0; all three exact direct dependency versions present |
| Installed Vite package engine inspection | Confirms the engine range above; installed Node is compatible |
| `npm.cmd test` | Exit 0; **0 tests, 0 suites**. Runner startup only; no behavior tests exist yet |
| `npm.cmd run build` | Exit 0; Vite transformed 5 modules and generated HTML/CSS/JS in `dist/` |
| `npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort` | Started successfully; ready in 389 ms |
| HTTP development checks using `Invoke-WebRequest` | `/` and `/src/main.js` returned 200; module entry and setup message found |
| `npm.cmd run preview -- --host 127.0.0.1 --port 4173 --strictPort` | Started successfully |
| HTTP production preview checks | `/` and both generated CSS/JS assets returned 200 |
| Original document SHA-256 comparison | Both match their hashes captured before file creation |

Compatibility was also cross-checked against the
[official Vite setup guide](https://vite.dev/guide/); the actual installed
package's engine declaration determined the requirement.

Development URL: <http://127.0.0.1:5173/>. Production preview URL:
<http://127.0.0.1:4173/>. The development server was left running for review;
restart with the README command if the session ends. Production preview was
stopped after verification.

### Manual review and blockers

- Browser rendering, console, responsive layout, and accessibility review:
  **not performed**. Open the development URL; confirm the setup status and
  missing-branding notice are readable at laptop and narrow widths.
- Actual laptop webcam, movement direction, spectator handling, gameplay,
  reduced motion, storage, and deployment subpath checks: **pending their
  implementation milestones**, with no pass claimed.
- Phaser and Tasks Vision are installed but intentionally not imported or
  initialized by the static setup page. Their browser runtime behavior remains
  unverified until the corresponding milestones.
- Missing official logo is a branding blocker, not a setup blocker. No remaining
  milestone 1 build/startup blocker. PowerShell commands use `npm.cmd`.
- No source-of-truth deviations. No remote, workflow, or live site exists.

### Next milestone — not started

Milestone 2: landing, instructions, required player name, navigation, explicit
camera permission flow, and keyboard fallback option, with unavailable gameplay
actions represented honestly. Await a separate milestone 2 instruction.
