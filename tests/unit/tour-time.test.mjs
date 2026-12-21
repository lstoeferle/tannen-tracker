import assert from 'node:assert/strict'
import { test } from 'node:test'
import { plannedStartTimestamp, tourStaleAfter } from '../../shared/utils/tour-time.ts'

test('planned starts use Berlin wall-clock time in winter and summer', () => {
  assert.equal(plannedStartTimestamp('2026-01-10', '09:05'), Date.parse('2026-01-10T08:05:00Z'))
  assert.equal(plannedStartTimestamp('2026-07-10', '09:05'), Date.parse('2026-07-10T07:05:00Z'))
})

test('planned starts reject a skipped hour and use the earlier instant in a repeated hour', () => {
  assert.equal(plannedStartTimestamp('2026-03-29', '02:30'), null)
  assert.equal(plannedStartTimestamp('2026-10-25', '02:30'), Date.parse('2026-10-25T00:30:00Z'))
  assert.equal(plannedStartTimestamp('2026-03-29', null), null)
})

test('the stale cutoff is 48 elapsed hours after the planned start or the end of the tour day', () => {
  assert.equal(tourStaleAfter('2026-03-28', '20:00'), Date.parse('2026-03-30T19:00:00Z'))
  const endOfDayCutoff = Date.parse('2026-03-30T22:59:59.999Z')
  assert.equal(tourStaleAfter('2026-03-28', null), endOfDayCutoff)
  assert.equal(tourStaleAfter('2026-03-29', '02:30'), Date.parse('2026-03-31T21:59:59.999Z'))
})
