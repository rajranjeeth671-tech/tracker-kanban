export function getOfferComparisons(jobs) {
  return jobs
    .filter(({ status }) => status === 'offer')
    .sort((a, b) => {
      if (a.offerDeadline && b.offerDeadline) return a.offerDeadline.localeCompare(b.offerDeadline)
      if (a.offerDeadline) return -1
      if (b.offerDeadline) return 1
      return a.company.localeCompare(b.company)
    })
}
