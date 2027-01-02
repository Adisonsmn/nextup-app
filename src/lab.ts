import { localDate } from './tasks.ts'

export const RATE = 40500

interface Meeting {
  id: string
  course: string
  group: string
  room: string
  start: string
  end: string
}

export interface Rule extends Meeting {
  from: string
  to: string
  weekday: number
}

export interface Session extends Meeting {
  date: string
  ruleId?: string
  originalDate?: string
  covering?: string
  coveredBy?: string
  status: 'Pending' | 'Present' | 'Absent' | 'Cancelled'
  paid: boolean
}

export interface LabData {
  rules: Rule[]
  sessions: Session[]
}

// Calendar arithmetic uses day numbers, never elapsed local hours across DST.
const DAY = 86400000
function day(date: string) {
  const stamp = Date.parse(date + 'T00:00:00Z')
  if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== date)
    throw Error('Enter a valid date.')
  return stamp / DAY
}

function minutes(time: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw Error('Enter a valid time.')
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
}

function validate(item: Meeting) {
  if (![item.id, item.course, item.room, item.group].every((field) => field.trim()))
    throw Error('Enter the course, class and lab.')
  if (minutes(item.start) >= minutes(item.end)) throw Error('End time must be after start time.')
}

function* meetings(rule: Rule) {
  const from = day(rule.from)
  const to = day(rule.to)
  if (to < from) throw Error('End date cannot precede start date.')
  if (!Number.isInteger(rule.weekday) || rule.weekday < 0 || rule.weekday > 6)
    throw Error('Choose a weekday.')
  const first = from + ((rule.weekday - new Date(from * DAY).getUTCDay() + 7) % 7)
  if (first > to) throw Error('This range contains no meetings on the selected weekday.')
  for (let d = first; d <= to; d += 7) yield d
}

function weekStart(d: number) {
  return d - ((new Date(d * DAY).getUTCDay() + 6) % 7)
}

function validateQuota(data: LabData, rule: Rule) {
  const weeks = new Map<number, Set<string>>()
  for (const r of [...data.rules.filter((other) => other.id !== rule.id), rule]) {
    const key = JSON.stringify([r.course.trim().toLowerCase(), r.group.trim().toLowerCase()])
    for (const d of meetings(r)) {
      const monday = weekStart(d)
      const classes = weeks.get(monday) ?? new Set<string>()
      if (classes.has(key)) throw Error('This class already has a regular meeting that week.')
      if (classes.size >= 3) throw Error('Only three regular classes are allowed per week.')
      classes.add(key)
      weeks.set(monday, classes)
    }
  }
}

function scheduled(s: Session) {
  return !s.coveredBy && s.status !== 'Cancelled' && s.status !== 'Absent'
}

function conflicts(existing: Session[], proposed: Session[]) {
  const byDate = new Map<string, Session[]>()
  for (const s of existing.filter(scheduled)) {
    const list = byDate.get(s.date) ?? []
    list.push(s)
    byDate.set(s.date, list)
  }
  const warnings: string[] = []
  for (const s of proposed) {
    for (const other of byDate.get(s.date) ?? []) {
      const overlap =
        Math.min(minutes(s.end), minutes(other.end)) -
        Math.max(minutes(s.start), minutes(other.start))
      if (overlap > 0)
        warnings.push(
          `${s.date} · ${other.course} ${other.group} (${other.start}–${other.end}) · ${overlap} min overlap`,
        )
    }
  }
  return warnings.join('\n')
}

export function reactivationConflict(data: LabData, session: Session) {
  return conflicts(
    data.sessions.filter((s) => s.id !== session.id),
    [session],
  )
}

export function addRule(data: LabData, rule: Rule, force = false) {
  validate(rule)
  validateQuota(data, rule)
  const retained: Session[] = []
  const exceptions = new Set<number>()
  const pending = new Map<string, string>()
  for (const s of data.sessions) {
    if (s.ruleId === rule.id) {
      if (s.status === 'Pending' && !s.originalDate && !s.coveredBy && !s.paid) {
        pending.set(s.date, s.id)
        continue
      }
      exceptions.add(weekStart(day(s.originalDate ?? s.date)))
    }
    retained.push(s)
  }
  const { course, room, group, start, end } = rule
  const generated: Session[] = []
  for (const d of meetings(rule)) {
    const date = new Date(d * DAY).toISOString().slice(0, 10)
    if (exceptions.has(weekStart(d))) continue
    generated.push({
      id: pending.get(date) ?? crypto.randomUUID(),
      ruleId: rule.id,
      course,
      room,
      group,
      start,
      end,
      date,
      status: 'Pending',
      paid: false,
    })
  }
  if (!force) {
    const warning = conflicts(retained, generated)
    if (warning) return warning
  }
  const index = data.rules.findIndex((r) => r.id === rule.id)
  if (index < 0) data.rules.push(rule)
  else data.rules[index] = rule
  data.sessions = [...retained, ...generated]
  return ''
}

function validatePending(session: Session) {
  validate(session)
  day(session.date)
  if (session.paid || session.status !== 'Pending' || session.coveredBy)
    throw Error('Only pending, unassigned sessions can be scheduled.')
}

export function addSession(data: LabData, session: Session, force = false) {
  validatePending(session)
  if (session.ruleId || data.sessions.some((s) => s.id === session.id))
    throw Error('This session already exists or belongs to a regular schedule.')
  if (!session.covering?.trim()) throw Error('Enter the name of the assistant you are covering.')
  const warning = force ? '' : conflicts(data.sessions, [session])
  if (!warning) data.sessions.push(session)
  return warning
}

export function editSession(data: LabData, session: Session, force = false) {
  validatePending(session)
  const old = data.sessions.find((s) => s.id === session.id)
  if (!old || old.ruleId !== session.ruleId) throw Error('Session not found.')
  validatePending(old)
  if (!old.ruleId && !session.covering?.trim()) throw Error('Enter the original assistant’s name.')
  const warning = force
    ? ''
    : conflicts(
        data.sessions.filter((s) => s.id !== old.id),
        [session],
      )
  if (!warning) Object.assign(old, session, { originalDate: old.originalDate ?? old.date })
  return warning
}

export function ended(session: Session, now: Date) {
  const today = localDate(now)
  return (
    session.date < today ||
    (session.date === today && minutes(session.end) <= now.getHours() * 60 + now.getMinutes())
  )
}

export function setAttendance(session: Session, status: Session['status'], now: Date) {
  if (session.status === status) return
  if (session.paid) throw Error('Paid sessions cannot be changed.')
  if (status === 'Present' || status === 'Absent') {
    if (!ended(session, now)) throw Error('Wait until the session ends to confirm attendance.')
    if (session.coveredBy) throw Error('Another assistant is teaching this session.')
  }
  session.status = status
}

export function assignSubstitute(session: Session, name: string) {
  if (session.paid || session.covering || session.status !== 'Pending')
    throw Error('Choose a pending regular session.')
  session.coveredBy = name.trim() || undefined
}

export function payable(session: Session) {
  return session.status === 'Present' && !session.coveredBy
}

export function pay(sessions: Session[]) {
  let total = 0
  for (const session of sessions) {
    if (!payable(session) || session.paid) continue
    session.paid = true
    total += RATE
  }
  return total
}
