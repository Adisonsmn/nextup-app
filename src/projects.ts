import {
  createTask,
  expired,
  taskProgress,
  type Level,
  type Resource,
  type Status,
  type Step,
  type Task,
} from './tasks.ts'

interface Entry {
  id: string
  title: string
  description: string
  deletedAt?: number
}

export interface Idea extends Entry {
  resources: Resource[]
  categoryId?: string
}

export interface Project extends Idea {
  goalId?: string
  milestones: (Step & { due?: string })[]
  due?: string
  note?: string
  next?: string
  priority: Level
  status: Status
  history: string[]
}

export interface Goal extends Entry {
  mode: 'Automatic' | 'Manual' | 'Numeric'
  value: number
  target: number
  unit: string
  due?: string
  status: Status
  detached?: string[]
}

export interface Workspace {
  tasks: Task[]
  projects: Project[]
  goals: Goal[]
  ideas: Idea[]
}

type Item = Task | Idea | Goal | Project

function entry(title: string): Entry {
  if (!title.trim()) throw new Error('Enter a title.')
  return { id: crypto.randomUUID(), title: title.trim(), description: '' }
}

export function createIdea(title: string): Idea {
  return { ...entry(title), resources: [] }
}

export function createProject(title: string): Project {
  return {
    ...createIdea(title),
    milestones: [],
    history: [],
    priority: 'Medium',
    status: 'To Do',
  }
}

export function createGoal(title: string): Goal {
  return {
    ...entry(title),
    mode: 'Automatic',
    value: 0,
    target: 100,
    unit: '',
    status: 'To Do',
  }
}

function active(item: Task | Project) {
  return item.deletedAt === undefined && item.status !== 'Cancelled'
}

function average(values: number[]) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0
}

export function projectProgress(db: Workspace, project: Project) {
  return average(db.tasks.filter((t) => active(t) && t.projectId === project.id).map(taskProgress))
}

export function goalProgress(db: Workspace, goal: Goal) {
  if (goal.mode !== 'Automatic') {
    const target = goal.mode === 'Numeric' ? goal.target : 100
    if (!(target > 0 && goal.value >= 0)) return 0
    return Math.min(100, (goal.value / target) * 100)
  }
  return average([
    ...db.projects
      .filter((p) => active(p) && p.goalId === goal.id)
      .map((p) => projectProgress(db, p)),
    ...db.tasks.filter((t) => active(t) && !t.projectId && t.goalId === goal.id).map(taskProgress),
  ])
}

export function convertIdea(db: Workspace, idea: Idea, type: 'task' | 'project') {
  const index = db.ideas.findIndex((i) => i.id === idea.id && i.deletedAt === undefined)
  if (index < 0) throw new Error('This idea is no longer available.')
  const source = db.ideas[index]
  const details = {
    description: source.description,
    categoryId: source.categoryId,
    resources: source.resources.map((resource) => ({ ...resource })),
  }
  const item =
    type === 'task'
      ? { ...createTask(source.title), ...details }
      : { ...createProject(source.title), ...details }
  if ('steps' in item) db.tasks.unshift(item)
  else db.projects.unshift(item)
  db.ideas.splice(index, 1)
  return item
}

export function trashItem(db: Workspace, item: Item, now = Date.now()) {
  if (item.deletedAt !== undefined) return
  item.deletedAt = now
  if ('mode' in item) {
    item.detached = []
    for (const child of [...db.projects, ...db.tasks]) {
      if (child.goalId !== item.id) continue
      item.detached.push(child.id)
      delete child.goalId
    }
  } else if ('milestones' in item) {
    for (const task of db.tasks) {
      if (task.projectId !== item.id || task.deletedAt !== undefined) continue
      task.deletedAt = now
      task.trashGroup = item.id
    }
  }
}

export function restoreItem(db: Workspace, item: Item, now = Date.now()): string {
  if (item.deletedAt === undefined) return ''
  if (expired(item, now)) return 'This item has expired.'
  if ('steps' in item && item.trashGroup) return 'Restore the project to recover this task.'
  delete item.deletedAt
  if ('mode' in item) {
    const members = new Set(item.detached)
    let skipped = 0
    for (const child of [...db.projects, ...db.tasks]) {
      if (!members.has(child.id)) continue
      if (child.goalId || ('steps' in child && child.projectId)) skipped++
      else child.goalId = item.id
    }
    delete item.detached
    if (skipped) return skipped + ' link(s) skipped because these items have a new parent.'
  } else if ('milestones' in item) {
    for (const task of db.tasks) {
      if (task.trashGroup !== item.id) continue
      delete task.trashGroup
      delete task.deletedAt
    }
  } else if ('steps' in item && item.projectId) {
    if (!db.projects.some((p) => p.id === item.projectId && p.deletedAt === undefined)) {
      delete item.projectId
      return 'Restored without its unavailable project.'
    }
  }
  return ''
}

export function removeItem(db: Workspace, item: Item) {
  if (item.deletedAt === undefined) return
  if ('mode' in item) db.goals = db.goals.filter((g) => g.id !== item.id)
  else if ('milestones' in item) {
    db.projects = db.projects.filter((p) => p.id !== item.id)
    db.tasks = db.tasks.filter((t) => t.trashGroup !== item.id)
    for (const task of db.tasks) {
      if (task.projectId === item.id) delete task.projectId
    }
  } else if ('steps' in item) {
    if (!item.trashGroup) db.tasks = db.tasks.filter((t) => t.id !== item.id)
  } else db.ideas = db.ideas.filter((i) => i.id !== item.id)
}

export function purgeWorkspace(db: Workspace, now = Date.now()) {
  let changed = false
  for (const item of [...db.projects, ...db.goals, ...db.ideas, ...db.tasks]) {
    if (!expired(item, now) || ('trashGroup' in item && item.trashGroup)) continue
    removeItem(db, item)
    changed = true
  }
  return changed
}
