import assert from 'node:assert/strict'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { test } from 'node:test'
import { createEvent } from 'h3'
import { readSmallBody, revisionBody, stopDetails, tourBody, tourDetails } from '../../server/utils/tour-validation.ts'

const tour = { name: 'Rundgang', plannedDate: '2028-02-29' }
const stop = { label: 'Station', latitude: 52.52, longitude: 13.405 }
const bodyLimit = 64 * 1024

function requestEvent(chunks, headers = {}) {
  const request = new IncomingMessage(new Socket())
  request.headers = headers
  for (const chunk of chunks) request.push(Buffer.from(chunk))
  request.push(null)
  return createEvent(request, new ServerResponse(request))
}

test('tour details trim the name and accept optional fields as omitted or null', () => {
  assert.deepEqual(tourDetails.parse({ ...tour, name: ' Rundgang ' }), tour)
  const withOptionalFields = { ...tour, plannedTime: null, groupSize: null }
  assert.deepEqual(tourDetails.parse(withOptionalFields), withOptionalFields)
  assert.equal(tourDetails.safeParse({ ...tour, plannedTime: '23:59', groupSize: 1 }).success, true)
})

test('tour details reject invalid calendar dates, wall-clock times, and group sizes', () => {
  const invalidFields = [
    { name: ' ' },
    { plannedDate: '2026-02-29' },
    { plannedDate: '2028-2-29' },
    { plannedTime: '24:00' },
    { plannedTime: '09:60' },
    { plannedTime: '9:05' },
    { groupSize: 0 },
    { groupSize: 1.5 },
  ]
  for (const fields of invalidFields) {
    assert.equal(tourDetails.safeParse({ ...tour, ...fields }).success, false, JSON.stringify(fields))
  }
})

test('station details accept coordinate endpoints and reject values beyond them', () => {
  assert.deepEqual(stopDetails.parse({ label: ' Station ', latitude: -90, longitude: 180 }), {
    label: 'Station', latitude: -90, longitude: 180,
  })
  assert.equal(stopDetails.safeParse({ ...stop, latitude: 90, longitude: -180 }).success, true)
  for (const coordinates of [{ latitude: -90.01 }, { latitude: 90.01 }, { longitude: -180.01 }, { longitude: 180.01 }]) {
    assert.equal(stopDetails.safeParse({ ...stop, ...coordinates }).success, false, JSON.stringify(coordinates))
  }
})

test('revision starts at zero and must be a nonnegative integer', () => {
  assert.deepEqual(revisionBody.parse({ revision: 0 }), { revision: 0 })
  for (const revision of [-1, 0.5, '0', undefined]) {
    assert.equal(revisionBody.safeParse({ revision }).success, false)
  }
})

test('tour body parses split UTF-8 input and distinguishes malformed JSON from invalid data', async () => {
  const bytes = Buffer.from(JSON.stringify({ ...tour, name: ' Tännchen ' }))
  const split = bytes.indexOf(Buffer.from('ä')) + 1
  assert.deepEqual(await tourBody(requestEvent([bytes.subarray(0, split), bytes.subarray(split)]), tourDetails), {
    ...tour, name: 'Tännchen',
  })
  await assert.rejects(tourBody(requestEvent(['{']), tourDetails), {
    statusCode: 400, statusMessage: 'Invalid JSON',
  })
  await assert.rejects(tourBody(requestEvent(['{}']), tourDetails), {
    statusCode: 400, statusMessage: 'Invalid input',
  })
})

test('request body accepts exactly 64 KiB of UTF-8 and rejects further bytes without a length header', async () => {
  const body = 'ä'.repeat(bodyLimit / 2)
  assert.equal(await readSmallBody(requestEvent([body])), body)

  const oversized = requestEvent([body, '!'])
  await assert.rejects(readSmallBody(oversized), { statusCode: 413 })
  assert.equal(oversized.node.res.getHeader('Connection'), 'close')
})

test('an oversized declared length is rejected before reading the request stream', async () => {
  const event = requestEvent([], { 'content-length': String(bodyLimit + 1) })
  event.node.req.iterator = () => assert.fail('The request body must not be read')
  await assert.rejects(readSmallBody(event), { statusCode: 413 })
  assert.equal(event.node.res.getHeader('Connection'), 'close')
})
