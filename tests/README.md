# Tests

Run `npm test` (`npm.cmd test` in PowerShell if npm.ps1 is blocked).
The noninteractive Node.js test runner discovers `*.test.js` files.

Nine unit tests cover Unicode names and camera lifecycle:
explicit start, video-only constraints, cleanup, stale permission requests,
unsupported environments, device errors, and disconnection/retry.

Fifteen mechanics tests cover countdown exclusion, completed survival seconds,
pause/resume, gate scoring once/misses/poles, first-contact crash and freezing,
swept tree collisions, absence of rock collisions, ramp launch and landing, clean-log bonus and grounded
log crash, ice drift/steering/recovery, near-miss counting, 60-second finish,
delta caps, movement bounds and frame-rate consistency, fair deterministic
action-pattern generation, a full safe round, and reset.
They use fake timestamps and deterministic randomness without a renderer.

Eleven calibration/tracker unit tests cover two-second calibration, movement/
size/gap resets, timestamp handling, horizontal translation, deadzone/sign/
clamping, face-width normalization, smoothing/reset, roll-invariant paired
landmarks, invalid/multiple faces, base-aware URLs, fresh-frame monotonic
inference, cancellation, and runtime failures. Seven booth-guard tests cover
loss grace, stable grace recovery, abrupt center/size rejection, calibrated
region limits, centered reacquisition, explicit resume, stale frames, and reset.

The 44 unit cases include sound-event timing, both gate colors, jump and landing
cues, and finish-line distance across a pause. Browser checks observe actual
Web Audio sources and master mute in camera and keyboard modes.
Shared personal-best and ranking rules are tested
against local D1 in the Worker integration suite.

`npm run test:browser` runs nineteen Playwright cases in installed Google Chrome.
Two check viewport fit through a complete run and results navigation at
1366×768 and 1024×540. Game checks render with Three.js WebGL 2; real face
model checks use the same software WebGL browser.
They cover landing validation/navigation, sound preference across navigation,
decoration cleanup, synthetic video preview/mirroring/track cleanup, simulated
permission and device failures, loading/unsupported fallback, keyboard focus,
reduced motion, and widths 320/390/768/1366px. Screenshots are written to ignored
`test-results/`. The runner starts a separate Vite server on port 5180.
Three game cases exercise the real Three.js renderer with keyboard
events: countdown, both control schemes/bounds, pause/resume, crash/results,
replay/reset, navigation/cleanup, a full 60-active-second round with speed ramp,
gate/survival scoring, ramp/log jumps and action bonus, narrow layout, focus-loss
pause, and rapid exit during module loading. Full-round tests use Playwright's
virtual clock and deterministic centered safe routes. They do not replace a
human playtest of random courses.

Six vision browser cases load the real local VIDEO model/WASM on a synthetic
camera, inject controlled face positions to check calibration/left/right/game
movement, loss grace, frozen active time, stable centered reacquisition,
explicit Resume countdown, abrupt-change pause, keyboard continuation and
cleanup, repeat calibration/reset, camera crash and navigation after a failed
submission, and simulate model/WASM failure with keyboard recovery.
Controlled-face tests mock the tracker; the separate real-runtime test does not
contain a real face.

The shared board browser case verifies retries and pagination. Crash-ended
rounds check the frozen scene, submission status, viewport fit, replay and
navigation to the shared board.

Browser media is synthetic; actual laptop webcam, permission prompts, steering
direction, tilt independence, spectator substitution, booth lighting, and
walk-away/return checks remain manual. Random-course feel, reaction time, ramp/
log readability, ice recovery, and late-course difficulty also require a
human playtest. Inference
identity is never verified by these tests.

To smoke-test a production repository subpath in PowerShell:

```powershell
npm.cmd run build -- --base /ski-check/
$env:SKI_PREVIEW = '1'
npm.cmd run test:browser -- tests/browser/vision.spec.js --grep 'local runtime'
Remove-Item Env:SKI_PREVIEW
npm.cmd run build
```

The browser configuration uses software graphics, synthetic camera input, and a
600-second overall timeout for the serial renderer/model cases.

`npm run test:worker` exercises the built app and Worker against isolated local
D1, including invalid submissions, personal best replacement, tied ranks,
pagination, results submission and retry. See `docs/cloudflare.md`.
The preview check uses port 5181. On Windows, if managed Vite process teardown
hangs, start the configured server in a separate terminal and let Playwright
reuse it; stop that server with Ctrl+C after the run. A reused server must serve
this workspace and the current build.
