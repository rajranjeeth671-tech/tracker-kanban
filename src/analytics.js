import { isValidDateOnly } from './reminders.js'

const WEEKS_TO_SHOW = 6
const RESPONDED_STATUSES = new Set(['follow-up', 'interview', 'offer', 'rejected'])

function toDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function getWeekBuckets(todayDate) {
  const [year, month, day] = todayDate.split('-').map(Number)
  const currentWeekStart = new Date(year, month - 1, day)
  const daysSinceMonday = (currentWeekStart.getDay() + 6) % 7
  currentWeekStart.setDate(currentWeekStart.getDate() - daysSinceMonday)

  return Array.from({ length: WEEKS_TO_SHOW }, (_, index) => {
    const start = new Date(currentWeekStart)
    start.setDate(start.getDate() - (WEEKS_TO_SHOW - index - 1) * 7)
    const end = new Date(start)
    end.setDate(end.getDate() + 6)
    return {
      startDate: toDateKey(start),
      endDate: toDateKey(end),
      label: new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(start),
      count: 0,
    }
  })
}

export function getDashboardAnalytics(jobs, todayDate) {
  const applications = jobs.filter(({ status }) => status !== 'wishlist')
  const responded = applications.filter(({ status }) => RESPONDED_STATUSES.has(status))
  const weeklyApplications = getWeekBuckets(todayDate).map((week) => ({
    ...week,
    count: applications.filter(({ appliedDate }) => isValidDateOnly(appliedDate)
      && appliedDate >= week.startDate
      && appliedDate <= week.endDate
      && appliedDate <= todayDate).length,
  }))

  return {
    weeklyApplications,
    maxWeeklyApplications: Math.max(1, ...weeklyApplications.map(({ count }) => count)),
    metrics: {
      applications: applications.length,
      responseRate: applications.length ? Math.round((responded.length / applications.length) * 100) : 0,
      responses: responded.length,
      interviews: jobs.filter(({ status }) => status === 'interview').length,
      offers: jobs.filter(({ status }) => status === 'offer').length,
    },
  }
}
