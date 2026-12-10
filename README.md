# Fitness Pizza

Fitness Pizza is a personal fitness tracker for an HCI and software testing demonstration. Its Vue 3 frontend uses TypeScript, Pinia, and Chart.js. Its REST API uses Node.js's built-in HTTP server and PostgreSQL.

## Run with Docker

Prerequisites are Docker Engine or Docker Desktop with the Compose v2 plugin. Copy [.env.example](.env.example) to `.env` and set `POSTGRES_PASSWORD` to a password for this installation. Docker Compose reads `.env` automatically.

```sh
docker compose up --build -d --wait
```

Open [http://localhost:8080](http://localhost:8080). The backend runs migrations and loads two demo routines, six workouts, and three goals before serving requests. The seed runs once per database, so restarting preserves edits and deletions. Demo dates are relative to the first seed. Set `SEED_DEMO=false` in `.env` to start without sample data.

Use `docker compose down` to stop the application and retain PostgreSQL data. The frontend port and bind address are configurable via `WEB_PORT` and `BIND_ADDRESS`.

Docker Compose uses Pacific time for demo workout dates and times. Set `TZ` in `.env` to use a different time zone.

## Run for development

Install Node.js 22 LTS and start PostgreSQL 17. Create an empty database called `fitness_pizza`. From the project root run `npm ci`. In the API terminal, set `DATABASE_URL` to your PostgreSQL connection string and run `npm run dev:api`. Set shell variables with `export DATABASE_URL=...` on Bash or `$env:DATABASE_URL = '...'` in PowerShell.

In a second terminal run `npm run dev` and open the address Vite prints. Vite proxies `/api` to `http://localhost:3030`. Use `API_PROXY_TARGET` to change the proxy upstream. The frontend base path can be configured at build time through `VITE_API_URL`. If the API is on a different origin, set `FRONTEND_ORIGIN` to the exact frontend origin on the backend. For local seeding, run `npm run build:api` followed by `npm run seed` with the API's database settings. The API also supports the standard PostgreSQL environment variables `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and `PGPASSWORD`.

## Test and build

```sh
npm run typecheck
npm run lint
npm test
npm run coverage
npm run test:integration
npm run build
```

Set `TEST_DATABASE_URL` to a separate PostgreSQL database whose name ends in `_test` before running integration tests. The suite creates and drops its own uniquely named schema and resets test data between cases. The test role needs schema creation privileges in that database.

The Playwright browser suite exercises cardio logging and history, routine-based workouts, and saved unit preferences through the real frontend, API, and database. Run it against a disposable Compose stack from Bash. The script removes that stack and its test volume when it finishes.

```sh
npx playwright install chromium
export COMPOSE_PROJECT_NAME=fitness-pizza-smoke-browser WEB_PORT=18080 POSTGRES_PASSWORD=test-only
docker compose build
bash scripts/smoke-compose.sh --browser
```

The Vitest unit suite covers shared business logic, Vue interactions, and backend services. V8 coverage enforces 75% in statements, branches, functions, and lines across frontend, backend, and shared application source. View the HTML report at `coverage/index.html`. CI runs the unit, API, and browser suites, uploads coverage, and builds both Docker images. The production build writes the frontend to `dist/` and the API to `dist-api/`.

## Prototype features

- **Dashboard and history** show calculated weekly statistics, activity by day, recent workouts, and goal progress. History supports activity and date filters, full details, edits, and confirmed deletion.
- **Strength logging** records multiple exercises and numbered sets, with optional RPE and previous performance for matching exercises. Routine loading copies target sets into an editable workout. Routines support editing, reordering, and confirmed deletion.
- **Cardio logging** tracks runs, walks, rides, and swims. Pace uses minutes per preferred distance unit on land and minutes per 100 meters for swimming.
- **Goals** track weekly workout counts, running or cycling distance over a date range, and heaviest lift by a deadline. Weeks start Monday and date ranges include both endpoints.
- **Settings** persist display name, weight units, and distance units. The database stores kilograms, kilometers, and minutes. Changing preferences updates the presentation of existing records.
- **Previews** include sports practice and wearable synchronization. The prototype supports manual logging and uses a single shared demonstration account. Authentication, per-user sign-in, and wearable data import are deferred.

## API

Under `/api`, the `workouts`, `exercises`, `routines`, and `goals` services support list, create, get, full replacement with `PUT`, and delete. Use `GET` or `PUT /api/preferences/demo` for preferences. The frontend calculates pace and goal progress and prepares workout drafts from the saved data. Dates use ISO calendar format. Nested record changes are transactional, and every service uses the fixed demo owner.

## GitHub CI/CD

[Fitness Pizza CI/CD](.github/workflows/ci.yml) runs for pushes and pull requests. It enforces the 75% unit coverage threshold, uploads the coverage report, runs the PostgreSQL integration suite, and builds the frontend, API, and their Docker images. The container smoke test starts the three-service stack, seeds PostgreSQL, and reads the workouts through Nginx and the API. On the default branch, the workflow saves the tested images as a commit-tagged release artifact for the deployment job.

### One-click demo in GitHub Codespaces

[Open Fitness Pizza in Codespaces](https://codespaces.new/deejay3028/Fitness_Pizza/tree/main?quickstart=1) and select **Create codespace** or resume an existing demo. GitHub builds the dev container, starts the three Compose services, and seeds the demo database. Once startup finishes, open **Fitness Pizza** on port **8080** in the **Ports** tab. Keep the port private for the shared demo account.

The demo is available while the codespace is running. Reopening the same codespace starts the stack with the existing data. For a manual retry, run `bash .devcontainer/start-demo.sh`. Deleting the codespace removes its demo database. Use the deployment job below for a host that stays online.

### Connect the central repository

The course project's central remote is [deejay3028/Fitness_Pizza](https://github.com/deejay3028/Fitness_Pizza). From the local repository, run `git status --short` and review the files before committing. The local `.env`, dependencies, build outputs, and tools are ignored.

```sh
git add --all
git commit -m "Add Fitness Pizza and CI/CD"
git push -u origin main
```

If your checkout has no remote, use `git remote add origin https://github.com/deejay3028/Fitness_Pizza.git`. Git requires a configured author name and email to create the commit and GitHub access to push it. After the first push, check the named **Test and build** job in Actions. Under the default branch's protection settings, require that status check before merging pull requests.

### Enable one-click deployment

1. Use a private repository for self-hosted deployment. On a dedicated Linux x64 host, install Docker Engine, the Compose v2 plugin, and GitHub CLI. Give the runner account access to Docker. Register a repository-specific [self-hosted runner](https://docs.github.com/en/actions/hosting-your-own-runners/managing-self-hosted-runners/adding-self-hosted-runners) with the label `fitness-pizza-deploy` and run it as a service.
2. On that host create a persistent directory, such as `/srv/fitness-pizza`, with a runner-readable `.env` based on `.env.example`. Set a PostgreSQL password. Leave the app bound to loopback and use a private network, SSH tunnel, or authenticated HTTPS reverse proxy to reach it. All visitors share one demo account.
3. Set the repository Actions variable `DEPLOY_DIR` to that absolute directory. Create the `production` GitHub environment and restrict deployments to the default branch if your plan supports deployment branch policies.
4. In GitHub, select **Actions → Fitness Pizza CI/CD → Run workflow**, select the default branch, and confirm. To also deploy after each successful push or merge to the default branch, set the repository Actions variable `DEPLOY_ENABLED` to `true`.

The deployment loads the images from the same workflow run, waits for PostgreSQL and the API, and checks that the web container can reach the API. It uses the fixed `fitness-pizza-production` Compose project so the PostgreSQL volume persists across deployments. The Actions summary records the deployed image tags. To redeploy a previous release, download and extract its `fitness-pizza-images-*` Actions artifact, set `IMAGE_ARCHIVE` to the extracted `.tar.gz` and `RELEASE_SHA` to that release's full commit SHA, and run `bash scripts/deploy-compose.sh` on the host with `DEPLOY_DIR` set. Artifacts are retained for seven days. Keep a copy of releases you may need later and check database migration compatibility before rolling back.

## Troubleshooting

- If port 8080 is occupied, change `WEB_PORT` in `.env` and rerun Compose.
- If the workspace reports an API error, check `docker compose ps` and `docker compose logs backend db`. Locally, confirm Vite's proxy target matches the API port.
- Changing PostgreSQL credentials in `.env` does not update a role in an initialized volume. Update the PostgreSQL role separately or restore the original credentials.
- If an existing Codespace shows an empty dashboard, pull the latest changes and run `bash .devcontainer/start-demo.sh` to rebuild and restart the stack. For an intentionally unseeded Docker stack, use `docker compose exec backend npm run seed` to load the samples once. When running the API directly, set `SEED_DEMO=true` to enable startup seeding.
