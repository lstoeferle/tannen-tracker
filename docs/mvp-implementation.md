# Tannen-Tracker MVP implementation plan

Build a mobile-first, German-language Nuxt app for planning and following a Christbaumloben tour. The leader uses `/admin` to plan and run the tour. Guests open `/t/<share-token>` in their browser to see the ordered stations, the group’s last reported location, and the current station. Guests need neither an account nor an app installation.

The MVP supports multiple planned or finished tours, one active tour, and one location feed per deployment. The planned start is a date with an optional time; the leader starts the tour manually. There are no per-stop schedules, dwell times, ETAs, or GPS-based arrival detection.

## 1. Bootstrap the app and validate the tour leader’s phone

- Scaffold Nuxt 4 with TypeScript, Nuxt UI, Nitro, and a Drizzle-managed SQLite database. Use the Nuxt Node server deployment target, a single app instance, and a persistent volume for SQLite. Commit migrations and apply them before starting each release. Keep private credentials in server runtime configuration.
- Load Leaflet on the client and pick an OpenStreetMap-based tile provider with suitable usage terms. Show attribution on both maps. Keep the ordered stop list usable if the map or tiles fail to load.
- Deploy a minimal authenticated tracking endpoint to staging over HTTPS. Configure the leader’s device to send location reports to `/api/tracking/location` with Basic auth, and grant background location permission if required. Show the latest test fix and its age in the staging admin view.
- Walk with the screen locked, switch apps, and briefly lose connectivity. Record the device model, OS, reporting settings, observed update gaps, and whether queued messages arrive on reconnect. Use the result to confirm that pocket tracking is usable and to tune the guest freshness threshold. If it’s unreliable, the stop-by-stop view remains usable and should show the GPS feed as stale or unavailable.

The leader’s tracking device provides background GPS. Add home-screen installation with `@vite-pwa/nuxt` after the core flow works. Cache only static app assets; keep guest pages, APIs, and authenticated content out of the service worker cache.

## 2. Define persistence and access

| Record | Fields and rules |
| --- | --- |
| `Tour` | `id`, `name`, `plannedDate` (`YYYY-MM-DD`), optional `plannedTime` (`HH:mm`), `status` (`planned`, `active`, `finished`), `revision`, `startedAt`, `finishedAt`, `shareTokenDigest`, `shareExpiresAt`. Display dates and optional times in `Europe/Berlin`; store operational timestamps in UTC. A partial unique index on active tours enforces at most one. |
| `Stop` | `id`, `tourId`, `label`, `latitude`, `longitude`, `position`, `status` (`pending`, `current`, `visited`, `skipped`). Enforce unique positions per tour and at most one `current` stop per tour. The legacy `address` column is retained for existing data. |
| `LiveLocation` | `tourId` as primary key, `latitude`, `longitude`, optional `accuracyMeters`, `recordedAt`. Upsert a single latest fix; do not retain a location history. |

Use three separate credentials:

- **Admin:** Enter `NUXT_ADMIN_TOKEN` on `/admin`. `nuxt-auth-utils` exchanges it for an expiring secure, HTTP-only, SameSite session cookie using `NUXT_SESSION_PASSWORD`. Rate-limit login attempts, enforce session checks on admin handlers, and require same-origin requests for cookie-authenticated writes. Logout clears the cookie; rotating the admin token invalidates all existing admin sessions. Keep the admin token out of URLs and browser storage.
- **Tracking:** Verify HTTP Basic credentials on the tracking endpoint with a dedicated username and `NUXT_TRACKING_TOKEN`. The credential has no access to admin routes or guest data.
- **Guest:** Derive each token from a fresh random seed and a server secret, and store the seed and token digest. Authenticated admins can view and copy the URL after reloading. Existing links remain valid after migration or a session-password change, but must be replaced to display them again if the server can no longer reconstruct them. Revocation or rotation invalidates the old URL immediately. The admin must submit a validity date, which is inclusive in `Europe/Berlin`. For a new link the form suggests the seventh day after the planned date. Invalid, revoked, and expired links return the same `404`.

Serve guest and admin data with `Cache-Control: no-store`; mark guest pages `noindex` and set `Referrer-Policy: no-referrer` so outbound requests don’t carry the link. Redact guest tokens from application and proxy logs. The link can be forwarded, so ask the leader to share it only with intended guests and use stop labels rather than household names where appropriate. Return stop labels and coordinates to guests only while the tour is planned or active and within the guest cutoff.

## 3. Build the planner and tour controls

### Planner

- `/admin` lists saved tours and offers **Tour anlegen**. `/admin/tours/<id>` shows the tour details, ordered stops, map, guest-link controls, and run controls.
- Add a stop by placing a pin on the map or entering coordinates, then entering a label. Reorder with the drag handles or arrow keys; order changes save automatically and roll back on failure.
- While active, allow additions and edits or removals of pending stops. Reorder the current and pending stops together; the first of those stops becomes current, and visited and skipped stops stay in place. If a stop is added after the list is exhausted, make the first new pending stop current. Finished tours are read-only apart from guest-link management.

### Progress rules

| Admin action | Preconditions and effect |
| --- | --- |
| **Tour starten** | A planned tour has at least one stop and no other tour is active. Mark it `active`, record `startedAt`, and select the first stop as `current`. Live sharing begins with the first fix recorded since the tour started. |
| **Nächste Station** | Mark the current stop `visited` and make the earliest pending stop current. |
| **Stationswechsel rückgängig machen** | While the tour is active, restore the last visited or skipped stop as current, and return the current stop (if any) to `pending`. |
| **Überspringen** | Mark the current stop `skipped` and make the earliest pending stop current. |
| **Tour beenden** | Confirm if stops remain. Mark the tour `finished`, record `finishedAt`, and delete the fix in the same transaction. If a current stop remains, return it to `pending` so stopping early doesn’t count it as visited. |

After the last stop, leave the tour active until the leader finishes it. Show **Keine weiteren Stationen** and disable advance and skip while there is no current stop. Derive the guest’s next stop from the first pending stop in route order; visited and skipped stops never appear as next.

For organizer writes, send the last-read tour `revision` and change it in the same SQLite transaction as the update. Advance and skip also name the expected current stop. A duplicate tap or stale tab gets `409`; reload the saved state without automatically repeating the action. GPS fixes don’t change the revision.

### API contract

| Method and path | Purpose |
| --- | --- |
| `POST /api/auth/login`, `POST /api/auth/logout` | Exchange the admin token for a session, or clear the session. |
| `GET /api/admin/tours`, `POST /api/admin/tours` | List or create tours. |
| `GET /api/admin/tours/:id`, `PATCH /api/admin/tours/:id` | Read or edit one tour’s details. |
| `POST /api/admin/tours/:id/stops`, `PATCH` or `DELETE /api/admin/tours/:id/stops/:stopId` | Add, edit, or remove a stop. |
| `PUT /api/admin/tours/:id/stop-order` | Save the ordered stop IDs. During an active tour, include all pending stops and optionally the current stop. When the current stop is included, the first submitted stop becomes current. |
| `POST /api/admin/tours/:id/actions` | Start, advance, undo advance, skip, or finish. |
| `POST`, `PATCH`, or `DELETE /api/admin/tours/:id/share-link` | Issue or rotate the link, change its expiry, or revoke it. `POST` and `PATCH` require `expiryDate`. |
| `GET /api/t/:shareToken` | Read the guest snapshot. For a finished or overdue tour the API returns only ended status, name and optional group size. |
| `POST /api/tracking/location` | Receive JSON location reports over HTTP; Basic auth only. |

Validate bodies on the server, including calendar dates, coordinate ranges, and stop ownership. Return `400` for invalid input, `401` for missing or invalid credentials, `404` for missing resources, `409` for stale revisions or invalid state transitions, and `413` for bodies over 64 KiB. After mutations, return the updated state needed by the editor.

## 4. Connect location tracking and the guest map

### Location ingestion

1. Authenticate the request. Read a JSON location report with `_type: "location"`, `lat` and `lon` (decimal degrees), `tst` (Unix seconds), and optional `acc` (meters). Validate coordinate ranges, timestamp, and accuracy if present. Reject fixes dated more than 30 seconds in the future.
2. In a transaction, find the active tour. Ignore fixes when there is no active tour, fixes recorded before the tour started, and fixes at or before the timestamp already stored. Store only the fields needed for display. This prevents a reconnect from republishing an earlier tour’s position or replacing a newer fix.
3. Return `200` with `[]` for accepted fixes, intentionally ignored fixes, and authenticated non-location or empty messages. Return `401` for invalid credentials and `400` for malformed location messages. Avoid logging request bodies or coordinates.

### Guest view

| State | What guests see |
| --- | --- |
| Planned | Full-page teaser with the tour name, planned date and optional time, and **Die Tour hat noch nicht begonnen**. Show a countdown when a valid future start time is set. Guests can preview the map with **Karte anzeigen**. The map opens automatically on the next successful poll after the organizer starts the tour. |
| Active, waiting for first fix | **Warte auf Standort**, plus the current and next stops and tour progress. |
| Active, fix available | A live marker with **Vor … aktualisiert** based on the fix timestamp. After five minutes, show **Standort nicht aktuell** and visually distinguish the last known position. Tune the threshold after the phone test. |
| Ended | Full-page screen with the tour name and **Die Tour ist beendet.**, without the map. Shown when marked finished or more than 48 hours after the planned start (counting from the end of the planned day in `Europe/Berlin` when there is no valid start time). The time cutoff only affects the guest view. |
| Invalid link | **Dieser Tour-Link ist nicht verfügbar**, without exposing tour details. |

Fetch the snapshot on open and every 10 seconds while the page is visible; refresh immediately on return to the tab and avoid overlapping requests. Continue polling planned and ended tours so start, finish, and link revocation are reflected without a reload. On a network error in the map view, keep the stop list, show a connection warning, and hide the location marker until a request succeeds. On `404`, remove all previously loaded tour data and stop polling. Keep the route list readable independently of the map and avoid recentering the map on every poll.

## 5. Verify, deploy, and rehearse

- **Automated checks:** Use a temporary SQLite database to cover an empty tour, two simultaneous start requests, duplicate advance/skip actions, active reordering, and finishing early. Verify that guest and tracking credentials cannot perform admin actions, and that expired, rotated, and revoked guest links no longer resolve. Exercise the tracking endpoint with valid fixes, out-of-order fixes, fixes outside an active tour, and queued fixes recorded before the tour started. Check that finishing deletes the stored fix.
- **Deployment checks:** Apply migrations to a fresh volume, configure secrets and HTTPS, then restart the app. Confirm that tours, stop order, progress, and active guest links survive the restart. Confirm proxy logs and service-worker caches don’t retain guest URLs or tour data.
- **Walkthrough on two phones:** Plan three stops and open the guest link before starting. Start the tour and walk with the leader’s phone locked. Confirm that the marker appears as soon as the first fix arrives and the guest view refreshes. Reorder upcoming stops, mark one visited, skip another, and check that each saved change appears on the guest phone within the next successful poll.
- **Failure rehearsal:** Interrupt connectivity on the tracking device until the fix becomes stale, then reconnect. Confirm that delayed fixes don’t overwrite a newer point. Finish the tour and verify that the ended screen replaces the map, even if the device keeps reporting. Rotate the guest link and check that an already-open guest view clears on its next successful poll.
