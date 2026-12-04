export function today() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function isValidDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function addDays(dateString, amount) {
  const [year, month, day] = dateString.split('-').map(Number)
  const date = new Date(year, month - 1, day + amount)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function daysBetween(dateString, baseDate) {
  const [year, month, day] = dateString.split('-').map(Number)
  const [baseYear, baseMonth, baseDay] = baseDate.split('-').map(Number)
  return (Date.UTC(year, month - 1, day) - Date.UTC(baseYear, baseMonth - 1, baseDay)) / 86400000
}

export function getReminderState(dateString, todayDate) {
  if (!isValidDateOnly(dateString)) return null
  const difference = daysBetween(dateString, todayDate)
  if (difference < 0) return 'overdue'
  if (difference === 0) return 'today'
  if (difference <= 2) return 'upcoming'
  return null
}
