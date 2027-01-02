import assert from 'node:assert/strict'
import test from 'node:test'
import {
  addRule,
  addSession,
  assignSubstitute,
  editSession,
  ended,
  pay,
  payable,
  RATE,
  reactivationConflict,
  setAttendance,
  type LabData,
  type Rule,
  type Session,
} from '../src/lab.ts'

function rule(group: string, weekday = 1): Rule {
  return {
    course: 'Algorithms',
    room: 'Lab 3',
    id: group,
    group,
    from: '2026-08-31',
    to: '2026-09-07',
    start: '09:00',
    end: '10:00',
    weekday,
  }
}
function lab(): LabData {
  const data: LabData = { rules: [], sessions: [] }
  assert.equal(addRule(data, rule('A')), '')
  return data
}
function extra(): Session {
  return {
    ...rule('Extra'),
    date: '2026-09-07',
    status: 'Pending',
    paid: false,
    covering: 'Sam',
  }
}
const after = new Date(2026, 8, 7, 10)

test('weekday changes never regenerate a paid original week', () => {
  const db = lab()
  const first = db.sessions[0]
  setAttendance(first, 'Present', after)
  pay([first])
  addRule(db, { ...rule('A', 2), to: '2026-09-08' })
  assert.deepEqual(
    db.sessions.map((s) => s.date),
    ['2026-08-31', '2026-09-08'],
  )
  assert.equal(db.sessions[0].paid, true)
})

test('reactivation detects newly occupied slots without changing attendance', () => {
  for (const reason of ['Absent', 'Cancelled', 'Substitute'] as const) {
    const db = lab()
    const session = db.sessions[1]
    if (reason === 'Substitute') assignSubstitute(session, 'Tina')
    else setAttendance(session, reason, after)
    assert.equal(reactivationConflict(db, session), '')
    assert.equal(addSession(db, extra()), '')
    const before = structuredClone(db)
    assert.match(reactivationConflict(db, session), /60 min/)
    assert.deepEqual(db, before)
  }
})

test('an exception retains the original slot across rule edits', () => {
  const db = lab()
  const moved = { ...db.sessions[0], date: '2026-09-01' }
  assert.equal(editSession(db, moved), '')
  addRule(db, { ...rule('A'), room: 'New lab' })
  assert.equal(db.sessions.length, 2)
  assert.equal(db.sessions[0].date, moved.date)
  assert.equal(db.sessions[1].room, 'New lab')
})

test('inclusive weekly recurrence, three classes per week, successive terms and covers', () => {
  const db = lab()
  assert.deepEqual(
    db.sessions.map((s) => s.date),
    ['2026-08-31', '2026-09-07'],
  )
  addRule(db, rule('B', 2))
  addRule(db, rule('C', 3))
  assert.throws(() => addRule(db, rule('D', 0), true))
  assert.throws(() => addRule(db, { ...rule('A', 2), id: 'A2' }, true))
  assert.equal(db.rules.length, 3)
  assert.equal(addRule(db, { ...rule('D', 2), from: '2026-09-08', to: '2026-09-09' }), '')
  assert.equal(addSession(db, { ...extra(), date: '2026-09-04' }), '')
})

test('adjacent times are valid and conflicts show actual overlap before atomic save', () => {
  const db = lab()
  assert.equal(addRule(db, { ...rule('B'), start: '10:00', end: '11:00' }), '')
  const session = { ...extra(), start: '09:40', end: '10:15' }
  const warning = addSession(db, session)
  assert.match(warning, /20 min/)
  assert.match(warning, /15 min/)
  assert.match(warning, /2026-09-07/)
  assert.equal(db.sessions.length, 4)
  assert.equal(addSession(db, session, true), '')
  assert.equal(db.sessions.length, 5)
  assert.throws(() => addSession(db, session, true))
})

test('one substitute changes neither next week nor later recurrence edits', () => {
  const db = lab()
  const [first, next] = db.sessions
  assignSubstitute(first, '  Maya ')
  assert.equal(first.coveredBy, 'Maya')
  assert.equal(next.coveredBy, undefined)
  assert.throws(() => setAttendance(first, 'Present', after))
  assert.equal(payable(first), false)
  assert.equal(ended(next, new Date(2026, 8, 7, 9, 59)), false)
  assert.throws(() => setAttendance(next, 'Present', new Date(2026, 8, 7, 9, 59)))
  assert.equal(ended(next, after), true)
  setAttendance(next, 'Present', after)
  pay([next])
  addRule(db, { ...rule('A'), to: '2026-09-14', room: 'New room' })
  assert.equal(db.sessions.length, 3)
  assert.equal(db.sessions[0].coveredBy, 'Maya')
  assert.equal(db.sessions[1].paid, true)
  assert.equal(db.sessions[1].room, 'Lab 3')
  assert.equal(db.sessions[2].room, 'New room')
})

test('cross-month cover and regular pay exactly once, partial selection preserves balance', () => {
  const db = lab()
  const cover = { ...extra(), start: '08:00', end: '09:00' }
  addSession(db, cover)
  const [first, second] = db.sessions
  setAttendance(first, 'Present', after)
  setAttendance(cover, 'Present', after)
  setAttendance(second, 'Absent', after)
  assert.equal(db.sessions.filter(payable).length * RATE, 81000)
  assert.equal(pay([first, first, second]), 40500)
  assert.equal(pay([first]), 0)
  assert.equal(db.sessions.filter((s) => payable(s) && !s.paid).length * RATE, 40500)
  assert.throws(() => setAttendance(first, 'Cancelled', after))
  assert.throws(() => assignSubstitute(first, 'Alex'))
  setAttendance(cover, 'Cancelled', after)
  assert.equal(pay([cover]), 0)
})

test('invalid dates, empty meetings and reversed times cannot be forced', () => {
  const db = lab()
  assert.throws(() => addRule(db, { ...rule('X'), from: '2026-02-30' }, true))
  assert.throws(() => addRule(db, { ...rule('X', 5), to: '2026-08-31' }, true))
  assert.throws(() => addSession(db, { ...extra(), end: '08:30' }, true))
  assert.equal(db.sessions.length, 2)
})
