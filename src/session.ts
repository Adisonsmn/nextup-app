import { localDate, effectiveCategory, setStatus, type Task } from './tasks.ts'
import type { Mode } from './focus.ts'

export interface FocusSession {
  id: string
  title: string
  taskId?: string
  project?: string
  category?: string
  mode: Mode | 'Manual Entry'
  date: string
  started?: string
  seconds: number
}

type Source = {
  tasks: Task[]
  projects: { id: string; title: string; categoryId?: string; deletedAt?: number }[]
  categories: { id: string; name: string }[]
}
export function snapshotSession(
  db: Source,
  mode: FocusSession['mode'],
  title: string,
  taskId?: string,
  categoryId?: string,
): FocusSession {
  const task = db.tasks.find((t) => t.id === taskId && t.deletedAt === undefined)
  const project = db.projects.find((p) => p.id === task?.projectId)
  const category = db.categories.find(
    (c) => c.id === (categoryId || (task && effectiveCategory(task, db.projects))),
  )
  const now = new Date()
  return {
    id: crypto.randomUUID(),
    title: title.trim() || task?.title || 'Quick Focus',
    taskId: task?.id,
    category: category?.name,
    project: project?.title,
    mode,
    date: localDate(now),
    started: mode === 'Manual Entry' ? undefined : now.toISOString(),
    seconds: 0,
  }
}
export function finishTask(task: Task | undefined, note: string, next: string, complete: boolean) {
  if (!task || task.deletedAt !== undefined) return
  if (note.trim()) task.note = note.trim()
  if (next.trim()) task.next = next.trim()
  task.lastWorked = new Date().toISOString()
  if (complete) setStatus(task, 'Completed', true)
}
