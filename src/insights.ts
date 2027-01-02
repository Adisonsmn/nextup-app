import { localDate, effectiveCategory, type Category, type Level, type Task } from './tasks.ts'
import type { Project } from './projects.ts'
import type { FocusSession } from './session.ts'

export type PeriodPreset = 'daily' | 'weekly' | 'monthly' | 'custom'

export interface PeriodRange {
  preset: PeriodPreset
  start: string
  end: string
  prevStart: string
  prevEnd: string
  days: number
}

export interface ManualEntryInput {
  title: string
  date: string
  minutes: number
  taskId?: string
  categoryId?: string
}

export interface InsightsSource {
  sessions: FocusSession[]
  tasks: Task[]
  projects: Project[]
  categories: Category[]
}

export interface DistributionItem {
  name: string
  seconds: number
  sessions: number
  percent: number
}

export interface DailyTrendPoint {
  date: string
  label: string
  seconds: number
  sessions: number
  completedTasks: number
}

export interface HourlyBucket {
  hour: number
  label: string
  seconds: number
  sessions: number
}

export interface DayOfWeekBucket {
  day: string
  seconds: number
  sessions: number
}

export interface StaleProject {
  id: string
  title: string
  lastActive?: string
  daysInactive: number | null
}

export interface OverdueTask {
  id: string
  title: string
  due: string
  daysOverdue: number
  priority: Level
}

export interface PeriodComparison {
  prevSeconds: number
  deltaSeconds: number
  percentChange: number | null
  prevCompleted: number
  deltaCompleted: number
  prevSessions: number
  deltaSessions: number
}

export interface InsightsSummary {
  totalSeconds: number
  sessionCount: number
  averageSeconds: number
  manualCount: number
  timerCount: number
  completedTasks: number
  comparison: PeriodComparison
  dailyTrend: DailyTrendPoint[]
  byCategory: DistributionItem[]
  byProject: DistributionItem[]
  hourly: HourlyBucket[]
  excludedFromHours: number
  mostProductiveHour: HourlyBucket | null
  byDayOfWeek: DayOfWeekBucket[]
  mostProductiveDay: DayOfWeekBucket | null
  staleProjects: StaleProject[]
  overdueTasks: OverdueTask[]
  sessions: FocusSession[]
}

const DAY = 86400000
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

export function isValidDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const stamp = Date.parse(date + 'T00:00:00Z')
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === date
}

function parseDay(date: string, message = 'Enter a valid date.'): number {
  if (!isValidDate(date)) throw new Error(message)
  return Date.parse(date + 'T00:00:00Z') / DAY
}

function formatDay(dayNum: number): string {
  return new Date(dayNum * DAY).toISOString().slice(0, 10)
}

function shortDayLabel(dayNum: number): string {
  return new Date(dayNum * DAY).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

export function resolvePeriod(
  preset: PeriodPreset,
  now = new Date(),
  customStart?: string,
  customEnd?: string,
): PeriodRange {
  const today = localDate(now)
  const todayDay = parseDay(today)

  if (preset === 'daily') {
    const prev = formatDay(todayDay - 1)
    return { preset, start: today, end: today, prevStart: prev, prevEnd: prev, days: 1 }
  }

  if (preset === 'weekly') {
    const weekday = (new Date(todayDay * DAY).getUTCDay() + 6) % 7 // Mon=0..Sun=6
    const startDay = todayDay - weekday
    const endDay = startDay + 6
    return {
      preset,
      start: formatDay(startDay),
      end: formatDay(endDay),
      prevStart: formatDay(startDay - 7),
      prevEnd: formatDay(startDay - 1),
      days: 7,
    }
  }

  if (preset === 'monthly') {
    const year = now.getFullYear()
    const month = now.getMonth()
    const start = localDate(new Date(year, month, 1))
    const end = localDate(new Date(year, month + 1, 0))
    const prevStart = localDate(new Date(year, month - 1, 1))
    const prevEnd = localDate(new Date(year, month, 0))
    return {
      preset,
      start,
      end,
      prevStart,
      prevEnd,
      days: parseDay(end) - parseDay(start) + 1,
    }
  }

  if (!customStart || !customEnd) {
    throw new Error('Enter valid start and end dates.')
  }
  const startDay = parseDay(customStart, 'Enter valid start and end dates.')
  const endDay = parseDay(customEnd, 'Enter valid start and end dates.')
  if (customStart < '1970-01-01' || customEnd > '9999-12-31') {
    throw new Error('Choose dates between 1970-01-01 and 9999-12-31.')
  }
  if (endDay < startDay) {
    throw new Error('End date cannot precede start date.')
  }
  const days = endDay - startDay + 1
  if (days > 366) {
    throw new Error('Custom range cannot exceed 366 days.')
  }
  return {
    preset,
    start: customStart,
    end: customEnd,
    prevStart: formatDay(startDay - days),
    prevEnd: formatDay(startDay - 1),
    days,
  }
}

export function createManualEntry(
  db: Pick<InsightsSource, 'tasks' | 'projects' | 'categories'>,
  input: ManualEntryInput,
): FocusSession {
  const title = input.title.trim()
  if (!title) throw new Error('Enter an activity title.')
  parseDay(input.date)
  if (typeof input.minutes !== 'number' || !Number.isFinite(input.minutes)) {
    throw new Error('Duration must be between 1 and 1440 minutes.')
  }
  if (input.minutes <= 0 || input.minutes > 1440) {
    throw new Error('Duration must be between 1 and 1440 minutes.')
  }
  const seconds = Math.round(input.minutes * 60)
  if (seconds <= 0) {
    throw new Error('Duration must be greater than zero.')
  }

  const task = input.taskId
    ? db.tasks.find((t) => t.id === input.taskId && t.deletedAt === undefined)
    : undefined
  const project = task?.projectId
    ? db.projects.find((p) => p.id === task.projectId && p.deletedAt === undefined)
    : undefined
  const resolvedCategoryId =
    input.categoryId || (task ? effectiveCategory(task, db.projects) : undefined)
  const category = resolvedCategoryId
    ? db.categories.find((c) => c.id === resolvedCategoryId)
    : undefined

  return {
    id: crypto.randomUUID(),
    title,
    taskId: task?.id,
    project: project?.title,
    category: category?.name,
    mode: 'Manual Entry',
    date: input.date,
    started: undefined,
    seconds,
  }
}

function buildDistribution(
  groups: Map<string, { seconds: number; sessions: number }>,
  totalSeconds: number,
): DistributionItem[] {
  if (!groups.size || totalSeconds <= 0) return []
  const sorted = [...groups.entries()]
    .map(([name, stats]) => ({
      name,
      seconds: stats.seconds,
      sessions: stats.sessions,
      exact: (stats.seconds / totalSeconds) * 100,
    }))
    .sort((a, b) => b.seconds - a.seconds || a.name.localeCompare(b.name))

  const floors = sorted.map((item) => Math.floor(item.exact))
  let remainder = 100 - floors.reduce((sum, v) => sum + v, 0)
  const order = sorted
    .map((item, idx) => ({ idx, frac: item.exact - floors[idx] }))
    .sort((a, b) => b.frac - a.frac || a.idx - b.idx)

  for (let i = 0; i < order.length && remainder > 0; i++) {
    floors[order[i].idx] += 1
    remainder -= 1
  }

  return sorted.map((item, idx) => ({
    name: item.name,
    seconds: item.seconds,
    sessions: item.sessions,
    percent: floors[idx],
  }))
}

export function summarizeInsights(
  db: Pick<InsightsSource, 'sessions' | 'tasks' | 'projects'>,
  range: Pick<PeriodRange, 'start' | 'end' | 'prevStart' | 'prevEnd'>,
  now = new Date(),
  staleDays = 7,
): InsightsSummary {
  const hasValidRange =
    isValidDate(range.start) && isValidDate(range.end) && range.start <= range.end
  const hasValidPrev =
    isValidDate(range.prevStart) && isValidDate(range.prevEnd) && range.prevStart <= range.prevEnd
  const startDay = hasValidRange ? parseDay(range.start) : 0
  const endDay = hasValidRange ? parseDay(range.end) : -1

  const inRange = (date: string, from: string, to: string) => date >= from && date <= to

  const currentSessions = hasValidRange
    ? db.sessions.filter(
        (s) => s.seconds > 0 && isValidDate(s.date) && inRange(s.date, range.start, range.end),
      )
    : []
  const prevSessionsList = hasValidPrev
    ? db.sessions.filter(
        (s) =>
          s.seconds > 0 && isValidDate(s.date) && inRange(s.date, range.prevStart, range.prevEnd),
      )
    : []

  const totalSeconds = currentSessions.reduce((sum, s) => sum + s.seconds, 0)
  const sessionCount = currentSessions.length
  const averageSeconds = sessionCount ? Math.round(totalSeconds / sessionCount) : 0
  const manualCount = currentSessions.filter((s) => s.mode === 'Manual Entry').length
  const timerCount = sessionCount - manualCount

  const completedByDate = new Map<string, number>()
  let completedTasks = 0
  let prevCompleted = 0
  for (const task of db.tasks) {
    if (task.deletedAt !== undefined || task.status !== 'Completed' || !task.completedAt) continue
    const parsed = Date.parse(task.completedAt)
    if (Number.isNaN(parsed)) continue
    const completedDay = localDate(new Date(parsed))
    if (hasValidRange && inRange(completedDay, range.start, range.end)) {
      completedTasks += 1
      completedByDate.set(completedDay, (completedByDate.get(completedDay) ?? 0) + 1)
    }
    if (hasValidPrev && inRange(completedDay, range.prevStart, range.prevEnd)) {
      prevCompleted += 1
    }
  }

  const prevSeconds = prevSessionsList.reduce((sum, s) => sum + s.seconds, 0)
  const prevSessions = prevSessionsList.length
  const deltaSeconds = totalSeconds - prevSeconds
  const percentChange = prevSeconds === 0 ? null : Math.round((deltaSeconds / prevSeconds) * 100)

  const comparison: PeriodComparison = {
    prevSeconds,
    deltaSeconds,
    percentChange,
    prevCompleted,
    deltaCompleted: completedTasks - prevCompleted,
    prevSessions,
    deltaSessions: sessionCount - prevSessions,
  }

  const secondsByDate = new Map<string, number>()
  const sessionsByDate = new Map<string, number>()
  const categoryGroups = new Map<string, { seconds: number; sessions: number }>()
  const projectGroups = new Map<string, { seconds: number; sessions: number }>()

  const hourly: HourlyBucket[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: String(hour).padStart(2, '0') + ':00',
    seconds: 0,
    sessions: 0,
  }))
  let excludedFromHours = 0

  const byDayOfWeek: DayOfWeekBucket[] = WEEKDAYS.map((day) => ({
    day,
    seconds: 0,
    sessions: 0,
  }))

  for (const session of currentSessions) {
    secondsByDate.set(session.date, (secondsByDate.get(session.date) ?? 0) + session.seconds)
    sessionsByDate.set(session.date, (sessionsByDate.get(session.date) ?? 0) + 1)

    const catName = session.category || 'Uncategorized'
    const catStats = categoryGroups.get(catName) ?? { seconds: 0, sessions: 0 }
    catStats.seconds += session.seconds
    catStats.sessions += 1
    categoryGroups.set(catName, catStats)

    const projName = session.project || 'No project'
    const projStats = projectGroups.get(projName) ?? { seconds: 0, sessions: 0 }
    projStats.seconds += session.seconds
    projStats.sessions += 1
    projectGroups.set(projName, projStats)

    if (session.started && !Number.isNaN(Date.parse(session.started))) {
      const hour = new Date(session.started).getHours()
      hourly[hour].seconds += session.seconds
      hourly[hour].sessions += 1
    } else {
      excludedFromHours += 1
    }

    const dayNum = parseDay(session.date)
    const weekdayIdx = (new Date(dayNum * DAY).getUTCDay() + 6) % 7
    byDayOfWeek[weekdayIdx].seconds += session.seconds
    byDayOfWeek[weekdayIdx].sessions += 1
  }

  const dailyTrend: DailyTrendPoint[] = []
  if (hasValidRange) {
    const trendEndDay = Math.min(endDay, startDay + 365)
    for (let d = startDay; d <= trendEndDay; d++) {
      const date = formatDay(d)
      dailyTrend.push({
        date,
        label: shortDayLabel(d),
        seconds: secondsByDate.get(date) ?? 0,
        sessions: sessionsByDate.get(date) ?? 0,
        completedTasks: completedByDate.get(date) ?? 0,
      })
    }
  }

  const byCategory = buildDistribution(categoryGroups, totalSeconds)
  const byProject = buildDistribution(projectGroups, totalSeconds)

  let mostProductiveHour: HourlyBucket | null = null
  for (const bucket of hourly) {
    if (bucket.seconds <= 0) continue
    if (!mostProductiveHour || bucket.seconds > mostProductiveHour.seconds) {
      mostProductiveHour = { ...bucket }
    }
  }

  let mostProductiveDay: DayOfWeekBucket | null = null
  for (const bucket of byDayOfWeek) {
    if (bucket.seconds <= 0) continue
    if (!mostProductiveDay || bucket.seconds > mostProductiveDay.seconds) {
      mostProductiveDay = { ...bucket }
    }
  }

  const today = localDate(now)
  const todayDay = parseDay(today)

  const taskProjectById = new Map<string, string>()
  const latestTaskWorkByProject = new Map<string, string>()
  for (const task of db.tasks) {
    if (task.projectId) {
      taskProjectById.set(task.id, task.projectId)
    }
    if (task.deletedAt === undefined && task.status !== 'Cancelled' && task.projectId) {
      const timestamps = [
        task.lastWorked,
        task.status === 'Completed' ? task.completedAt : undefined,
      ]
      for (const stamp of timestamps) {
        if (!stamp) continue
        const parsed = Date.parse(stamp)
        if (!Number.isNaN(parsed)) {
          const workedDate = localDate(new Date(parsed))
          const prev = latestTaskWorkByProject.get(task.projectId)
          if (!prev || workedDate > prev) {
            latestTaskWorkByProject.set(task.projectId, workedDate)
          }
        }
      }
    }
  }

  const activeProjects = db.projects.filter(
    (p) => p.deletedAt === undefined && p.status !== 'Completed' && p.status !== 'Cancelled',
  )
  const projectByTitle = new Map<string, string[]>()
  for (const project of activeProjects) {
    const ids = projectByTitle.get(project.title) ?? []
    ids.push(project.id)
    projectByTitle.set(project.title, ids)
  }

  const latestSessionByProject = new Map<string, string>()
  const recordSessionProject = (projectId: string, date: string) => {
    const prev = latestSessionByProject.get(projectId)
    if (!prev || date > prev) latestSessionByProject.set(projectId, date)
  }
  for (const session of db.sessions) {
    if (session.seconds <= 0 || !isValidDate(session.date)) continue
    if (session.taskId) {
      const pid = taskProjectById.get(session.taskId)
      if (pid) recordSessionProject(pid, session.date)
    }
    if (session.project) {
      for (const pid of projectByTitle.get(session.project) ?? []) {
        recordSessionProject(pid, session.date)
      }
    }
  }

  const staleProjects: StaleProject[] = []
  for (const project of activeProjects) {
    const taskDate = latestTaskWorkByProject.get(project.id)
    const sessionDate = latestSessionByProject.get(project.id)
    const lastActive =
      taskDate && sessionDate
        ? taskDate > sessionDate
          ? taskDate
          : sessionDate
        : (taskDate ?? sessionDate)

    if (!lastActive) {
      staleProjects.push({ id: project.id, title: project.title, daysInactive: null })
      continue
    }
    const daysInactive = todayDay - parseDay(lastActive)
    if (daysInactive >= Math.max(1, Math.floor(staleDays))) {
      staleProjects.push({ id: project.id, title: project.title, lastActive, daysInactive })
    }
  }
  staleProjects.sort((a, b) => {
    if (a.daysInactive === null && b.daysInactive !== null) return -1
    if (a.daysInactive !== null && b.daysInactive === null) return 1
    if (a.daysInactive !== null && b.daysInactive !== null && b.daysInactive !== a.daysInactive) {
      return b.daysInactive - a.daysInactive
    }
    return a.title.localeCompare(b.title)
  })

  const overdueTasks: OverdueTask[] = []
  for (const task of db.tasks) {
    if (
      task.deletedAt !== undefined ||
      task.status === 'Completed' ||
      task.status === 'Cancelled' ||
      !task.due ||
      !isValidDate(task.due) ||
      task.due >= today
    ) {
      continue
    }
    overdueTasks.push({
      id: task.id,
      title: task.title,
      due: task.due,
      daysOverdue: todayDay - parseDay(task.due),
      priority: task.priority,
    })
  }
  overdueTasks.sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title))

  const sessions = [...currentSessions].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      (b.started ?? '').localeCompare(a.started ?? '') ||
      a.id.localeCompare(b.id),
  )

  return {
    totalSeconds,
    sessionCount,
    averageSeconds,
    manualCount,
    timerCount,
    completedTasks,
    comparison,
    dailyTrend,
    byCategory,
    byProject,
    hourly,
    excludedFromHours,
    mostProductiveHour,
    byDayOfWeek,
    mostProductiveDay,
    staleProjects,
    overdueTasks,
    sessions,
  }
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0m'
  if (seconds < 60) return '<1m'
  const totalMinutes = Math.floor(seconds / 60)
  const hours = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  if (hours === 0) return `${mins}m`
  if (mins === 0) return `${hours}h`
  return `${hours}h ${mins}m`
}
