# Tannen-Tracker

🎄 A mobile-first, German-language web app for planning and following [Christbaumloben](https://de.wikipedia.org/wiki/Christbaumloben) tours. The tour leader plans and runs the tour in the browser; guests follow along through a link without an account or app installation.

## Plan and run a tour

1. Sign in at `/admin` and choose **Tour anlegen**. Set a name and a date, plus an optional start time and group size. Planned dates and times use `Europe/Berlin`.
2. Add named stations by tapping the map or entering coordinates. Reorder stations by dragging their handles or using the arrow keys.
3. Use **Link erstellen** to share the tour. The link is valid through the date set under **Gültig bis einschließlich**. Replacing or revoking the link invalidates the old URL immediately.
4. Choose **Tour starten** when the group is ready. Only one tour can be active. Mark stations visited or skipped from the admin overview or tour details, and choose **Tour beenden** when done. Progress is manual, including when GPS places the group at a station.

Before the start, guests see a teaser with the planned start and can preview the map. During the tour, they see progress, numbered tree pins, and the group’s last reported location when available. The group size is shown if set. The guest page refreshes every 10 seconds while visible. Once a tour is finished or more than 48 hours overdue, the guest API returns only its ended status, name and optional group size. The cutoff uses the planned start in `Europe/Berlin`, or the end of the planned day if no time was set.

A fresh GPS fix within 20 metres of the current station makes its pin pulse in magenta in place of the separate location marker. When the GPS fix is five minutes old, the last known location is shown in grey.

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

The integration tests start the built server with a temporary SQLite database and cover access control, tour progress, guest links, location updates, and persistence across a restart.

## Staging and deployment

### Docker on an Ubuntu VM

The VM needs Docker; Node.js and pnpm are handled inside the build. Copy `.env.example` to `.env`, restrict access with `chmod 600 .env`, and set:

- `NUXT_APP_ORIGIN` to the exact public HTTPS origin (for example `https://tours.example.org`, with no trailing slash).
- `NUXT_DATABASE_PATH=/app/data/tannen-tracker.sqlite` for a new deployment. Keep an existing database’s path when upgrading.
- `NUXT_ADMIN_TOKEN` and `NUXT_SESSION_PASSWORD` to separate random secrets. Run `openssl rand -hex 32` separately for each secret. Keep the session password stable so saved guest URLs remain displayable. To revoke existing admin sessions, replace the admin token and recreate the container; guest links are unaffected.
- `NUXT_TRACKING_USERNAME` (for example `leader`) and a separately generated `NUXT_TRACKING_TOKEN` when using location sharing. Leave both blank to disable tracking.

Production rejects invalid origins, short or reused secrets, and incomplete tracking credentials. Run the production image rather than publishing `pnpm dev`.

```sh
docker build -t tannen-tracker .
docker volume create tannen-data
docker run -d --name tannen-tracker --restart unless-stopped \
  --env-file .env \
  -p 127.0.0.1:3000:3000 \
  -v tannen-data:/app/data \
  --read-only --tmpfs /tmp:rw,noexec,nosuid,nodev,size=64m,mode=1777 \
  --cap-drop ALL --security-opt no-new-privileges=true \
  --memory=512m --pids-limit=128 \
  tannen-tracker
```

The container applies database migrations before starting the server. Check startup with `docker logs tannen-tracker` and readiness with `docker inspect --format '{{.State.Health.Status}}' tannen-tracker`. The health check verifies that SQLite is readable; Docker does not automatically restart an unhealthy container unless its process exits.

Run one app container. Allow inbound web traffic only to the HTTPS reverse proxy (plus port 80 for redirects and certificate renewal if needed); keep port 3000 private. If the proxy also runs in Docker, use a dedicated private Docker network and proxy to `tannen-tracker:3000` without publishing the app’s port. The named volume works with the container’s `1000:1000` user. A bind-mounted database directory must be writable by that user, including space for SQLite’s sidecar files.

### Deploy without Docker

Use Node.js 26 and Corepack, then build on the target OS and architecture (`pnpm install --frozen-lockfile && pnpm build`), since the SQLite driver has a native binary. Set `NUXT_APP_ORIGIN` to the public HTTPS origin and `NUXT_DATABASE_PATH` to an absolute path on a persistent volume. Supply environment variables to the release process and server; `pnpm start` does not load `.env`. Apply migrations before starting each release:

```sh
pnpm db:migrate
HOST=127.0.0.1 PORT=3000 pnpm start
```

### HTTPS reverse proxy

Terminate TLS at the proxy, redirect HTTP to HTTPS, and leave proxy/CDN caching disabled for `/admin`, `/t/*` and `/api/*`. Preserve the app’s `Cache-Control`, `Referrer-Policy` and security headers. The app sends its CSP in report-only mode: check the browser console on admin and guest pages before enforcing a policy, including Nuxt startup and Leaflet tiles. Add HSTS at the proxy after verifying that HTTPS works.

Only enable `NUXT_TRUST_PROXY_CLIENT_IP=true` if **every** upstream request comes from a proxy that overwrites `X-Tannen-Client-IP` with a verified client address. Otherwise, leave it off: the app applies its ten-attempt login limit to the immediate connection IP, which is shared by clients behind that proxy. If you add a CDN or another load balancer, configure the proxy to accept forwarded addresses only from that service’s trusted network ranges.

#### Nginx example

This example assumes Nginx and Docker run on the same VM and the TLS certificate already exists. Replace the hostname and certificate paths. The `map`, `limit_req_zone` and `log_format` directives belong in Nginx’s `http` context (an Ubuntu `sites-enabled` file is normally included there).

```nginx
map $uri $tannen_login_ip {
    default "";
    ~*^/api/auth/login/?$ $binary_remote_addr;
}
map $uri $tannen_tracking_ip {
    default "";
    ~*^/api/tracking/location/?$ $binary_remote_addr;
}
map $uri $tannen_guest_ip {
    default "";
    ~*^/api/t(?:/|$) $binary_remote_addr;
}
limit_req_zone $tannen_login_ip zone=tannen_login:1m rate=3r/m;
limit_req_zone $tannen_tracking_ip zone=tannen_tracking:1m rate=2r/s;
limit_req_zone $tannen_guest_ip zone=tannen_guest:1m rate=20r/s;
log_format tannen_safe '$time_iso8601 $status $request_time';

server {
    listen 80;
    server_name tours.example.org;
    access_log off;
    error_log /dev/null crit;
    return 308 https://tours.example.org$request_uri;
}

server {
    listen 443 ssl;
    server_name tours.example.org;
    ssl_certificate /etc/letsencrypt/live/tours.example.org/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/tours.example.org/privkey.pem;
    # Enable after validating HTTPS:
    # add_header Strict-Transport-Security "max-age=31536000" always;

    access_log /var/log/nginx/tannen-tracker.log tannen_safe;
    # Nginx error logs can include the full guest URL.
    error_log /dev/null crit;
    client_max_body_size 64k;
    client_header_timeout 10s;
    client_body_timeout 10s;
    limit_req_status 429;
    limit_req zone=tannen_login burst=5 nodelay;
    limit_req zone=tannen_tracking burst=20 nodelay;
    limit_req zone=tannen_guest burst=60 nodelay;

    location = /api/health { return 404; }
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Tannen-Client-IP $remote_addr;
        proxy_cache off;
    }
}
```

Run `sudo nginx -t` before reloading. The sample guest limit allows bursts from groups sharing a connection; budget for one request per guest every ten seconds. With Caddy or another proxy, apply equivalent client limits, timeouts and log filtering at the proxy or an upstream firewall; stock Caddy has no built-in per-client rate limiter.

### Tracking and launch checks

Send `POST` requests to `https://tours.example.org/api/tracking/location` with HTTP Basic authentication using `NUXT_TRACKING_USERNAME` and `NUXT_TRACKING_TOKEN`. Any compatible client can send JSON with `_type: "location"`, `lat` and `lon` in decimal degrees, `tst` in Unix seconds and optional `acc` in metres. Start a tour before sending fixes. The server keeps only the latest fix recorded during an active tour and clears it on finish or undo start. Start the walking test with a **120-second** reporting interval.

Before sharing a real tour, follow the [two-phone rehearsal](docs/mvp-implementation.md#5-verify-deploy-and-rehearse). Check the HTTPS redirect, Secure admin cookie and login limits from outside the VM. Confirm the direct app port is unreachable, the guest API sends `no-store`, and a revoked link stops working. Verify that neither the proxy nor monitoring and tracing services record guest URLs, request bodies, authentication headers, cookies or GPS coordinates. Use a disposable guest link for these checks.

Both themes use [OpenStreetMap standard tiles](https://operations.osmfoundation.org/policies/tiles/), with attribution and an origin-only referrer on tile requests so the guest token is never forwarded. Use a provider appropriate for the expected traffic if the deployment outgrows the public tile service.

### Backups and updates

- Treat guest URLs as credentials. Share them only with intended guests and revoke them after use. Agree how long to retain tours and backups: named stops and coordinates can identify private homes.
- Schedule SQLite online backups using `sqlite3`’s `.backup` command (with the database’s volume mounted) or SQLite’s backup API. Copying the main database file while the app is running can miss writes in the WAL. Keep backups encrypted and access-restricted. Store `.env` separately with equivalent protection; the original session secret lets a restored deployment display existing guest URLs.
- Rehearse restoring into a fresh volume using a separate test instance. Run `PRAGMA integrity_check`, then confirm admin login, existing tours and guest links work. Stop the production container before replacing its database, and retain the original volume until the restored instance is verified.
- Before updating, back up SQLite and keep the previous image. Rebuild, stop and remove the old container, then start the new image with the same `.env` and volume. Check container health, logs and a test tour. If a release changed the schema, use its pre-update database backup for rollback.
- Enable Renovate for the repository to receive dependency and Docker base-image update PRs. Review updates, rerun `pnpm audit --prod`, lint, type checking and the integration tests, and rebuild the image before deploying.
