import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import Database from 'better-sqlite3'

const adminToken = 'integration-test-admin-token-only'
const trackingToken = 'integration-test-tracking-token-only'
const tracking = `Basic ${Buffer.from(`leader:${trackingToken}`).toString('base64')}`
const publicOrigin = 'https://tours.example.test'
let directory
let databasePath
let server
let origin
let cookie

function serverEnv(overrides = {}) {
  return {
    ...process.env,
    HOST: '127.0.0.1',
    NITRO_HOST: '127.0.0.1',
    NITRO_PORT: '0',
    NUXT_ADMIN_TOKEN: adminToken,
    NUXT_TRACKING_USERNAME: 'leader',
    NUXT_TRACKING_TOKEN: trackingToken,
    NUXT_SESSION_PASSWORD: 'local-integration-test-session-password',
    NUXT_DATABASE_PATH: databasePath,
    NUXT_APP_ORIGIN: publicOrigin,
    NUXT_TRUST_PROXY_CLIENT_IP: 'false',
    ...overrides,
  }
}

async function startServer(overrides) {
  server = spawn(process.execPath, ['.output/server/index.mjs'], {
    env: serverEnv(overrides),
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const child = server
  await new Promise((resolve, reject) => {
    let output = ''
    const timer = setTimeout(() => reject(new Error(`Server did not start:\n${output}`)), 10_000)
    child.once('exit', code => {
      clearTimeout(timer)
      reject(new Error(`Server exited (${code}):\n${output}`))
    })
    child.once('error', error => {
      clearTimeout(timer)
      reject(error)
    })
    child.stderr.on('data', chunk => { output += chunk })
    child.stdout.on('data', chunk => {
      output += chunk
      const url = /Listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(output)?.[1]
      if (url) {
        origin = url
        clearTimeout(timer)
        resolve()
      }
    })
  })
}

async function stopServer() {
  if (!server || server.exitCode !== null || server.signalCode !== null) return
  const exited = once(server, 'exit')
  server.kill()
  await exited
}

before(async () => {
  directory = await mkdtemp(join(tmpdir(), 'tannen-test-'))
  databasePath = join(directory, 'test.sqlite')
  execFileSync(process.execPath, ['scripts/migrate.mjs'], {
    env: { ...process.env, NUXT_DATABASE_PATH: databasePath },
  })
  await startServer()
})

after(async () => {
  await stopServer()
  if (directory) await rm(directory, { recursive: true, force: true })
})

async function request(path, { method = 'GET', body, headers, admin = false } = {}) {
  const response = await fetch(origin + path, {
    method,
    headers: {
      Origin: publicOrigin,
      ...(admin && cookie ? { Cookie: cookie } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  })
  const data = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text()
  return { status: response.status, headers: response.headers, data }
}

async function check(path, options, status = 200) {
  const result = await request(path, options)
  assert.equal(result.status, status, `${options?.method ?? 'GET'} ${path}: ${JSON.stringify(result.data).slice(0, 1000)}`)
  return result
}

async function login() {
  const response = await check('/api/auth/login', { method: 'POST', body: { token: adminToken } })
  const cookies = response.headers.getSetCookie()
  const session = cookies.find(value => !value.includes('Max-Age=0'))
  assert.match(session, /;\s*Secure/i)
  assert.match(session, /;\s*HttpOnly/i)
  assert.match(session, /;\s*SameSite=Lax/i)
  cookie = session.split(';')[0]
}

function write(path, method, body, status = 200) {
  return check(`/api/admin/tours${path}`, { method, body, admin: true }, status).then(result => result.data)
}

function action(tour, name, extra = {}, status = 200) {
  return write(`/${tour.id}/actions`, 'POST', { revision: tour.revision, action: name, ...extra }, status)
}

const plannedDate = '2099-12-24'
async function create(name) {
  return write('', 'POST', { name, plannedDate }, 201)
}

function add(tour, label, index = 0) {
  return write(`/${tour.id}/stops`, 'POST', {
    revision: tour.revision, label,
    latitude: 48.14 + index / 100, longitude: 11.57,
  }, 201)
}

function share(tour, expiryDate = '2099-12-31') {
  return write(`/${tour.id}/share-link`, 'POST', { revision: tour.revision, expiryDate })
}

async function guest(link, status = 200) {
  const result = await check(`/api${link}`, undefined, status)
  assert.match(result.headers.get('cache-control'), /no-store/)
  assert.equal(result.headers.get('referrer-policy'), 'no-referrer')
  return result.data
}

const location = (timestamp, latitude = 48.14) => ({ _type: 'location', lat: latitude, lon: 11.57, tst: timestamp, acc: 12 })
async function track(body, status = 200) {
  const response = await check('/api/tracking/location', { method: 'POST', body, headers: { Authorization: tracking } }, status)
  if (status === 200) assert.deepEqual(response.data, [])
}

function countFixes() {
  const db = new Database(databasePath, { readonly: true })
  try {
    return db.prepare('select count(*) as count from live_location').get().count
  } finally {
    db.close()
  }
}

test('credentials are scoped and writes require the app origin', async () => {
  await check('/api/auth/login', { method: 'POST', body: { token: 'wrong' } }, 401)
  await login()
  await check('/api/admin/tours', undefined, 401)
  await check('/api/admin/tours', { headers: { Authorization: tracking } }, 401)
  await check('/api/admin/tours', { headers: { Authorization: `Bearer ${adminToken}` } }, 401)
  await check('/api/admin/tracking-setup', undefined, 401)
  await check('/api/admin/tracking-setup', { headers: { Authorization: tracking } }, 401)
  const setup = await check('/api/admin/tracking-setup', { admin: true })
  assert.match(setup.headers.get('cache-control'), /no-store/)
  assert.deepEqual(setup.data, { enabled: true, username: 'leader', url: `${publicOrigin}/api/tracking/location` })
  await check('/api/admin/tours', { method: 'POST', admin: true, headers: { Origin: 'https://other.invalid' }, body: {} }, 403)
  await check('/api/tracking/location', { method: 'POST', admin: true, body: {} }, 401)
  await write('', 'POST', { name: 'Ungültiges Datum', plannedDate: '2099-02-29' }, 400)
})

test('group size is optional, editable, and visible through the guest link', async () => {
  const unset = await create('Ohne Gruppengröße')
  assert.equal(unset.groupSize, null)

  const created = await write('', 'POST', { name: 'Mit Gruppengröße', plannedDate, groupSize: 8 }, 201)
  const { tour, sharePath } = await share(created)
  const path = `/${tour.id}`
  assert.equal((await guest(sharePath)).groupSize, 8)

  for (const groupSize of [0, -1, 1.5, '8']) {
    await write(path, 'PATCH', { revision: tour.revision, groupSize }, 400)
  }
  const edited = await write(path, 'PATCH', { revision: tour.revision, groupSize: 12 })
  assert.equal((await write(path, 'GET')).groupSize, 12)
  assert.equal((await guest(sharePath)).groupSize, 12)

  const renamed = await write(path, 'PATCH', { revision: edited.revision, name: 'Neue Tour' })
  assert.equal(renamed.groupSize, 12)
  const cleared = await write(path, 'PATCH', { revision: renamed.revision, groupSize: null })
  assert.equal(cleared.groupSize, null)
  assert.equal((await guest(sharePath)).groupSize, null)
})

test('deleting a tour requires its exact name and current revision and removes its data', async () => {
  const created = await create('Tour zum Löschen')
  const withStop = await add(created, 'Station')
  const shared = await share(withStop)
  const active = await action(shared.tour, 'start')
  await track(location(Math.ceil(active.startedAt / 1000)))
  assert.equal(countFixes(), 1)

  const path = `/${active.id}`
  const confirmation = { name: active.name, revision: active.revision }
  await write(path, 'DELETE', { revision: active.revision }, 400)
  await write(path, 'DELETE', { ...confirmation, name: active.name.toLowerCase() }, 409)
  await write(path, 'DELETE', { ...confirmation, revision: shared.tour.revision }, 409)
  assert.equal((await guest(shared.sharePath)).stops.length, 1)
  await write(path, 'DELETE', confirmation, 204)
  await write(path, 'GET', undefined, 404)
  await guest(shared.sharePath, 404)
  assert.equal(countFixes(), 0)

  const db = new Database(databasePath, { readonly: true })
  try {
    assert.equal(db.prepare('select count(*) as count from stop where tourId = ?').get(active.id).count, 0)
  } finally {
    db.close()
  }
})

test('only one tour starts; active edits and revision conflicts preserve progress', async () => {
  let first = await create('Erste Tour')
  let second = await create('Zweite Tour')
  await action(first, 'start', {}, 409)
  first = await write(`/${first.id}`, 'PATCH', { revision: first.revision, plannedTime: '18:30' })
  first = await write(`/${first.id}`, 'PATCH', { revision: first.revision, name: 'Neue erste Tour' })
  assert.equal(first.plannedTime, '18:30')
  first = await add(first, 'Station A')
  const firstStop = first.stops[0]
  assert.equal(firstStop.address, undefined)
  first = await write(`/${first.id}/stops/${firstStop.id}`, 'PATCH', { revision: first.revision, label: 'Station A1' })
  assert.deepEqual(first.stops[0], { ...firstStop, label: 'Station A1' })
  first = await add(first, 'Station B', 1)
  first = await add(first, 'Station C', 2)
  second = await add(second, 'Ersatzstation')
  const starts = await Promise.all([first, second].map(tour => request(`/api/admin/tours/${tour.id}/actions`, {
    method: 'POST', admin: true, body: { revision: tour.revision, action: 'start' },
  })))
  assert.deepEqual(starts.map(result => result.status).sort(), [200, 409])
  let active = starts.find(result => result.status === 200).data
  const waiting = [first, second].find(tour => tour.id !== active.id)
  const blocked = await write(`/${waiting.id}`, 'GET')
  assert.deepEqual(blocked.otherActiveTour, { id: active.id, name: active.name })
  assert.equal(blocked.revision, waiting.revision)
  if (active.id === second.id) {
    await action(active, 'finish')
    assert.equal((await write(`/${first.id}`, 'GET')).otherActiveTour, null)
    active = await action(first, 'start')
  }
  const [a, b, c] = active.stops
  await write(`/${active.id}/stops/${a.id}`, 'PATCH', { revision: active.revision, label: 'Gesperrt' }, 409)
  active = await add(active, 'Entfernbare Station', 3)
  active = await write(`/${active.id}/stops/${active.stops.at(-1).id}`, 'DELETE', { revision: active.revision })
  await write(`/${active.id}/stop-order`, 'PUT', { revision: active.revision, stopIds: [a.id, c.id, c.id] }, 400)
  active = await write(`/${active.id}/stop-order`, 'PUT', { revision: active.revision, stopIds: [c.id, b.id] })
  assert.deepEqual(active.stops.map(stop => stop.id), [a.id, c.id, b.id])
  assert.equal(active.currentStopId, a.id)
  const stale = active
  active = await action(active, 'advance', { expectedCurrentStopId: a.id })
  await action(stale, 'advance', { expectedCurrentStopId: a.id }, 409)
  await action(active, 'skip', { expectedCurrentStopId: a.id }, 409)
  await write(`/${active.id}/stop-order`, 'PUT', { revision: active.revision, stopIds: [b.id, c.id, a.id] }, 400)
  const link = await share(active)
  active = await write(`/${active.id}/stop-order`, 'PUT', { revision: link.tour.revision, stopIds: [b.id, c.id] })
  const reordered = await guest(link.sharePath)
  assert.equal(reordered.currentStopId, b.id)
  assert.equal(reordered.nextStopId, c.id)
  assert.deepEqual(reordered.stops.map(stop => [stop.id, stop.status]), [
    [a.id, 'visited'], [b.id, 'current'], [c.id, 'pending'],
  ])
  assert.equal(active.canUndoAdvance, true)
  active = await action(active, 'undo-advance')
  assert.equal(active.currentStopId, a.id)
  assert.equal(active.nextStopId, b.id)
  active = await action(active, 'advance', { expectedCurrentStopId: a.id })
  const beforeSkip = active
  active = await action(active, 'skip', { expectedCurrentStopId: b.id })
  await action(beforeSkip, 'skip', { expectedCurrentStopId: b.id }, 409)
  active = await action(active, 'finish')
  assert.deepEqual(active.stops.map(stop => stop.status), ['visited', 'skipped', 'pending'])
  assert.equal(active.currentStopId, null)
  await write(`/${active.id}`, 'PATCH', { revision: active.revision, name: 'Gesperrt' }, 409)
  assert.equal((await write(`/${second.id}`, 'GET')).otherActiveTour, null)
})

test('undoing a tour start resets sharing while keeping its stations and guest link', async () => {
  let tour = await create('Tourstart rückgängig machen')
  tour = await add(tour, 'Erste Station')
  tour = await add(tour, 'Zweite Station', 1)
  const { tour: planned, sharePath } = await share(tour)
  const [first, second] = planned.stops
  const waiting = await add(await create('Wartende Tour'), 'Startstation')
  const expectedFirst = { expectedCurrentStopId: first.id }

  assert.equal(planned.canUndoStart, false)
  await action(planned, 'undo-start', expectedFirst, 409)
  const active = await action(planned, 'start')
  assert.equal(active.canUndoStart, true)
  assert.equal((await write(`/${waiting.id}`, 'GET')).otherActiveTour.id, active.id)
  await action(active, 'undo-start', { expectedCurrentStopId: second.id }, 409)
  await track(location(Math.ceil(active.startedAt / 1000)))
  assert.notEqual((await guest(sharePath)).location, null)

  const reset = await action(active, 'undo-start', expectedFirst)
  assert.equal(reset.status, 'planned')
  assert.equal(reset.startedAt, null)
  assert.equal(reset.canUndoStart, false)
  assert.equal(reset.currentStopId, null)
  assert.deepEqual(reset.stops, planned.stops)
  assert.equal(reset.sharePath, sharePath)
  const guestReset = await guest(sharePath)
  assert.equal(guestReset.status, 'planned')
  assert.equal(guestReset.sharing, false)
  assert.equal(guestReset.location, null)
  assert.equal(countFixes(), 0)
  assert.equal((await write(`/${waiting.id}`, 'GET')).otherActiveTour, null)

  const restarted = await action(reset, 'start')
  assert.equal(restarted.currentStopId, first.id)
  assert.equal(restarted.location, null)
  const advanced = await action(restarted, 'advance', expectedFirst)
  assert.equal(advanced.canUndoStart, false)
  await action(advanced, 'undo-start', { expectedCurrentStopId: second.id }, 409)
  const backAtFirst = await action(advanced, 'undo-advance')
  assert.equal(backAtFirst.canUndoStart, true)
  await action(backAtFirst, 'undo-start', expectedFirst)
})

test('undoing a station removal restores the original row and order', async () => {
  await login()
  let tour = await create('Station wiederherstellen')
  tour = await add(tour, 'Erste Station')
  tour = await add(tour, 'Mittlere Station', 1)
  tour = await add(tour, 'Letzte Station', 2)
  const originalStops = tour.stops
  const stopId = originalStops[1].id
  const path = `/${tour.id}/stops/${stopId}`
  const db = new Database(databasePath)
  try {
    db.prepare('UPDATE stop SET address = ? WHERE id = ?').run('Alter Eintrag', stopId)
    const removed = await write(path, 'DELETE', { revision: tour.revision })
    assert.deepEqual(removed.stops, [originalStops[0], originalStops[2]])
    assert.equal(db.prepare('SELECT id FROM stop WHERE id = ?').get(stopId), undefined)

    const restored = await write(`${path}/restore`, 'POST', { revision: removed.revision })
    assert.deepEqual(restored.stops, originalStops)
    assert.equal(db.prepare('SELECT address FROM stop WHERE id = ?').get(stopId).address, 'Alter Eintrag')
    await write(`${path}/restore`, 'POST', { revision: restored.revision }, 409)

    const removedAgain = await write(path, 'DELETE', { revision: restored.revision })
    const edited = await write(`/${tour.id}`, 'PATCH', { revision: removedAgain.revision, name: 'Neue Tourdetails' })
    await write(`${path}/restore`, 'POST', { revision: edited.revision }, 409)
  } finally {
    db.close()
  }
})

test('undo restores guest progress after visiting or skipping a station, including the final station', async () => {
  let tour = await create('Stationswechsel')
  tour = await add(tour, 'Station A')
  tour = await add(tour, 'Station B', 1)
  const [a, b] = tour.stops
  const link = await share(tour)
  tour = await action(link.tour, 'start')
  assert.equal(tour.canUndoAdvance, false)
  await action(tour, 'undo-advance', {}, 409)

  const advanced = await action(tour, 'advance', { expectedCurrentStopId: a.id })
  assert.equal(advanced.canUndoAdvance, true)
  tour = await action(advanced, 'undo-advance')
  await action(advanced, 'undo-advance', {}, 409)
  const view = await guest(link.sharePath)
  assert.equal(view.currentStopId, a.id)
  assert.equal(view.nextStopId, b.id)
  assert.deepEqual(view.stops.map(stop => stop.status), ['current', 'pending'])

  const skipped = await action(tour, 'skip', { expectedCurrentStopId: a.id })
  assert.equal(skipped.currentStopId, b.id)
  assert.equal(skipped.canUndoAdvance, true)
  tour = await action(skipped, 'undo-advance')
  assert.equal(tour.currentStopId, a.id)
  assert.deepEqual((await guest(link.sharePath)).stops.map(stop => stop.status), ['current', 'pending'])

  tour = await action(tour, 'advance', { expectedCurrentStopId: a.id })
  tour = await action(tour, 'skip', { expectedCurrentStopId: b.id })
  assert.equal(tour.currentStopId, null)
  assert.equal(tour.canUndoAdvance, true)
  tour = await action(tour, 'undo-advance')
  const afterFinalSkip = await guest(link.sharePath)
  assert.equal(afterFinalSkip.currentStopId, b.id)
  assert.deepEqual(afterFinalSkip.stops.map(stop => stop.status), ['visited', 'current'])
  await action(tour, 'finish')

  tour = await add(await create('Letzte Station'), 'Einzige Station')
  tour = await action(tour, 'start')
  const lastStopId = tour.currentStopId
  tour = await action(tour, 'advance', { expectedCurrentStopId: lastStopId })
  assert.equal(tour.currentStopId, null)
  assert.equal(tour.canUndoAdvance, true)
  tour = await action(tour, 'undo-advance')
  assert.equal(tour.currentStopId, lastStopId)
  assert.equal(tour.canUndoAdvance, false)
  await action(tour, 'finish')
})

test('guest links expire, rotate, persist across restart, and can be revoked', async () => {
  const name = 'Gastprobe "Nord" & <Süd>'
  const planned = await create(name)
  const withStop = await add(planned, 'Treffpunkt')
  await write(`/${withStop.id}/share-link`, 'POST', { revision: withStop.revision }, 400)
  await write(`/${withStop.id}/share-link`, 'POST', { revision: withStop.revision, expiryDate: '' }, 400)
  const expired = await share(withStop, '2000-01-01')
  await guest(expired.sharePath, 404)
  assert.doesNotMatch((await check(expired.sharePath)).data, /property="og:title"/)
  const valid = await share(expired.tour)
  assert.equal(valid.tour.shareExpiresAt, Date.parse('2099-12-31T23:00:00Z'))
  assert.equal(valid.tour.sharePath, valid.sharePath)
  const view = await guest(valid.sharePath)
  assert.equal(view.name, name)
  assert.equal(view.stops[0].address, undefined)
  assert.equal(view.revision, undefined)
  assert.equal(view.sharePath, undefined)
  const page = await check(valid.sharePath, { headers: { 'User-Agent': 'WhatsApp' } })
  assert.match(page.data, /<meta property="og:title" content="Gastprobe &quot;Nord&quot; &amp; &lt;Süd&gt;">/)
  assert.ok(page.data.includes(`<meta property="og:image" content="${publicOrigin}/icons/icon-512.png">`))
  assert.doesNotMatch(page.data, /Treffpunkt/)
  assert.match(page.headers.get('x-robots-tag'), /noindex/)
  assert.match(page.headers.get('cache-control'), /no-store/)
  await check('/api/admin/tours', { headers: { Authorization: `Bearer ${valid.sharePath.split('/').pop()}` } }, 401)
  await stopServer()
  await startServer()
  assert.deepEqual(await guest(valid.sharePath), view)
  const reloaded = await check(`/api/admin/tours/${valid.tour.id}`, { admin: true })
  assert.equal(reloaded.data.sharePath, valid.sharePath)
  assert.match(reloaded.headers.get('cache-control'), /no-store/)
  await check(`/api/admin/tours/${valid.tour.id}`, undefined, 401)
  const updated = await write(`/${valid.tour.id}/share-link`, 'PATCH', {
    revision: valid.tour.revision, expiryDate: '2099-03-29',
  })
  assert.equal(updated.shareExpiresAt, Date.parse('2099-03-29T22:00:00Z'))
  assert.equal(updated.sharePath, valid.sharePath)
  await guest(valid.sharePath)
  // Links issued before the seed column was added still work by digest.
  const db = new Database(databasePath)
  db.prepare('UPDATE tour SET shareTokenSeed = NULL WHERE id = ?').run(updated.id)
  db.close()
  const legacy = await check(`/api/admin/tours/${updated.id}`, { admin: true })
  assert.equal(legacy.data.sharePath, null)
  await guest(valid.sharePath)
  const rotated = await share(updated)
  assert.equal(rotated.tour.sharePath, rotated.sharePath)
  await guest(valid.sharePath, 404)
  assert.doesNotMatch((await check(valid.sharePath)).data, /property="og:title"/)
  await guest(rotated.sharePath)
  const revoked = await write(`/${rotated.tour.id}/share-link`, 'DELETE', { revision: rotated.tour.revision })
  assert.equal(revoked.sharePath, null)
  await guest(rotated.sharePath, 404)
  assert.doesNotMatch((await check(rotated.sharePath)).data, /property="og:title"/)
})

test('location tracking shares only new fixes recorded during an active tour and clears the fix on finish', async () => {
  let tour = await create('GPS-Probe')
  tour = await add(tour, 'Station')
  const link = await share(tour)
  await track()
  await track({ _type: 'transition' })
  const beforeStart = Math.floor(Date.now() / 1000) - 1
  await track(location(beforeStart))
  assert.equal(countFixes(), 0)
  assert.equal((await guest(link.sharePath)).sharing, false)
  tour = await action(link.tour, 'start')
  assert.equal((await guest(link.sharePath)).sharing, true)
  const timestamp = Math.ceil(tour.startedAt / 1000)
  await track(location(timestamp + 60), 400)
  await track(location(timestamp, 95), 400)
  await track(location(beforeStart))
  assert.equal((await guest(link.sharePath)).location, null)
  await track(location(timestamp))
  await track(location(timestamp, 49))
  await track(location(timestamp - 1, 50))
  assert.equal((await guest(link.sharePath)).location.latitude, 48.14)
  assert.equal(countFixes(), 1)
  await track(location(timestamp + 1, 49))
  assert.equal((await guest(link.sharePath)).location.latitude, 49)
  tour = await action(tour, 'advance', { expectedCurrentStopId: tour.currentStopId })
  assert.equal(tour.currentStopId, null)
  assert.equal((await guest(link.sharePath)).location.latitude, 49)
  tour = await add(tour, 'Nachtrag', 1)
  assert.equal(tour.currentStopId, tour.stops[1].id)
  const finished = await action(tour, 'finish')
  assert.equal(countFixes(), 0)
  await track(location(timestamp + 2))
  assert.equal(countFixes(), 0)
  const result = await guest(link.sharePath)
  assert.deepEqual(result, { name: tour.name, groupSize: null, status: 'finished' })
  assert.equal(finished.stops.length, 2)
})

test('overdue guest links do not return stations or fresh location, even while the tour is active', async () => {
  let tour = await write('', 'POST', { name: 'Überfällig', plannedDate: '2000-12-24', groupSize: 5 }, 201)
  tour = await add(tour, 'Privat')
  const link = await share(tour)
  const ended = { name: tour.name, groupSize: 5, status: 'finished' }
  assert.deepEqual(await guest(link.sharePath), ended)

  tour = await action(link.tour, 'start')
  await track(location(Math.ceil(tour.startedAt / 1000)))
  assert.equal(countFixes(), 1)
  assert.deepEqual(await guest(link.sharePath), ended)
  const admin = await write(`/${tour.id}`, 'GET')
  assert.equal(admin.stops.length, 1)
  assert.equal(admin.location.latitude, 48.14)
  tour = await action(admin, 'advance', { expectedCurrentStopId: admin.currentStopId })
  await action(tour, 'finish')
})

test('landing, admin, and guest pages opt into edge-to-edge layout in their initial HTML', async () => {
  for (const path of ['/', '/admin', '/admin/tours/1', '/t/invalid']) {
    const { data } = await check(path)
    assert.match(data, /<meta name="viewport" content="[^"]*viewport-fit=cover[^"]*">/)
    assert.equal(data.match(/<meta name="viewport"/g)?.length, 1)
  }
})

test('API bounds JSON request bodies and sends browser security headers', async () => {
  const health = await check('/api/health')
  assert.deepEqual(health.data, { ok: true })
  const home = await check('/')
  assert.equal(home.headers.get('x-frame-options'), 'DENY')
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff')
  assert.match(home.headers.get('content-security-policy-report-only'), /frame-ancestors 'none'/)
  await track({ padding: 'x'.repeat(64 * 1024) }, 413)

  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(48 * 1024).fill(32))
      controller.enqueue(new Uint8Array(32 * 1024).fill(32))
      controller.close()
    },
  })
  const response = await fetch(`${origin}/api/tracking/location`, {
    method: 'POST',
    headers: { Authorization: tracking },
    body: stream,
    duplex: 'half',
    signal: AbortSignal.timeout(5000),
  })
  assert.equal(response.status, 413)
  await response.text()
})

test('production rejects insecure configuration and admin-token rotation revokes existing sessions', async () => {
  assert.throws(() => execFileSync(process.execPath, ['.output/server/index.mjs'], {
    env: serverEnv({ NUXT_APP_ORIGIN: 'http://tours.example.test' }),
    timeout: 5000,
    stdio: 'pipe',
  }), error => error.status === 1 && /exact public HTTPS origin/.test(error.stderr.toString()))

  await login()
  const tour = await create('Sessionrotation')
  const link = await share(tour)
  await stopServer()
  const newToken = 'rotated-integration-test-admin-token'
  await startServer({ NUXT_ADMIN_TOKEN: newToken })
  const session = await check('/api/_auth/session', { admin: true })
  assert.equal(session.data.user, undefined)
  await check('/api/admin/tours', { admin: true }, 401)
  assert.equal((await guest(link.sharePath)).name, tour.name)
  await check('/api/auth/login', { method: 'POST', body: { token: newToken } })
})

test('login limits use the proxy address only when explicitly trusted', async () => {
  const attempt = (ip, status) => check('/api/auth/login', {
    method: 'POST',
    body: { token: 'wrong-password' },
    headers: { 'X-Tannen-Client-IP': ip },
  }, status)

  for (let i = 1; i <= 10; i++) await attempt(`192.0.2.${i}`, 401)
  const limited = await attempt('192.0.2.11', 429)
  assert.ok(Number(limited.headers.get('retry-after')) > 0)

  await stopServer()
  await startServer({ NUXT_TRUST_PROXY_CLIENT_IP: 'true' })
  for (let i = 1; i <= 10; i++) await attempt('192.0.2.1', 401)
  await attempt('192.0.2.1', 429)
  await attempt('192.0.2.2', 401)
})
