import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createTask, localDate, setStatus } from '../src/tasks.ts'
import { createProject, trashItem, type Workspace } from '../src/projects.ts'
import { snapshotSession } from '../src/session.ts'
import {
  createManualEntry,
  formatDuration,
  resolvePeriod,
  summarizeInsights,
  type InsightsSource,
} from '../src/insights.ts'

function makeWorkspace(): InsightsSource & Workspace {
  return {
    sessions: [],
    tasks: [],
    projects: [],
    goals: [],
    ideas: [],
    categories: [
      { id: 'study', name: 'Study', icon: 'S', color: '#bfb2ff', archived: false },
      { id: 'personal', name: 'Personal', icon: 'P', color: '#79d8c0', archived: false },
      { id: 'lab', name: 'Lab', icon: 'L', color: '#f7ba87', archived: false },
    ],
  }
}

test('manual entry without start time counts in totals, trend, distributions, and productive day, but is excluded from hourly distribution', () => {
  const db = makeWorkspace()
  const project = createProject('Thesis')
  project.categoryId = 'study'
  db.projects.push(project)

  const task = createTask('Literature review')
  task.projectId = project.id
  db.tasks.push(task)

  const now = new Date(2026, 2, 18, 10, 0, 0) // Wednesday 2026-03-18
  const manual = createManualEntry(db, {
    title: 'Offline reading',
    date: '2026-03-18',
    minutes: 45,
    taskId: task.id,
  })
  assert.equal(manual.mode, 'Manual Entry')
  assert.equal(manual.started, undefined)
  assert.equal(manual.seconds, 2700)
  assert.equal(manual.project, 'Thesis')
  assert.equal(manual.category, 'Study')
  db.sessions.push(manual)

  const timerSession = {
    id: 't1',
    title: 'Coding sprint',
    mode: 'Pomodoro' as const,
    date: '2026-03-18',
    started: new Date(2026, 2, 18, 14, 15, 0).toISOString(),
    seconds: 1800,
    category: 'Lab',
  }
  db.sessions.push(timerSession)

  const range = resolvePeriod('daily', now)
  const summary = summarizeInsights(db, range, now)

  assert.equal(summary.totalSeconds, 4500)
  assert.equal(summary.sessionCount, 2)
  assert.equal(summary.manualCount, 1)
  assert.equal(summary.timerCount, 1)
  assert.equal(summary.averageSeconds, 2250)

  assert.equal(summary.dailyTrend.length, 1)
  assert.equal(summary.dailyTrend[0].date, '2026-03-18')
  assert.equal(summary.dailyTrend[0].seconds, 4500)
  assert.equal(summary.dailyTrend[0].sessions, 2)

  assert.deepEqual(
    summary.byCategory.map((c) => [c.name, c.seconds]),
    [
      ['Study', 2700],
      ['Lab', 1800],
    ],
  )
  assert.deepEqual(
    summary.byProject.map((p) => [p.name, p.seconds]),
    [
      ['Thesis', 2700],
      ['No project', 1800],
    ],
  )

  assert.equal(summary.excludedFromHours, 1)
  assert.equal(summary.hourly[14].seconds, 1800)
  assert.equal(summary.hourly[14].sessions, 1)
  assert.equal(
    summary.hourly.reduce((sum, h) => sum + h.seconds, 0),
    1800,
  )
  assert.equal(summary.mostProductiveHour?.hour, 14)

  const wed = summary.byDayOfWeek.find((d) => d.day === 'Wed')
  assert.equal(wed?.seconds, 4500)
  assert.equal(wed?.sessions, 2)
  assert.equal(summary.mostProductiveDay?.day, 'Wed')
})

test('resolvePeriod computes inclusive daily, Mon-Sun weekly, monthly, and custom ranges with previous periods and rejects invalid inputs', () => {
  // 2026-03-18 is a Wednesday
  const wed = new Date(2026, 2, 18, 15, 30, 0)

  const daily = resolvePeriod('daily', wed)
  assert.equal(daily.start, '2026-03-18')
  assert.equal(daily.end, '2026-03-18')
  assert.equal(daily.prevStart, '2026-03-17')
  assert.equal(daily.prevEnd, '2026-03-17')
  assert.equal(daily.days, 1)

  const weekly = resolvePeriod('weekly', wed)
  assert.equal(weekly.start, '2026-03-16') // Monday
  assert.equal(weekly.end, '2026-03-22') // Sunday
  assert.equal(weekly.prevStart, '2026-03-09')
  assert.equal(weekly.prevEnd, '2026-03-15')
  assert.equal(weekly.days, 7)

  // Sunday boundary check: 2026-03-22 should stay in 2026-03-16..2026-03-22
  const sun = new Date(2026, 2, 22, 23, 0, 0)
  const weeklySun = resolvePeriod('weekly', sun)
  assert.equal(weeklySun.start, '2026-03-16')
  assert.equal(weeklySun.end, '2026-03-22')

  const monthly = resolvePeriod('monthly', wed)
  assert.equal(monthly.start, '2026-03-01')
  assert.equal(monthly.end, '2026-03-31')
  assert.equal(monthly.prevStart, '2026-02-01')
  assert.equal(monthly.prevEnd, '2026-02-28')
  assert.equal(monthly.days, 31)

  const custom = resolvePeriod('custom', wed, '2026-03-10', '2026-03-14')
  assert.equal(custom.start, '2026-03-10')
  assert.equal(custom.end, '2026-03-14')
  assert.equal(custom.prevStart, '2026-03-05')
  assert.equal(custom.prevEnd, '2026-03-09')
  assert.equal(custom.days, 5)

  assert.throws(() => resolvePeriod('custom', wed, '2026-03-15', '2026-03-10'))
  assert.throws(() => resolvePeriod('custom', wed, '2026-02-30', '2026-03-05'))
  assert.throws(() => resolvePeriod('custom', wed, '', '2026-03-05'))

  const db = makeWorkspace()
  assert.throws(() => createManualEntry(db, { title: '   ', date: '2026-03-18', minutes: 20 }))
  assert.throws(() => createManualEntry(db, { title: 'Study', date: '2026-99-99', minutes: 20 }))
  assert.throws(() => createManualEntry(db, { title: 'Study', date: '2026-03-18', minutes: 0 }))
  assert.throws(() => createManualEntry(db, { title: 'Study', date: '2026-03-18', minutes: 1441 }))
  assert.throws(() =>
    createManualEntry(db, { title: 'Study', date: '2026-03-18', minutes: Number.NaN }),
  )
})

test('period comparisons include boundary dates inclusively and handle zero previous baseline', () => {
  const db = makeWorkspace()
  const now = new Date(2026, 2, 18, 12, 0, 0)

  // Custom range 2026-03-16 .. 2026-03-18 (3 days), prev 2026-03-13 .. 2026-03-15
  db.sessions.push(
    {
      id: 'in-start',
      title: 'Start boundary',
      mode: 'Stopwatch',
      date: '2026-03-16',
      started: new Date(2026, 2, 16, 9, 0, 0).toISOString(),
      seconds: 1200,
    },
    {
      id: 'in-end',
      title: 'End boundary',
      mode: 'Manual Entry',
      date: '2026-03-18',
      seconds: 1800,
    },
    {
      id: 'prev-in',
      title: 'Prev boundary',
      mode: 'Stopwatch',
      date: '2026-03-13',
      started: new Date(2026, 2, 13, 10, 0, 0).toISOString(),
      seconds: 1500,
    },
    {
      id: 'outside',
      title: 'Too old',
      mode: 'Stopwatch',
      date: '2026-03-12',
      started: new Date(2026, 2, 12, 10, 0, 0).toISOString(),
      seconds: 9999,
    },
  )

  const range = resolvePeriod('custom', now, '2026-03-16', '2026-03-18')
  const summary = summarizeInsights(db, range, now)
  assert.equal(summary.totalSeconds, 3000)
  assert.equal(summary.comparison.prevSeconds, 1500)
  assert.equal(summary.comparison.deltaSeconds, 1500)
  assert.equal(summary.comparison.percentChange, 100)
  assert.equal(summary.comparison.prevSessions, 1)
  assert.equal(summary.comparison.deltaSessions, 1)

  // Zero previous baseline yields percentChange === null
  const dbZeroPrev = makeWorkspace()
  dbZeroPrev.sessions.push({
    id: 'only-now',
    title: 'Fresh start',
    mode: 'Manual Entry',
    date: '2026-03-18',
    seconds: 600,
  })
  const zeroSummary = summarizeInsights(dbZeroPrev, range, now)
  assert.equal(zeroSummary.comparison.prevSeconds, 0)
  assert.equal(zeroSummary.comparison.deltaSeconds, 600)
  assert.equal(zeroSummary.comparison.percentChange, null)
})

test('snapshot fidelity preserves historical project and category after task or project deletion, rename, or reassignment', () => {
  const db = makeWorkspace()
  const project = createProject('Old Project Name')
  project.categoryId = 'study'
  db.projects.push(project)

  const task = createTask('Write proposal')
  task.projectId = project.id
  db.tasks.push(task)

  const session = snapshotSession(db, 'Stopwatch', '', task.id)
  session.date = '2026-03-18'
  session.seconds = 3600
  db.sessions.push(session)

  const manual = createManualEntry(db, {
    title: 'Manual review',
    date: '2026-03-18',
    minutes: 30,
    taskId: task.id,
  })
  db.sessions.push(manual)

  // Mutate category, rename project, reassign task, then trash project + task
  db.categories[0].name = 'Renamed Category'
  project.title = 'Renamed Project'
  task.projectId = undefined
  task.categoryId = 'personal'
  trashItem(db, project)
  trashItem(db, task)

  const now = new Date(2026, 2, 18, 18, 0, 0)
  const summary = summarizeInsights(db, resolvePeriod('daily', now), now)

  assert.equal(summary.totalSeconds, 5400)
  assert.deepEqual(summary.byProject, [
    { name: 'Old Project Name', seconds: 5400, sessions: 2, percent: 100 },
  ])
  assert.deepEqual(summary.byCategory, [
    { name: 'Study', seconds: 5400, sessions: 2, percent: 100 },
  ])
})

test('reconciles completed tasks, distribution percentages, overdue tasks, and stale projects accurately', () => {
  const db = makeWorkspace()
  const now = new Date(2026, 2, 18, 12, 0, 0) // 2026-03-18

  // Completed tasks: one inside range, one outside, one deleted, one active
  const doneIn = createTask('Done in range')
  doneIn.completedAt = new Date(2026, 2, 17, 16, 0, 0).toISOString()
  doneIn.status = 'Completed'

  const doneOut = createTask('Done before range')
  doneOut.completedAt = new Date(2026, 2, 10, 16, 0, 0).toISOString()
  doneOut.status = 'Completed'

  const doneDeleted = createTask('Deleted completed')
  doneDeleted.completedAt = new Date(2026, 2, 17, 12, 0, 0).toISOString()
  doneDeleted.status = 'Completed'
  doneDeleted.deletedAt = Date.now()

  // Overdue tasks
  const overdueOldest = createTask('Oldest overdue')
  overdueOldest.due = '2026-03-10'
  overdueOldest.priority = 'High'

  const overdueRecent = createTask('Recent overdue')
  overdueRecent.due = '2026-03-17'

  const dueToday = createTask('Due today')
  dueToday.due = '2026-03-18'

  const overdueCancelled = createTask('Cancelled overdue')
  overdueCancelled.due = '2026-03-01'
  overdueCancelled.status = 'Cancelled'

  db.tasks.push(
    doneIn,
    doneOut,
    doneDeleted,
    overdueOldest,
    overdueRecent,
    dueToday,
    overdueCancelled,
  )

  // Projects:
  // 1) Never worked -> stale (daysInactive: null)
  const neverWorked = createProject('Never Worked Project')
  // 2) Worked 8 days ago via task.lastWorked -> stale (daysInactive: 8)
  const staleByTask = createProject('Stale Task Project')
  const staleTask = createTask('Old task')
  staleTask.projectId = staleByTask.id
  staleTask.lastWorked = new Date(2026, 2, 10, 9, 0, 0).toISOString()
  db.tasks.push(staleTask)
  // 3) Worked 6 days ago via session -> NOT stale
  const activeBySession = createProject('Recent Session Project')
  db.sessions.push({
    id: 'recent-p',
    title: 'Work',
    project: activeBySession.title,
    mode: 'Stopwatch',
    date: '2026-03-12',
    started: new Date(2026, 2, 12, 9, 0, 0).toISOString(),
    seconds: 600,
  })
  // 4) Completed / Cancelled / Deleted projects -> excluded from stale list
  const completedProj = createProject('Completed Project')
  completedProj.status = 'Completed'
  const cancelledProj = createProject('Cancelled Project')
  cancelledProj.status = 'Cancelled'
  const deletedProj = createProject('Deleted Project')
  deletedProj.deletedAt = Date.now()

  db.projects.push(
    neverWorked,
    staleByTask,
    activeBySession,
    completedProj,
    cancelledProj,
    deletedProj,
  )

  // Three equal sessions in range to test 100% sum distribution
  db.sessions.push(
    {
      id: 's1',
      title: 'A',
      category: 'Study',
      mode: 'Manual Entry',
      date: '2026-03-16',
      seconds: 600,
    },
    {
      id: 's2',
      title: 'B',
      category: 'Lab',
      mode: 'Manual Entry',
      date: '2026-03-17',
      seconds: 600,
    },
    {
      id: 's3',
      title: 'C',
      category: 'Personal',
      mode: 'Manual Entry',
      date: '2026-03-18',
      seconds: 600,
    },
  )

  const range = resolvePeriod('weekly', now)
  const summary = summarizeInsights(db, range, now)

  assert.equal(summary.completedTasks, 1)
  assert.equal(summary.comparison.prevCompleted, 1)
  assert.equal(summary.comparison.deltaCompleted, 0)

  const catPercentSum = summary.byCategory.reduce((s, c) => s + c.percent, 0)
  assert.equal(catPercentSum, 100)

  assert.deepEqual(
    summary.overdueTasks.map((t) => [t.title, t.daysOverdue]),
    [
      ['Oldest overdue', 8],
      ['Recent overdue', 1],
    ],
  )

  assert.deepEqual(
    summary.staleProjects.map((p) => [p.title, p.daysInactive]),
    [
      ['Never Worked Project', null],
      ['Stale Task Project', 8],
    ],
  )

  // Reconcilable session list sorted newest first
  assert.deepEqual(
    summary.sessions.map((s) => s.id),
    ['s3', 's2', 's1'],
  )
})

test('empty data state returns clean zeroes and nulls without NaN and formatDuration formats cleanly', () => {
  const db = makeWorkspace()
  const now = new Date(2026, 2, 18, 9, 0, 0)
  const summary = summarizeInsights(db, resolvePeriod('monthly', now), now)

  assert.equal(summary.totalSeconds, 0)
  assert.equal(summary.sessionCount, 0)
  assert.equal(summary.averageSeconds, 0)
  assert.equal(summary.manualCount, 0)
  assert.equal(summary.timerCount, 0)
  assert.equal(summary.completedTasks, 0)
  assert.equal(summary.comparison.prevSeconds, 0)
  assert.equal(summary.comparison.deltaSeconds, 0)
  assert.equal(summary.comparison.percentChange, null)
  assert.equal(summary.mostProductiveHour, null)
  assert.equal(summary.mostProductiveDay, null)
  assert.equal(summary.excludedFromHours, 0)
  assert.equal(summary.byCategory.length, 0)
  assert.equal(summary.byProject.length, 0)
  assert.equal(summary.dailyTrend.length, 31)
  assert.equal(summary.staleProjects.length, 0)
  assert.equal(summary.overdueTasks.length, 0)
  assert.equal(summary.sessions.length, 0)

  assert.equal(formatDuration(0), '0m')
  assert.equal(formatDuration(30), '<1m')
  assert.equal(formatDuration(2700), '45m')
  assert.equal(formatDuration(3600), '1h')
  assert.equal(formatDuration(5400), '1h 30m')
  assert.equal(localDate(now), '2026-03-18')
  void setStatus
})

test('resolvePeriod bounds custom range to 366 days, rejects pre-1970 dates, and handles leap year & Dec/Jan monthly rollovers', () => {
  const now = new Date(2026, 2, 18, 12, 0, 0)

  // 366 days (leap year 2024) is allowed
  const fullLeap = resolvePeriod('custom', now, '2024-01-01', '2024-12-31')
  assert.equal(fullLeap.days, 366)
  assert.equal(fullLeap.prevStart, '2022-12-31')
  assert.equal(fullLeap.prevEnd, '2023-12-31')

  // > 366 days is rejected
  assert.throws(() => resolvePeriod('custom', now, '2025-01-01', '2026-01-03'), /366/)

  // Pre-1970 / partial-year dates are rejected without underflow crash
  assert.throws(() => resolvePeriod('custom', now, '0001-01-01', '0001-01-10'), /1970-01-01/)
  assert.throws(() => resolvePeriod('custom', now, '1969-12-31', '1970-01-05'), /1970-01-01/)

  // Leap year Feb 29 vs non-leap year Feb 28
  const feb2024 = resolvePeriod('monthly', new Date(2024, 1, 15))
  assert.equal(feb2024.start, '2024-02-01')
  assert.equal(feb2024.end, '2024-02-29')
  assert.equal(feb2024.days, 29)

  const mar2024 = resolvePeriod('monthly', new Date(2024, 2, 15))
  assert.equal(mar2024.prevStart, '2024-02-01')
  assert.equal(mar2024.prevEnd, '2024-02-29')

  const mar2025 = resolvePeriod('monthly', new Date(2025, 2, 15))
  assert.equal(mar2025.prevStart, '2025-02-01')
  assert.equal(mar2025.prevEnd, '2025-02-28')

  // Dec/Jan year rollover
  const jan2026 = resolvePeriod('monthly', new Date(2026, 0, 10))
  assert.equal(jan2026.start, '2026-01-01')
  assert.equal(jan2026.end, '2026-01-31')
  assert.equal(jan2026.prevStart, '2025-12-01')
  assert.equal(jan2026.prevEnd, '2025-12-31')

  const dec2025 = resolvePeriod('monthly', new Date(2025, 11, 20))
  assert.equal(dec2025.start, '2025-12-01')
  assert.equal(dec2025.end, '2025-12-31')
  assert.equal(dec2025.prevStart, '2025-11-01')
  assert.equal(dec2025.prevEnd, '2025-11-30')

  // Direct summarizeInsights call with invalid/underflow prevStart or huge range never throws
  const db = makeWorkspace()
  const direct = summarizeInsights(
    db,
    { start: '2020-01-01', end: '2026-01-01', prevStart: '-00001-01-01', prevEnd: '0000-01-01' },
    now,
  )
  assert.ok(direct.dailyTrend.length <= 366)
  assert.equal(direct.comparison.prevSeconds, 0)
})

test('exact 7-day stale threshold excludes 6-day project and flags 7-day project', () => {
  const db = makeWorkspace()
  const now = new Date(2026, 2, 18, 12, 0, 0)

  const sixDays = createProject('Six Days Project')
  const t6 = createTask('Task 6')
  t6.projectId = sixDays.id
  t6.lastWorked = new Date(2026, 2, 12, 12, 0, 0).toISOString()

  const sevenDays = createProject('Seven Days Project')
  const t7 = createTask('Task 7')
  t7.projectId = sevenDays.id
  t7.lastWorked = new Date(2026, 2, 11, 12, 0, 0).toISOString()

  db.projects.push(sixDays, sevenDays)
  db.tasks.push(t6, t7)

  const summary = summarizeInsights(db, resolvePeriod('daily', now), now)
  assert.deepEqual(
    summary.staleProjects.map((p) => [p.title, p.daysInactive]),
    [['Seven Days Project', 7]],
  )
})

test('manual entry category override, negative minutes rejection, non-positive session filtering, and Unicode preservation', () => {
  const db = makeWorkspace()
  db.categories.push({
    id: 'unicode-cat',
    name: 'Kategori Khusus · 研究',
    icon: 'K',
    color: '#bfb2ff',
    archived: false,
  })
  const project = createProject('Proyek Akhir: Sistem Cerdas 🚀')
  project.categoryId = 'study'
  db.projects.push(project)

  const task = createTask('Riset Skripsi — Bab 2 (α/β)')
  task.projectId = project.id
  db.tasks.push(task)

  // Override task/project inherited category with explicit categoryId
  const entry = createManualEntry(db, {
    title: 'Riset Skripsi — Bab 2 (α/β)',
    date: '2026-03-18',
    minutes: 25,
    taskId: task.id,
    categoryId: 'unicode-cat',
  })
  assert.equal(entry.project, 'Proyek Akhir: Sistem Cerdas 🚀')
  assert.equal(entry.category, 'Kategori Khusus · 研究')
  assert.equal(entry.title, 'Riset Skripsi — Bab 2 (α/β)')

  // Reject negative minutes
  assert.throws(() => createManualEntry(db, { title: 'Invalid', date: '2026-03-18', minutes: -10 }))

  // Zero and negative seconds sessions are excluded from aggregation
  db.sessions.push(
    entry,
    {
      id: 'zero-sec',
      title: 'Zero',
      mode: 'Stopwatch',
      date: '2026-03-18',
      started: new Date(2026, 2, 18, 9, 0, 0).toISOString(),
      seconds: 0,
    },
    {
      id: 'neg-sec',
      title: 'Negative',
      mode: 'Manual Entry',
      date: '2026-03-18',
      seconds: -120,
    },
  )

  const now = new Date(2026, 2, 18, 12, 0, 0)
  const summary = summarizeInsights(db, resolvePeriod('daily', now), now)
  assert.equal(summary.sessionCount, 1)
  assert.equal(summary.totalSeconds, 1500)
  assert.equal(summary.byCategory[0].name, 'Kategori Khusus · 研究')
  assert.equal(summary.byProject[0].name, 'Proyek Akhir: Sistem Cerdas 🚀')
  assert.equal(summary.sessions[0].title, 'Riset Skripsi — Bab 2 (α/β)')
})

test('insights CSS and Svelte accessibility/forced-colors regression checks', () => {
  const css = readFileSync('src/insights.css', 'utf8')
  assert.match(
    css,
    /\.insights-danger\s*\{[^}]*border-color:\s*var\(--ink\)[^}]*background:\s*var\(--pink\)/,
  )
  const forced = css.split('@media (forced-colors: active)')[1]
  assert.ok(forced, 'forced-colors block must exist')
  assert.match(
    forced,
    /\.insights-hour-item\.peak\s+\.insights-hour-fill\s*\{[^}]*background:\s*Highlight/,
  )
  assert.match(
    forced,
    /\.insights-hour-item\.peak\s+\.insights-hour-track\s*\{[^}]*border-color:\s*Highlight/,
  )
  assert.match(forced, /\.insights-badge\s*\{[^}]*border:\s*1px solid CanvasText/)

  const svelte = readFileSync('src/Insights.svelte', 'utf8')
  assert.match(svelte, /import\s+['"]\.\/tasks\.css['"]/)
  assert.match(svelte, /onclose=\{\(\)\s*=>\s*\(pendingDelete\s*=\s*undefined\)\}/)
})
