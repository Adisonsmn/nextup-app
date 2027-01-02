import { load, save, syncVersion } from './database'
import { defaults, validPreset, type Mode, type Preset, type Timer } from './focus'
import type { FocusSession } from './session'
import type { LabData } from './lab'
import { type Category, type Task } from './tasks'
import { purgeWorkspace, type Project, type Goal, type Idea } from './projects'
import { defaultSettings, normalizeSettings, type AppSettings } from './settings'

function defaultCategories(): Category[] {
  return [
    { id: 'study', name: 'Study', icon: 'S', color: '#bfb2ff', archived: false },
    { id: 'personal', name: 'Personal', icon: 'P', color: '#79d8c0', archived: false },
    { id: 'lab', name: 'Lab', icon: 'L', color: '#f7ba87', archived: false },
  ]
}

function defaultFocus() {
  return {
    mode: 'Stopwatch' as Mode,
    presets: defaults(),
    top: false,
    idleMinutes: 10,
    active: undefined as undefined | (FocusSession & { timer: Timer }),
  }
}

export const db = $state({
  sessions: [] as FocusSession[],
  focus: defaultFocus(),
  lab: { rules: [], sessions: [] } as LabData,
  projects: [] as Project[],
  goals: [] as Goal[],
  ideas: [] as Idea[],
  tasks: [] as Task[],
  categories: defaultCategories(),
  settings: defaultSettings() as AppSettings,
  reminders: [] as string[],
})

export function persist() {
  void save($state.snapshot(db))
}

export function purgeExpired() {
  if (purgeWorkspace(db)) persist()
}

export async function initialize() {
  const stored = await load()
  if (stored !== null) applyWorkspace(stored)
  purgeExpired()
}

export function replaceWorkspace(stored: unknown, revision: number) {
  applyWorkspace(stored)
  syncVersion(revision)
  purgeExpired()
}

function applyWorkspace(stored: unknown) {
  if (
    typeof stored !== 'object' ||
    stored === null ||
    !('tasks' in stored) ||
    !Array.isArray(stored.tasks) ||
    !('categories' in stored) ||
    !Array.isArray(stored.categories)
  ) {
    throw new Error('Invalid workspace data.')
  }
  for (const key of ['projects', 'goals', 'ideas', 'sessions'] as const) {
    if (Object.hasOwn(stored, key) && !Array.isArray(Reflect.get(stored, key)))
      throw new Error('Invalid workspace collection.')
  }
  if ('lab' in stored) {
    const lab = stored.lab as LabData
    if (!Array.isArray(lab?.rules) || !Array.isArray(lab?.sessions))
      throw new Error('Invalid lab data.')
  }
  if ('focus' in stored) {
    const focus = stored.focus as { presets?: unknown; idleMinutes?: unknown; mode?: unknown }
    if (
      typeof focus !== 'object' ||
      focus === null ||
      Array.isArray(focus) ||
      ('presets' in focus &&
        (!Array.isArray(focus.presets) ||
          !focus.presets.every(
            (p) =>
              typeof p === 'object' &&
              p !== null &&
              typeof (p as Preset).id === 'string' &&
              typeof (p as Preset).name === 'string' &&
              validPreset(p as Preset),
          ))) ||
      ('idleMinutes' in focus &&
        (typeof focus.idleMinutes !== 'number' ||
          !Number.isFinite(focus.idleMinutes) ||
          focus.idleMinutes < 0)) ||
      ('mode' in focus && typeof focus.mode !== 'string')
    )
      throw new Error('Invalid focus data.')
  }
  if ('reminders' in stored) {
    const reminders = Reflect.get(stored, 'reminders')
    if (!Array.isArray(reminders) || !reminders.every((item) => typeof item === 'string'))
      throw new Error('Invalid reminders data.')
  }
  const normalizedSettings =
    'settings' in stored ? normalizeSettings(Reflect.get(stored, 'settings')) : defaultSettings()
  const record = stored as Record<string, unknown>
  db.sessions = Array.isArray(record.sessions) ? (record.sessions as FocusSession[]) : []
  db.focus =
    'focus' in record && record.focus && typeof record.focus === 'object'
      ? { ...defaultFocus(), ...(record.focus as ReturnType<typeof defaultFocus>) }
      : defaultFocus()
  db.lab = 'lab' in record ? (record.lab as LabData) : { rules: [], sessions: [] }
  db.projects = Array.isArray(record.projects) ? (record.projects as Project[]) : []
  db.goals = Array.isArray(record.goals) ? (record.goals as Goal[]) : []
  db.ideas = Array.isArray(record.ideas) ? (record.ideas as Idea[]) : []
  db.tasks = record.tasks as Task[]
  db.categories = record.categories as Category[]
  db.settings = normalizedSettings
  db.reminders = Array.isArray(record.reminders) ? (record.reminders as string[]) : []
}
