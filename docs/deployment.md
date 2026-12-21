# Deployment notes

The [Docker Compose example](../README.md#staging-and-deployment) runs a single app container behind a host-based HTTPS reverse proxy. The named SQLite volume works with the container’s `1000:1000` user. If using a bind mount instead, make the database directory writable by that user, including space for SQLite’s sidecar files.

## HTTPS reverse proxy

Terminate TLS at the proxy, redirect HTTP to HTTPS, and leave proxy/CDN caching disabled for `/admin`, `/t/*` and `/api/*`. Preserve the app’s `Cache-Control`, `Referrer-Policy` and security headers. Before enforcing CSP, check the browser console with the existing report-only policy, including Nuxt startup and Leaflet tiles. Add HSTS after verifying that HTTPS works.

Allow inbound web traffic only to the proxy; keep port 3000 private. If the proxy also runs in Docker, put both services on a dedicated private Docker network and proxy to `tannen-tracker:3000` without publishing the app’s port.

Only enable `NUXT_TRUST_PROXY_CLIENT_IP=true` if **every** upstream request comes from a proxy that overwrites `X-Tannen-Client-IP` with a verified client address. Otherwise, requests from clients sharing the same proxy connection address also share the app’s ten-attempt login limit. If using a CDN or upstream load balancer, accept forwarded addresses only from its trusted network ranges.

### Nginx example

This example assumes Nginx and Docker run on the same host and the TLS certificate already exists. Replace the hostname and certificate paths. The `map`, `limit_req_zone` and `log_format` directives belong in Nginx’s `http` context.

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

## Deploy without Docker

Use Node.js 26 and Corepack. Build on the target OS and architecture (`pnpm install --frozen-lockfile && pnpm build`), since the SQLite driver has a native binary. Set `NUXT_APP_ORIGIN` to the public HTTPS origin and `NUXT_DATABASE_PATH` to an absolute path on a persistent volume. Supply environment variables to the release process and server; `pnpm start` does not load `.env`. Apply migrations before starting each release:

```sh
pnpm db:migrate
HOST=127.0.0.1 PORT=3000 pnpm start
```

## Tracking and launch checks

The signed-in **Live-Standort einrichten** section guides the tour leader through OwnTracks setup. Other clients can send `POST` requests to `/api/tracking/location` with HTTP Basic authentication using `NUXT_TRACKING_USERNAME` and `NUXT_TRACKING_TOKEN`. Send JSON with `_type: "location"`, `lat` and `lon` in decimal degrees, `tst` in Unix seconds and optional `acc` in metres. The server keeps only the latest fix recorded during an active tour and clears it on finish or undo start. Start the walking test with a 120-second reporting interval.

Before sharing a real tour, run the [two-phone rehearsal](#two-phone-rehearsal) over the deployed HTTPS origin. Check the HTTPS redirect, Secure admin cookie and login limits from outside the host. Confirm the direct app port is unreachable and the guest API sends `no-store`. Verify that neither the proxy nor monitoring and tracing services record guest URLs, request bodies, authentication headers, cookies or GPS coordinates. Use disposable tour data for these checks.

Both themes use [OpenStreetMap standard tiles](https://operations.osmfoundation.org/policies/tiles/), with attribution and an origin-only referrer on tile requests so the guest token is never forwarded. Use a provider appropriate for the expected traffic if the deployment outgrows the public tile service.

### Two-phone rehearsal

1. On the leader’s phone, sign in, create a test tour with at least two stations, and create a guest link. If location sharing is enabled, configure OwnTracks using **Live-Standort einrichten**.
2. On the guest’s phone, open the link without signing in. Check that the planned start and map preview are correct and map tiles load.
3. Start the tour on the leader’s phone. Keep the guest page visible and check that it switches to live progress within a polling interval. Mark a station visited or skipped, then undo the change. Check that the guest sees both updates.
4. If testing location sharing, walk with the leader’s phone and confirm that a new OwnTracks report shows up on the guest map. Leave the guest page open for at least one full OwnTracks reporting interval plus one guest refresh.
5. Finish the tour and check that the guest page shows the ended state without the map or location. Revoke the link, then reload it on the guest’s phone and confirm that it no longer works.

## Backups and updates

- Treat guest URLs as credentials. Share them only with intended guests and revoke them after use. Agree how long to retain tours and backups: named stops and coordinates can identify private homes.
- Schedule SQLite online backups using `sqlite3`’s `.backup` command (with the database’s volume mounted) or SQLite’s backup API. Copying the main database file while the app is running can miss writes in the WAL. Keep backups encrypted and access-restricted. Store `.env` separately with equivalent protection; the original session secret lets a restored deployment display existing guest URLs.
- Rehearse restoring into a fresh volume using a separate test instance. Run `PRAGMA integrity_check`, then confirm admin login, existing tours and guest links work. Stop the production container before replacing its database, and retain the original volume until the restored instance is verified.
- Before updating, back up SQLite and keep the previous image. Rebuild and recreate the container with `docker compose up -d --build`, using the same `.env` and volume. Check `docker compose ps`, logs and a test tour. If a release changed the schema, use the pre-update database backup for rollback.
- Keep `NUXT_SESSION_PASSWORD` stable so saved guest URLs remain displayable. To revoke existing admin sessions, replace `NUXT_ADMIN_TOKEN` and recreate the container; guest links are unaffected.
- Review dependency and Docker base-image updates, rerun `pnpm audit --prod`, lint, type checking and the integration tests, and rebuild the image before deploying.
