export const statuses = [
  'To Do',
  'In Progress',
  'On Hold',
  'Waiting',
  'Completed',
  'Cancelled',
] as const
export const levels = ['Low', 'Medium', 'High'] as const
export type Status = (typeof statuses)[number]
export type Level = (typeof levels)[number]
export interface Category {
  id: string
  name: string
  icon: string
  color: string
  archived: boolean
}
export interface Step {
  id: string
  title: string
  done: boolean
  minutes?: number
}
export interface Resource {
  kind?: 'File' | 'Folder' | 'Application' | 'URL'
  id: string
  title: string
  target: string
}
export interface Task {
  id: string
  title: string
  description: string
  created: string
  status: Status
  priority: Level
  steps: Step[]
  resources: Resource[]
  energy?: Level
  minutes?: number
  due?: string
  projectId?: string
  goalId?: string
  categoryId?: string
  lastWorked?: string
  note?: string
  next?: string
  deletedAt?: number
  trashGroup?: string
  completedAt?: string
  reason?: string
  followUp?: string
}

export function assignParent(task: Task, selection: string) {
  task.projectId = selection.startsWith('project:') ? selection.slice(8) : undefined
  task.goalId = selection.startsWith('goal:') ? selection.slice(5) : undefined
}

export function effectiveCategory(
  task: Task,
  projects: { id: string; categoryId?: string; deletedAt?: number }[],
) {
  return (
    task.categoryId ??
    projects.find((p) => p.id === task.projectId && p.deletedAt === undefined)?.categoryId
  )
}

export function createTask(title: string): Task {
  if (!title.trim()) throw new Error('Enter a task title.')
  return {
    id: crypto.randomUUID(),
    title: title.trim(),
    description: '',
    created: new Date().toISOString(),
    priority: 'Medium',
    status: 'To Do',
    steps: [],
    resources: [],
  }
}
export function localDate(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}
export function paused(task: Task) {
  return task.status === 'Waiting' || task.status === 'On Hold'
}
export function needsAttention(task: Task, today: string) {
  return task.deletedAt === undefined && paused(task) && !!task.followUp && task.followUp <= today
}
export function startWorking(task: Task) {
  if (task.deletedAt !== undefined || (task.status !== 'To Do' && task.status !== 'In Progress'))
    return
  task.status = 'In Progress'
  task.lastWorked = new Date().toISOString()
}
export function taskProgress(task: Task) {
  if (!task.steps.length) return task.status === 'Completed' ? 100 : 0
  return (task.steps.filter((s) => s.done).length / task.steps.length) * 100
}
export function setStatus(task: Task, status: Status, completeAll = false) {
  if (task.deletedAt !== undefined) return false
  if (status === 'Completed') {
    if (!completeAll && task.steps.some((s) => !s.done)) return false
    for (const step of task.steps) step.done = true
    task.completedAt ??= new Date().toISOString()
  } else delete task.completedAt
  task.status = status
  if (!paused(task)) {
    delete task.followUp
    delete task.reason
  }
  return true
}
export function trashTask(task: Task, now = Date.now()) {
  task.deletedAt ??= now
}
export function expired(item: { deletedAt?: number }, now = Date.now()) {
  return item.deletedAt !== undefined && now - item.deletedAt >= 30 * 86400000
}
export function restoreTask(task: Task, now = Date.now()) {
  if (task.deletedAt === undefined || expired(task, now)) return false
  delete task.deletedAt
  return true
}
