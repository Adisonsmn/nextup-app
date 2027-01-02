import test from 'node:test'
import assert from 'node:assert/strict'
import { inPeriod, selectedUnpaid } from '../src/payments.ts'

test('payment range includes both month boundaries and excludes hidden selections', () => {
  const rows = ['2026-01-30', '2026-01-31', '2026-02-01', '2026-02-02']
  assert.deepEqual(
    rows.filter((d) => inPeriod(d, '2026-01-31', '2026-02-01')),
    rows.slice(1, 3),
  )
  assert.equal(inPeriod(rows[0], '', ''), true)
  assert.equal(inPeriod(rows[0], '2026-02-01', '2026-01-01'), false)
})

test('only visible unpaid IDs can enter a payment even with stale selections', () => {
  const rows = [
    { id: 'a', paid: false },
    { id: 'b', paid: true },
    { id: 'c', paid: false },
  ]
  assert.deepEqual(selectedUnpaid(rows, ['hidden', 'b', 'a', 'a']), [rows[0]])
})
