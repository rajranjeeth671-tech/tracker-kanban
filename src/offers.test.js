import test from 'node:test'
import assert from 'node:assert/strict'
import { getOfferComparisons } from './offers.js'

test('offer comparison includes only offers and sorts response deadlines first', () => {
  const jobs = [
    { id: 'later', company: 'Bravo', status: 'offer', offerDeadline: '2027-01-20' },
    { id: 'wishlist', company: 'Wishlist Co', status: 'wishlist', offerDeadline: '2026-12-01' },
    { id: 'none', company: 'Charlie', status: 'offer', offerDeadline: '' },
    { id: 'earlier', company: 'Alpha', status: 'offer', offerDeadline: '2026-12-15' },
    { id: 'none-first', company: 'Delta', status: 'offer', offerDeadline: '' },
  ]

  assert.deepEqual(getOfferComparisons(jobs).map(({ id }) => id), ['earlier', 'later', 'none', 'none-first'])
})

test('offer comparison handles no current offers', () => {
  assert.deepEqual(getOfferComparisons([{ status: 'interview' }, { status: 'rejected' }]), [])
})
