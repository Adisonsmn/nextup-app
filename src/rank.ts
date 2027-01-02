import type { Workspace } from './projects.ts'
import { levels, localDate, taskProgress, type Level, type Status, type Task } from './tasks.ts'

export interface Preferences {
  minutes?: number
  energy?: Level
  categoryId?: string
  projectId?: string
}

export interface Recommendation {
  task: Task
  action: string
  stepId?: string
  minutes?: number
  partial: boolean
  score: number
  reasons: string[]
}

function active(item?: { status: Status; deletedAt?: number }) {
  return (
    item?.deletedAt === undefined && (item?.status === 'To Do' || item?.status === 'In Progress')
  )
}

export function eligible(db: Workspace, task: Task) {
  if (!active(task)) return false
  const parent = db.projects.find((p) => p.id === task.projectId)
  if (task.projectId && !active(parent)) return false
  const goal = parent ? parent.goalId : task.goalId
  return !goal || active(db.goals.find((g) => g.id === goal))
}

function daysLeft(task: Task, now: Date) {
  if (!task.due) return undefined
  return (Date.parse(task.due) - Date.parse(localDate(now))) / 86400000
}

export function urgent(task: Task, now: Date) {
  return (daysLeft(task, now) ?? Infinity) <= 1
}

function nextAction(task: Task, available?: number) {
  const open = task.steps.filter((s) => !s.done)
  const fitting = open.find((s) => s.minutes && available && s.minutes <= available)
  const next = task.next?.trim()
  const step = fitting ?? (next ? open.find((s) => s.title.trim() === next) : open[0])
  const duration = step?.minutes ?? task.minutes
  const partial = !!(
    available &&
    (duration
      ? duration > available
      : open.length && open.every((s) => s.minutes && s.minutes > available))
  )
  return {
    action: step?.title ?? (next || task.title),
    stepId: step?.id,
    minutes: partial ? available : duration,
    partial,
  }
}

export function rank(db: Workspace, options: Preferences, now: Date): Recommendation[] {
  const latest = new Map<string, number>()
  for (const t of db.tasks) {
    if (t.projectId && t.lastWorked && t.deletedAt === undefined) {
      latest.set(t.projectId, Math.max(latest.get(t.projectId) ?? 0, Date.parse(t.lastWorked)))
    }
  }

  function evaluate(task: Task): Recommendation {
    const action = nextAction(task, options.minutes)
    const factors: { contribution: number; reason: string }[] = []
    let score = 0
    function factor(weight: number, value: number | undefined, reason: string) {
      score += weight * (value ?? 0.5)
      if (value !== undefined) factors.push({ contribution: weight * value, reason })
    }
    const days = daysLeft(task, now)
    factor(
      30,
      days === undefined ? undefined : Math.max(0, Math.min(1, 1 - days / 7)),
      days === undefined ? '' : days < 0 ? 'Overdue' : days === 0 ? 'Due today' : 'Due ' + task.due,
    )
    factor(20, levels.indexOf(task.priority) / 2, task.priority + ' priority')
    factor(
      15,
      options.minutes && action.minutes ? (action.partial ? 0 : 1) : undefined,
      action.partial ? 'Start with a partial session' : 'Fits in ' + action.minutes + ' min',
    )
    factor(
      10,
      options.energy && task.energy
        ? 1 - Math.abs(levels.indexOf(options.energy) - levels.indexOf(task.energy)) / 2
        : undefined,
      task.energy + ' energy needed',
    )
    const worked = task.projectId
      ? latest.get(task.projectId)
      : task.lastWorked
        ? Date.parse(task.lastWorked)
        : undefined
    const idle =
      worked === undefined ? undefined : Math.max(0, Math.floor((+now - worked) / 86400000))
    factor(
      10,
      idle === undefined ? undefined : Math.min(1, idle / 7),
      (task.projectId ? 'Project' : 'Task') + ' inactive for ' + idle + ' days',
    )
    const progress = taskProgress(task)
    factor(5, task.steps.length ? progress / 100 : undefined, Math.round(progress) + '% complete')
    const category = task.categoryId ?? db.projects.find((p) => p.id === task.projectId)?.categoryId
    const matches = [
      options.categoryId && category === options.categoryId,
      options.projectId && task.projectId === options.projectId,
    ].filter((match) => typeof match === 'boolean')
    const count = matches.filter(Boolean).length
    factor(
      10,
      matches.length ? count / matches.length : undefined,
      count ? 'Matches your selected context' : 'Outside the selected context',
    )
    const reasons = factors
      .sort((a, b) => b.contribution - a.contribution)
      .slice(0, 2)
      .map((f) => f.reason)
    if (reasons.length < 2)
      reasons.push(task.status === 'In Progress' ? 'Already in progress' : 'Ready to start')
    return { task, ...action, score, reasons }
  }

  return db.tasks
    .filter((t) => eligible(db, t))
    .map(evaluate)
    .sort(
      (a, b) =>
        b.score - a.score ||
        (a.task.due || '9999-12-31').localeCompare(b.task.due || '9999-12-31') ||
        Date.parse(a.task.created) - Date.parse(b.task.created) ||
        a.task.id.localeCompare(b.task.id),
    )
    .slice(0, 3)
}
