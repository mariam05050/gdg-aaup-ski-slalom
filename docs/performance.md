# Production profile: Worker root build

## Visual restoration and active-run stall investigation

Visual reference: `a7cd7a4`. Matched screenshots at Chrome zoom 100%, DPR 1,
1024×540 on the same centered course showed the optimized canvas upscaled
from 870×459. Restored the reference's native canvas (DPR cap 1.5), MSAA in
both modes and the original .04 overlap on trail segments. Light sources,
contact shadows, model geometry and snow puffs matched the reference.

`scripts/profile-stalls.mjs URL FACE.y4m OUTPUT_PREFIX [activeMs]` measures
intervals between actual slope draws, not every browser RAF. It saves a main
thread CPU profile for each mode. Default backend here was Intel UHD / ANGLE
D3D11; `SKI_SOFTWARE=1` forces SwiftShader. Same laptop, browser, viewport,
course, face fixture and first 16 active seconds before and after.
These are single matched runs per backend, not a device-wide FPS guarantee.

| Backend / control | Average rendered FPS | p95 inter-frame ms | Gaps >80 ms |
|---|---:|---:|---:|
| Intel / keyboard | 29.9 → 30.0 | 33.5 → 33.5 | 0 → 0 |
| Intel / camera | 29.9 → 30.0 | 33.5 → 33.5 | 1 → 0 |
| Software / keyboard | 25.4 → 24.3 | 50.0 → 50.1 | 0 → 1 |
| Software / camera | 24.0 → 23.9 | 66.7 → 66.6 | 4 → 2 |

Main-thread face inference p95 before: 26.4 ms Intel, 55.2 ms software.
After: no main-thread detector calls on the worker-capable browser. Inference
uses one transferable frame in flight, with no frame backlog. The game's
own callback p95 was 0.8–1.2 ms. GC sampled 2–14 ms total per 16-second
trace; no active-play asset requests. Main-thread timings do not measure GPU
execution; software rasterization remained visibly less smooth. Startup was
separate: Intel camera setup/calibration took 2.50 → 2.54 s; Start to active
play (including the three-second countdown) took 3.12 → 3.11 s.

Full 60-second Intel runs in both modes averaged 30.0 FPS, p95 33.5 ms, and
13 clean jumps each. No >80 ms gaps in countdown, keyboard turn, jumps or the
finish. The camera run used a stationary replay with actual local inference,
not a moving person or the physical webcam. Results include profiler overhead.

## Earlier optimization measurements (before visual restoration)

Compared `a7cd7a4` with this checkout using `npm run build:worker` and Vite
preview at `/` on localhost. `scripts/profile-game.mjs` uses Chrome, SwiftShader,
1024×540, a fresh context per trial, centered gates, and five wall-clock seconds
of active play. Three trials per mode; medians below. These are software
rendering measurements, not a hardware GPU or Internet latency prediction.

| Metric | Baseline | Updated |
| --- | ---: | ---: |
| Total uncompressed dist, bytes | 35,243,061 | 20,241,537 |
| Landing resource bodies, encoded bytes | 15,446 | 15,795 |
| Landing load event, ms (six navigations) | 64.1 | 72.1 |
| Keyboard rendered frames/s | 12.4 | 22.7 |
| Camera rendered frames/s | 19.9 | 16.0 |
| Keyboard WebGL draws/rendered frame | 44.0 | 33.8 |
| Camera WebGL draws/rendered frame | 46.1 | 33.5 |
| Keyboard p95 animation frame interval, ms | 116.7 | 50.1 |
| Camera p95 animation frame interval, ms | 66.7 | 83.3 |

Use `npm run preview -- --base / --port 5194` after the Worker build, then
`node scripts/profile-game.mjs http://localhost:5194 /absolute/path/to/face.y4m`.
The camera fixture was a 640×480, 30 fps, YUV420 replay of the astronaut sample
from scikit-image v0.24.0, cropped to `(65,0,385,240)` before resizing. This
exercises calibration and actual VIDEO FaceLandmarker inference during skiing;
the fixture is not a production asset. No camera data is sent to the Worker.

The dominant disk saving is an unused alternate WASM loader and binary, not
a saving on the landing request. The favicon adds a small request. Batching ski
tracks reduces draws in both modes, but camera frame rate did not improve on
this benchmark. Recheck on the event laptop with its hardware GPU and webcam.
