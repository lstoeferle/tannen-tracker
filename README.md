<h1 align="center">
  <img src="docs/readme-logo.svg" alt="Tannen-Tracker">
</h1>

![A snowy village at dusk with two muted pins for visited stops, a pink live-location marker, and a bright green pin for the active stop](docs/readme-illustration.svg)

A mobile-first, German-language web app for planning and following [Christbaumloben](https://de.wikipedia.org/wiki/Christbaumloben) tours. The tour leader plans and runs the tour in the browser; guests follow along through a link without an account or app installation.

## Features

- 🗺️ **Tour planning:** Set a date, an optional start time and group size, then add stations on an interactive map and reorder them in the station list.
- 🚦 **Tour controls:** Start and finish a tour, mark stations as visited or skipped, and undo the last station change.
- 🔗 **Guest links:** Share a route preview and live tour progress with a link you can expire, replace, or revoke. The tour name appears in supported chat previews.
- 📍 **Live location:** Send GPS updates from [OwnTracks](https://owntracks.org/), with setup instructions in the admin area. Guests can see the group’s last reported location and how old it is.
- 📱 **Home-screen access:** Install the tour leader’s app on Android or iOS and open the admin area directly.

## Plan and run a tour

1. Sign in at `/admin` and open **New tour** (**Neue Tour**). Set a name and a date, plus an optional start time and group size, then choose **Create tour** (**Tour anlegen**). Planned dates and times use `Europe/Berlin`.
2. Choose **Add station** (**Station hinzufügen**), enter a name, and tap the map or enter coordinates. Reorder stations by dragging their handles or using the arrow keys.
3. Use **Create link** (**Link erstellen**) to share the tour. The link is valid through the date set under **Valid through** (**Gültig bis einschließlich**). Replacing or revoking the link invalidates the old URL immediately.
4. Choose **Start tour** (**Tour starten**) when the group is ready. Only one tour can be active. Mark stations visited or skipped from the admin overview or tour details, and choose **End tour** (**Tour beenden**) when done. Progress is manual, including when GPS places the group at a station.

Before the start, guests see a teaser with the planned start and can preview the map. During the tour, they see progress, numbered tree pins, and the group’s last reported location when available. The group size is shown if set. The guest page refreshes every 10 seconds while visible. Once a tour is finished or more than 48 hours overdue, the guest API returns only its ended status, name and optional group size. The cutoff uses the planned start in `Europe/Berlin`, or the end of the planned day if no time was set.

A fresh GPS fix within 20 metres of the current station makes its pin pulse in magenta in place of the separate location marker. When the GPS fix is five minutes old, the last known location is shown in grey.

The app caches recently viewed map tiles on this device until they expire or are evicted. Tour pages, guest links, and live tracking still need a connection.

## Local development

Use the Node.js 26 version pinned in [`.nvmrc`](.nvmrc). Run `nvm install` and `nvm use` from the project directory. If Corepack is missing, install it with `npm install --global corepack`. Corepack uses the pnpm version pinned in [`package.json`](package.json).

Copy [`.env.example`](.env.example) to `.env`, then set distinct high-entropy values for `NUXT_ADMIN_TOKEN`, `NUXT_TRACKING_TOKEN`, and `NUXT_SESSION_PASSWORD` (at least 32 characters). Keep `NUXT_SESSION_PASSWORD` stable so the admin can retrieve existing guest URLs.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm dev` creates the SQLite directory if needed and applies migrations before starting Nuxt. It uses `NUXT_DATABASE_PATH` from the environment or `.env`, and defaults to `./data/tannen-tracker.sqlite`.

Open [localhost:3000/admin](http://localhost:3000/admin) and enter the admin token in **Admin-Passwort**. Keep `NUXT_APP_ORIGIN` equal to the exact origin in the browser, without a trailing slash. The admin session cookie is Secure; use `localhost` for local testing and trusted HTTPS for admin access from another device.

### Database and checks

SQLite is managed by Drizzle. [`drizzle/0000_baseline.sql`](drizzle/0000_baseline.sql) creates the schema on a fresh database. To apply migrations without starting Nuxt, run `pnpm db:migrate`. After editing [`server/db/schema.ts`](server/db/schema.ts), use `pnpm db:generate` to generate a migration.

If you already have a `tannen.sqlite` database, keep `NUXT_DATABASE_PATH` pointed at that file to retain your saved tours.

```sh
pnpm lint
pnpm typecheck
pnpm build
pnpm test
```

`pnpm test` runs all suites. Use `pnpm test:unit` to check app and server logic and Vue components without a production build, or `pnpm test:components` to run only the Vue suite. After building, `pnpm test:integration` starts the built server with a temporary SQLite database and covers access control, tour progress, guest links, location updates, and persistence across a restart.

German is the only supported UI language. Edit messages in [`i18n/locales/de.json`](i18n/locales/de.json). To add a locale, add a matching catalog, register it in [`nuxt.config.ts`](nuxt.config.ts), and define its date formats in [`i18n/i18n.config.ts`](i18n/i18n.config.ts).

## Staging and deployment

On a host with Docker and the Compose plugin, copy [`.env.example`](.env.example) to `.env`, restrict it with `chmod 600 .env`, and set:

- `NUXT_APP_ORIGIN` to the exact public HTTPS origin (for example `https://tours.example.org`, with no trailing slash).
- `NUXT_DATABASE_PATH=/app/data/tannen-tracker.sqlite` for a new deployment. Keep an existing database’s path when upgrading.
- `NUXT_ADMIN_TOKEN` and `NUXT_SESSION_PASSWORD` to separate secrets generated with `openssl rand -hex 32`. Keep the session password stable across deployments.
- `NUXT_TRACKING_USERNAME` (for example `leader`) and a separately generated `NUXT_TRACKING_TOKEN` when using location sharing. Leave both blank to disable tracking.

Save this as `compose.yaml` beside the `Dockerfile`:

```yaml
services:
  tannen-tracker:
    build: .
    env_file: .env
    restart: unless-stopped
    ports:
      - "127.0.0.1:3000:3000"
    volumes:
      - tannen-data:/app/data
    read_only: true
    tmpfs:
      - /tmp:rw,noexec,nosuid,nodev,size=64m,mode=1777
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    mem_limit: 256m
    pids_limit: 128

volumes:
  tannen-data:
    name: tannen-data
```

```sh
docker compose up -d --build
docker compose ps
```

The container applies database migrations at startup. Point a host-based HTTPS reverse proxy at `127.0.0.1:3000`, redirect HTTP to HTTPS, and disable proxy caching for `/admin`, `/t/*`, and `/api/*`.

See the [deployment notes](docs/deployment.md) for an Nginx example, non-Docker setup, launch checks, and backups.
