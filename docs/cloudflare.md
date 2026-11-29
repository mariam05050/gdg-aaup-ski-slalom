# One Worker, one shared leaderboard

GitHub remains the source of truth. `npm run build` still targets
`/gdg-aaup-ski-slalom/` for the existing Pages workflow. `npm run build:worker`
instead builds at `/`, including the local model, WASM loaders and WebGL chunk.
Both commands write `dist/`; use the command for the host you intend to preview.

## Run locally (no account or login)

Use Node 24 and installed Chrome. From the repository root:

```sh
npm ci
npm run build:worker
npm run d1:local
npm run worker:local
```

Open the URL printed by Wrangler (normally `http://localhost:8787`). Finish a
run and select **Continue to Leaderboard** to see the shared rankings. Local D1
persists under ignored `.wrangler/state`. Vite alone does not run the API.

`npm run test:worker` builds the root app, migrates an isolated temporary D1,
and runs the API and Chrome integration tests on port 8789. It checks
submission through results, ranking, ties, pagination, rejected input, root
asset paths and a failed submission followed by retry. Use `npm test` and
`npm run test:browser` for mechanics, camera and WebGL gameplay.

## Data and ranking

* `POST /api/runs` accepts JSON `{ "name": "Snow Fox", "score": 16, "activeMs": 6000 }`.
  The Worker cleans the nickname, checks integer duration, score bounds and
  scoring increments, and assigns the submission timestamp. Only a personal
  best is retained. These are client-reported event scores, not authenticated
  or independently replayed runs.
* `GET /api/leaderboard?page=0` returns `{ entries, total }`, four entries per
  page. Score descending, survival descending, earlier submission, then
  normalized nickname determine display order. Equal score and survival
  share a competition rank, including across pages. Exact duplicate attempts
  do not replace an earlier best.
* Only the Worker has the D1 binding. A successful submission returns
  `{ok:true, improved:true|false}`. The client never reads or writes browser
  scores. Failed submissions and unavailable rankings offer retry. Camera
  frames and landmarks never enter the leaderboard API.

## Connect GitHub only when deployment is approved

1. Authenticate Wrangler with **Account / D1 / Edit** and **Account / Workers
   Scripts / Edit** on the deployment account (`npx wrangler login` or a
   scoped `CLOUDFLARE_API_TOKEN` in the environment). Run `npx wrangler d1 list`.
   Reuse `ski-leaderboard` if present; only if absent run
   `npx wrangler d1 create ski-leaderboard`. Replace
   the **local placeholder UUID** in `wrangler.jsonc` with its database ID;
   keep the binding name `DB`. Review and commit that configuration in GitHub.
2. Apply the migration to that database once with an authorized account:
   `npx wrangler d1 migrations apply DB --remote`. For later schema changes,
   review and apply the pending migration before deploying code that needs it.
3. For a manual release, run `npm run build:worker` then `npx wrangler deploy`
   from the reviewed checkout. Use the HTTPS URL printed by Wrangler. Future
   releases use the same database and commands; never recreate the DB to deploy.
   Alternatively, in **Workers & Pages**, connect the Worker to Git. Select
   `mariam05050/gdg-aaup-ski-slalom`, production branch `main`, repository
   root, Node 24, build command `npm run build:worker`, deploy command
   `npx wrangler deploy`. Use the Worker name in `wrangler.jsonc`.
   Git integration may trigger its first deployment when connected.
4. Test the Worker’s `workers.dev` URL first: complete runs from two different
   browsers, confirm the shared order and retry behavior, and check camera
   permission, model loading, real steering and track cleanup on the event
   laptop. Leave `.github/workflows/deploy.yml`, Pages and any production
   domains unchanged until the tested deployment and switch are approved.
