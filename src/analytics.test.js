import test from 'node:test'
import assert from 'node:assert/strict'
import { getDashboardAnalytics } from './analytics.js'

test('weekly application chart covers six Monday-starting weeks and excludes wishlists', () => {
  const jobs = [
    { status: 'applied', appliedDate: '2026-10-26' },
    { status: 'follow-up', appliedDate: '2026-11-30' },
    { status: 'offer', appliedDate: '2026-12-04' },
    { status: 'rejected', appliedDate: '2026-12-05' },
    { status: 'wishlist', appliedDate: '2026-12-03' },
    { status: 'applied', appliedDate: '2026-10-25' },
  ]

  const { weeklyApplications } = getDashboardAnalytics(jobs, '2026-12-04')
  assert.equal(weeklyApplications.length, 6)
  assert.deepEqual(weeklyApplications.map(({ startDate, count }) => [startDate, count]), [
    ['2026-10-26', 1],
    ['2026-11-02', 0],
    ['2026-11-09', 0],
    ['2026-11-16', 0],
    ['2026-11-23', 0],
    ['2026-11-30', 2],
  ])
})

test('dashboard metrics calculate responses and current interview and offer stages', () => {
  const jobs = [
    { status: 'wishlist', appliedDate: '2026-12-01' },
    { status: 'applied', appliedDate: '2026-12-01' },
    { status: 'follow-up', appliedDate: '2026-12-02' },
    { status: 'interview', appliedDate: '2026-12-02' },
    { status: 'offer', appliedDate: '2026-12-03' },
    { status: 'rejected', appliedDate: '2026-12-03' },
  ]

  const { metrics } = getDashboardAnalytics(jobs, '2026-12-04')
  assert.deepEqual(metrics, {
    applications: 5,
    responseRate: 80,
    responses: 4,
    interviews: 1,
    offers: 1,
  })
})

test('dashboard analytics handles empty data and ignores invalid or future application dates', () => {
  const emptyAnalytics = getDashboardAnalytics([], '2026-12-04')
  assert.equal(emptyAnalytics.metrics.responseRate, 0)
  assert.equal(emptyAnalytics.weeklyApplications.reduce((sum, week) => sum + week.count, 0), 0)

  const jobs = [
    { status: 'applied', appliedDate: 'not-a-date' },
    { status: 'applied', appliedDate: '2026-12-05' },
  ]
  const { weeklyApplications } = getDashboardAnalytics(jobs, '2026-12-04')
  assert.equal(weeklyApplications[5].count, 0)
})
