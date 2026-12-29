import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultExpiryDate, expiryInput, isLocationStale, responseStatus } from '../../app/utils/tour-display.ts'

test('expiry input displays the last day the link is valid in Berlin', () => {
  assert.equal(expiryInput(null), '')
  // Berlin midnight is on the previous UTC date in both winter and summer.
  assert.equal(expiryInput(Date.parse('2026-01-10T23:00:00Z')), '2026-01-10')
  assert.equal(expiryInput(Date.parse('2026-07-10T22:00:00Z')), '2026-07-10')
})

test('default link expiry is seven calendar days after the tour date', () => {
  assert.equal(defaultExpiryDate('2026-03-26'), '2026-04-02')
  assert.equal(defaultExpiryDate('2026-12-28'), '2027-01-04')
  assert.equal(defaultExpiryDate('2026-02-29'), '')
})

test('a live location goes stale exactly five minutes after it was recorded', () => {
  const recordedAt = Date.parse('2026-12-01T18:00:00Z')
  const location = { latitude: 52.52, longitude: 13.405, accuracyMeters: null, recordedAt }
  const cutoff = recordedAt + 5 * 60_000
  assert.equal(isLocationStale(location, cutoff - 1), false)
  assert.equal(isLocationStale(location, cutoff), true)
  assert.equal(isLocationStale(null, cutoff), false)
  assert.equal(isLocationStale(undefined, cutoff), false)
})

test('response status distinguishes API errors from errors without a status', () => {
  assert.equal(responseStatus(Object.assign(new Error('Conflict'), { statusCode: 409 })), 409)
  assert.equal(responseStatus(new Error('Network error')), undefined)
  assert.equal(responseStatus(null), undefined)
})
