export function listPositions() {
  const positions = new Map<string, number>()
  return {
    leave(hash: string, offset: number) {
      if (['#tasks', '#projects', '#goals', '#ideas'].includes(hash)) positions.set(hash, offset)
    },
    enter(hash: string) {
      return positions.get(hash) ?? 0
    },
  }
}

export const pages = [
  { id: 'today', label: 'Today', group: '' },
  { id: 'tasks', label: 'Tasks', group: 'Workspace' },
  { id: 'projects', label: 'Projects', group: 'Workspace' },
  { id: 'goals', label: 'Goals', group: 'Workspace' },
  { id: 'ideas', label: 'Ideas', group: 'Workspace' },
  { id: 'focus', label: 'Focus Mode', group: 'Productivity' },
  { id: 'insights', label: 'Insights', group: 'Productivity' },
  { id: 'lab', label: 'Lab Assistant', group: 'Academic' },
  { id: 'trash', label: 'Trash', group: '' },
  { id: 'settings', label: 'Settings', group: '' },
] as const

export function resolvePage(hash: string) {
  return pages.find((page) => '#' + page.id === hash) ?? pages[0]
}

export function isQuickAdd(
  event: Pick<
    KeyboardEvent,
    | 'key'
    | 'ctrlKey'
    | 'altKey'
    | 'metaKey'
    | 'shiftKey'
    | 'repeat'
    | 'isComposing'
    | 'defaultPrevented'
  >,
) {
  return (
    event.ctrlKey &&
    event.key.toLowerCase() === 'n' &&
    !event.altKey &&
    !event.metaKey &&
    !event.shiftKey &&
    !event.repeat &&
    !event.isComposing &&
    !event.defaultPrevented
  )
}
export function workRoute(taskId: string, stepId?: string) {
  return 'tasks/' + taskId + (stepId ? '/' + stepId : '')
}
