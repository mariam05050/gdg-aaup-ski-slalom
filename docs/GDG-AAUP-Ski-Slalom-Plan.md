# GDG AAUP Head-Tilt Ski Slalom — Project Plan

**Project:** GDG AAUP Head-Tilt Ski Slalom  
**Project folder:** `gdg-aaup-ski-slalom`  
**Companion:** `docs/GDG-AAUP-Ski-Slalom-Codex-Prompts.md`  
**Target:** One event-ready, webcam-controlled 2D browser game, published on GitHub Pages.

## 1. Purpose and source of truth

Build a polished, quick-to-learn **2D isometric-style downhill skiing game** for a busy university booth. A single player steers a skier left or right by **moving their head horizontally**, passes through slalom gates, avoids trees, and earns a score. The player's **laptop built-in webcam** is the only sensor. The game must tolerate imperfect lighting, people in the background, and frequent player changes.

This file is the authoritative specification. Follow the companion milestone prompts one at a time. Implement the simplest reliable solution consistent with this plan; record deviations in `docs/progress.md` and ask before changing gameplay rules.

## 2. Agreed scope and decisions

| Item | Decision |
| --- | --- |
| Game | Head-Tilt Ski Slalom (one game only) |
| Graphics | 2D isometric-style, minimalist arcade; diagonal scenery and perspective-scaled sprites create depth without 3D rendering |
| Input | Webcam horizontal head POSITION relative to calibrated neutral center (not head roll); keyboard arrows/A-D fallback |
| Hardware | Existing laptop and built-in webcam; no external sensors |
| Stack | Vite, vanilla JavaScript ES modules, HTML, CSS, Phaser 3, MediaPipe Tasks Vision FaceLandmarker |
| Deployment | Public GitHub repository and GitHub Pages via Actions |
| Registration | Required player name on landing page for local leaderboard; no account |
| Session | One player at a time; maximum one-minute round |
| Gameplay duration | Maximum 60 seconds of active play, excluding calibration and tracking-loss pauses |
| Objective | Pass between gates and avoid trees |
| Scoring | +10 per correctly passed gate plus +1 per completed second of active survival; no points for missed gates |
| Collision | First collision with a tree or other designated obstacle immediately ends the round |
| End | 60 seconds elapse or the player crashes, whichever comes first |
| Leaderboard | Best score per normalized player name; longest active survival breaks equal-score ties; browser-local only |

| Landing style | Bold arcade typography and animated title, still clean and readable |
| Gameplay colors | Snow-white and icy blue terrain, green trees, red/blue gate poles; Google palette for UI accents |
| HUD | Score, remaining time, speed and tracking status along top |
| Audio | Optional original sound effects, muted by default until user action, with persistent visible mute toggle |
| Countdown | 3-2-1 after successful calibration or keyboard selection; 60-second clock starts only at GO |

**Not in scope:** React, Three.js, backend, database, online multiplayer, AI API, microphone, face identification, cloud leaderboard, account login, external webcam, or storing camera footage. Do not add these without approval.

## 3. Game flow

1. **Landing:** Show supplied GDG branding, large **DevFest GDG AAUP** title, **Head-Tilt Ski Slalom** below it, required player name, Play, How to Play, and Leaderboard. Validate name before enabling Play.
2. **Camera permission:** Explain why webcam access is needed; request permission only after player action. Handle denial, no camera, unsupported browser, and model-loading failures. Provide **Play with Keyboard** as a complete fallback.
3. **Player positioning:** Display a small mirrored webcam preview with a centered face guide and instructions to stand/sit directly in front of laptop, approximately arm's length away. Keep other faces out of the frame where possible.
4. **Calibration:** Ask the player to face forward and hold their head comfortably upright for ~2 seconds. Collect a stable neutral horizontal head-position baseline. Show a progress indicator; retry if no stable face.
5. **Ready:** Show left/right steering indicator and a clear 3-2-1 countdown. Start the round only after calibration (or keyboard selection).
6. **Gameplay:** The skier stays near the lower part of the scene while snowy terrain, gates, and trees scroll toward them. Horizontal head displacement smoothly moves skier horizontally. Show score, remaining time, current speed, and a compact tracking indicator.
7. **Tracking loss:** If the face is missing or ambiguous for a short grace period, automatically pause gameplay and active-time countdown. Show "Tracking lost — return to the center". Require a stable centered face and explicit Resume (with a short countdown). Never silently switch to a spectator. Offer keyboard fallback. A single-face result from MediaPipe is not proof of identity.
8. **Results:** Show score, gates passed, and reason round ended. Offer Play Again, Home, and Leaderboard. Returning Home resets temporary camera/tracking state for the next person.
9. **Leaderboard:** Browser-local scores, highest first, best score per normalized name, clear button with confirmation. A valid name is required to start a round; save completed attempts only.

## 4. Movement and camera tracking

Use `@mediapipe/tasks-vision` FaceLandmarker in VIDEO mode. **Track horizontal head translation, not head tilt or roll.** Estimate face center using stable face landmarks, normalize its horizontal coordinate against video width and preferably face width/size so players at different distances can calibrate. Record a neutral face-center baseline during ~2 seconds of steady centered posture. Apply a small normalized deadzone, smooth the displacement, map it to horizontal skier velocity or target offset, clamp to safe limits, and correctly account for the mirrored webcam preview. Test the direction on the actual laptop; do not guess sign conventions.

- Only accept a face in a central player region and within reasonable size/stability bounds. One returned face does not establish player identity.
- Display a compact mirrored camera preview and steering meter; keep them outside the main play area.
- Process frames with timestamps, avoid overlapping detection calls, and cap delta time.
- On missing/ambiguous face or large sudden center/size changes, pause after a short grace period; require stable reacquisition and explicit Resume countdown. A spectator cannot be reliably identified or excluded by FaceLandmarker alone.
- Never save or upload camera frames or landmarks. Stop media tracks when leaving camera mode.
- Built-in laptop webcam only. Recommend positioning player close and centered, with spectators outside the field of view and good front lighting.
- Keyboard fallback must remain completely playable. If head-position tracking is unreliable in testing, report it rather than silently switching to roll-based controls.

## 5. Game mechanics

- 2D isometric-style snowfield with moving snow texture, trees, alternating red/blue slalom gates, and a clear skier sprite.
- Gates are pairs of poles with a visible opening. Passing through the opening when its scoring line reaches the skier awards **10 points once**. Missing a gate awards zero; no penalty beyond lost points. Award **+1 point per completed second of active survival** (up to 60); track fractional survival time separately for leaderboard ties. No points accrue during calibration, countdown, tracking-loss pauses, or after game over.
- Trees spawn in valid lanes with enough space to react. Avoid impossible overlapping obstacles. Increase speed slightly during the round only if it remains playable.
- The first collision with a tree or rock (NOT a gate pole) immediately ends the round; trigger readable crash feedback and freeze the final score/time. Prevent duplicate collision processing.
- Exactly one crash ends the round. The active-play timer counts down from 60 seconds and excludes calibration, pre-start countdown, and automatic tracking-loss pauses. Speed ramps gradually during active play, with a fair maximum and safe obstacle spacing.
- Use elapsed timestamps/delta time for physics and timer, not frame counting. Cap excessive delta after background tab changes.
- Prevent repeated scoring, collision damage, duplicate start, or duplicate result save.
- Keyboard fallback must support the complete round, including restart and navigation.
- No required external image or audio files: start with original simple vector/shapes and CSS; use supplied branding unchanged if present. Do not copy proprietary game art.

## 6. Design, branding, and accessibility

The landing uses a **bold, arcade-style animated title** with **DevFest GDG AAUP**, and **Head-Tilt Ski Slalom** directly below it. Center the logo/title, name input, primary Play button, and Leaderboard action with clean typography, generous spacing, rounded controls, light borders, and subtle shadows. Keep instructions brief and booth-friendly.

Use a **white background with a subtle light-gray grid**, floating particles, and floating `<>` symbols. Apply the Google-inspired palette unless supplied branding defines more specific values:

| Color | Hex | Purpose |
| --- | --- | --- |
| Blue | `#4285F4` | Main actions and accents |
| Red | `#EA4335` | Crash feedback and accents |
| Yellow | `#FBBC05` | Decorative accents and highlights |
| Green | `#34A853` | Success/gate feedback and accents |
| White | `#FFFFFF` | Background |
| Dark gray | `#202124` | Text |
| Light gray | `#E8EAED` | Grid and subtle borders |

Use all four Google colors across the UI without making every element multicolored. **Preserve the supplied GDG logo's original colors and proportions; do not redraw or recolor it.** If branding assets are missing, report this rather than fabricating an official logo.

Particles and `<>` symbols drift gently **behind** the landing content, remain noninteractive, and never obscure the gameplay canvas or controls. Respect `prefers-reduced-motion`, limit animation work, and prevent duplicate animation loops on navigation. The gameplay uses a minimalist isometric-style 2D winter snowfield with icy-blue shadows, green trees and red/blue gates with visible skier, gates, and trees; the Google palette should accent the UI, not make hazards hard to distinguish.

Keep the score, time, speed, and camera/tracking status in a compact **top HUD**. Put Play and Leaderboard on the landing screen; put How to Play nearby. Put a visible mute/unmute control on gameplay and accessible screens; sound is optional, initially muted, and may start only after user interaction. Use simple original generated sounds rather than requiring licensed audio files.

Use semantic buttons, visible keyboard focus, readable contrast, text plus color for status, and accessible messages. Avoid yellow text on white. Prioritize laptop layouts, adapt narrow screens gracefully, and never obscure the skier or camera preview. AI-or-Real image comparison cards and answer-reveal rules **do not apply** to this skiing game.

## 7. Technical structure

```text
gdg-aaup-ski-slalom/
├── docs/
│   ├── GDG-AAUP-Ski-Slalom-Plan.md
│   ├── GDG-AAUP-Ski-Slalom-Codex-Prompts.md
│   └── progress.md                  # Created by Codex
├── public/
│   └── assets/
│       └── branding/                # Only if supplied
├── src/
│   ├── main.js                      # App screens and navigation
│   ├── particles.js                 # Decorative grid particles and code symbols
│   ├── style.css                    # UI and responsive styles
│   ├── game/
│   │   ├── SkiGame.js               # Phaser scene and game lifecycle
│   │   ├── mechanics.js             # Pure scoring, timing, collision helpers
│   │   └── config.js                # Tunable gameplay constants
│   ├── vision/
│   │   ├── camera.js                # Camera permission and cleanup
│   │   ├── faceTracking.js          # MediaPipe loading and horizontal face center
│   │   └── calibration.js           # Neutral angle, smoothing, loss rules
│   └── leaderboard.js               # Versioned localStorage best scores
├── tests/
├── index.html
├── vite.config.js
├── package.json
├── package-lock.json
├── .gitignore
├── .github/workflows/deploy.yml     # Release milestone
└── README.md
```

Use **Vite + vanilla JS**, not React. The `docs/` folder holds instructions, **not** the published website. GitHub Actions deploys the generated `dist/` artifact. The generated `dist/` is a **build output**, not a hand-maintained source folder. Put public assets in `public/assets/` and resolve them against `import.meta.env.BASE_URL` for GitHub Pages subpaths. Keep dependencies minimal and pin with the lockfile.

## 8. Leaderboard and privacy

Use a game-specific versioned localStorage key, e.g. `gdg-aaup:ski-slalom:leaderboard:v1`. Store cleaned display name, normalized comparison key, best integer score, active survival milliseconds, and save timestamp. Require a valid name (trim edges, collapse spaces, max 30 characters, support Unicode). Trim/collapse whitespace, normalize Unicode and compare names case-insensitively. Keep a higher score; on equal score keep the longer active survival time; on an exact score/time tie retain the earlier entry. Highlight ranks 1 through 5, including any tied fifth-place rank, while keeping remaining entries accessible. Sort by score descending, then active survival milliseconds descending, then timestamp ascending and normalized name for stable ordering. Assign shared competition ranks for exact score/time ties (1, 2, 2, 4). Never use `localStorage.clear()`; organizer Clear Leaderboard deletes only this game's key after explicit confirmation. Catch malformed storage and write errors without falsely claiming success.

**Important:** GitHub Pages is static hosting. Scores stored in localStorage are **not shared across visitors or devices**. Use the same laptop/browser for the event leaderboard. Do not collect or transmit camera frames or biometric identifiers.

## 9. Testing and acceptance

Automated checks should cover: calibration stability and reset; deadzone and horizontal head-position sign/direction mapping; clamping; gate scoring once; survival points only on completed active seconds; missed gate zero; first collision ends the game exactly once; timer pause/resume; finish at time zero or first crash; single result save; name normalization and best score logic; storage failures. Use fake timestamps and deterministic randomness where possible.

Manual checks on the actual laptop must include:

- Webcam permission allowed/denied, camera unplug/unavailable, model load failure, keyboard fallback.
- Calibration with neutral, horizontal head movement left and right, and player moving away.
- Background spectator walks into frame; tracking pauses rather than controlling wrong person when ambiguity is detected. Acknowledge any cases that cannot be reliably detected.
- Face temporarily lost, browser tab hidden, resume countdown, camera cleanup, repeated rounds.
- Gate success/miss, immediate game over on tree hit, timer end, restart, results, local leaderboard persistence and clear/cancel.
- Smooth performance, readable laptop UI, no console errors, reduced motion.
- Build and preview with repository subpath; verify model and asset URLs.

Do not mark any test passed unless actually performed. `docs/progress.md` must distinguish automated tests, manual tests, and pending booth checks.

## 10. Milestones

| # | Deliverable | Completion gate |
| --- | --- | --- |
| 1 | Setup, dependency check, asset audit | Vite runs; docs preserved; build passes |
| 2 | Landing, instructions, camera permission and fallback | Navigable, responsive screens |
| 3 | 2D keyboard skiing prototype | Scrolling terrain, gates, trees, HUD, scoring, timer |
| 4 | Face tracking and calibration | Left/right head-position movement works; errors and preview handled |
| 5 | Crowded-booth safety and pause/resume | Loss handling, reacquisition, fallback, cleanup |
| 6 | Results and local leaderboard | Complete round, replay, local persistence |
| 7 | Polish, tests and release audit | Actual laptop checks; production preview works |
| 8 | GitHub Pages publication | Confirmed repository, successful deployment and live checks |

Stop after each milestone. Report changed files, commands, outcomes, manual review instructions, blockers, and the next milestone. Do not auto-advance.

## 11. GitHub and GitHub Pages

Publish source code to a **confirmed** GitHub repository and deploy generated `dist/` through GitHub Actions. In the final milestone:

1. Inspect git status, current branch, remotes, authentication, and workflows; never overwrite an unrelated remote or force-push.
2. Ask for the GitHub owner/repository/visibility if unknown. Suggested repository: `gdg-aaup-ski-slalom`.
3. Recheck current official Vite and GitHub Pages instructions and supported Actions versions.
4. Configure Vite `base` as `/REPOSITORY/` for project Pages or `/` for confirmed root/custom-domain Pages. Ensure MediaPipe model/WASM URLs and assets load in production. External CDN dependencies, if used, need network access on the event device; prefer a tested local model/WASM strategy where practical.
5. Create `.github/workflows/deploy.yml` with push to the actual deployment branch, `workflow_dispatch`, supported Node, `npm ci`, noninteractive tests, `npm run build`, upload Pages artifact, and deploy. Configure appropriate `contents: read`, `pages: write`, `id-token: write`, Pages environment, concurrency, and dependencies.
6. Use Settings > Pages > Build and deployment > Source > GitHub Actions. Exclude `node_modules/`, `dist/`, secrets, and local player data from commits.
7. Confirm actual workflow success and visit the actual live URL. Test camera permission on HTTPS, game assets, controls, a complete round, and local leaderboard. Do not claim deployment if it is blocked.
8. Record repository URL, workflow run, deployed commit, live URL, and verified/pending checks in README and `docs/progress.md`.

References to recheck during deployment:
- https://vite.dev/guide/static-deploy
- https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages

## 12. Final acceptance checklist

- [ ] One minimalist isometric-style 2D skiing game with no extra arcade modes.
- [ ] DevFest GDG AAUP arcade-style landing, Google palette/grid/particles/code symbols and original supplied logo.
- [ ] Top HUD, optional muted-by-default sound, player name and calibration-before-gameplay.
- [ ] Built-in webcam controls horizontal head-position steering after calibration (not tilt).
- [ ] Keyboard fallback is fully playable.
- [ ] Camera/model errors show clear recovery options.
- [ ] Crowded-booth handling pauses on detected tracking loss/ambiguity; limitations are documented.
- [ ] Snowfield, skier, gates, trees, score, speed ramp, immediate crash ending, and timer function correctly.
- [ ] Gates score once; survival seconds score once; first tree/rock crash ends the round immediately; gate poles do not end the game.
- [ ] 60 seconds maximum of active play; paused time is excluded; +10/gate and +1/completed active second.
- [ ] Results, replay, Home, and browser-local leaderboard work.
- [ ] Camera tracks are stopped on exit; no webcam data is saved or uploaded.
- [ ] Tests and build pass; manual laptop checks recorded accurately.
- [ ] Source is committed to the correct GitHub repository.
- [ ] GitHub Pages deployment succeeds and live game is checked.
