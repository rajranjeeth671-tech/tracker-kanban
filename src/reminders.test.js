import test from 'node:test'
import assert from 'node:assert/strict'
import { addDays, daysBetween, getReminderState, isValidDateOnly } from './reminders.js'

test('reminder states use calendar-day boundaries', () => {
  const currentDate = '2026-12-04'
  assert.equal(getReminderState('2026-12-03', currentDate), 'overdue')
  assert.equal(getReminderState(currentDate, currentDate), 'today')
  assert.equal(getReminderState('2026-12-05', currentDate), 'upcoming')
  assert.equal(getReminderState('2026-12-06', currentDate), 'upcoming')
  assert.equal(getReminderState('2026-12-07', currentDate), null)
})

test('date-only validation rejects invalid dates and accepts leap days', () => {
  assert.equal(isValidDateOnly('2024-02-29'), true)
  assert.equal(isValidDateOnly('2026-02-29'), false)
  assert.equal(isValidDateOnly('2026-13-01'), false)
  assert.equal(isValidDateOnly('not-a-date'), false)
  assert.equal(getReminderState('2026-02-30', '2026-02-28'), null)
})

test('date arithmetic crosses month and year boundaries', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addDays('2024-02-28', 1), '2024-02-29')
  assert.equal(daysBetween('2027-01-01', '2026-12-31'), 1)
})
