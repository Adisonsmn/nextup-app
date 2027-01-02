import { ended, type LabData } from './lab.ts'
import type { Idea, Project } from './projects.ts'
import type { FocusSession } from './session.ts'
import { localDate, needsAttention, type Resource, type Task } from './tasks.ts'

export const startupModes = ['dashboard', 'tray', 'manual'] as const
export const closeBehaviors = ['tray', 'exit', 'ask'] as const
export const backupSchedules = ['manual', 'daily', 'weekly'] as const
export const reminderTypes = [
  'deadline',
  'overdue',
  'teaching',
  'attendance',
  'followUp',
  'focus',
  'dailyPlan',
  'inactiveProject',
] as const

export type StartupMode = (typeof startupModes)[number]
export type CloseBehavior = (typeof closeBehaviors)[number]
export type BackupSchedule = (typeof backupSchedules)[number]
export type ReminderType = (typeof reminderTypes)[number]

export interface NotificationSettings {
  enabled: boolean
  sound: boolean
  quietEnabled: boolean
  quietStart: string
  quietEnd: string
  teachingLeadMinutes: number
  dailyPlanTime: string
  inactiveDays: number
  types: Record<ReminderType, boolean>
}

export interface BackupSettings {
  folder: string
  schedule: BackupSchedule
  retention: number
  lastBackupAt?: string
}

export interface AppSettings {
  startup: StartupMode
  close: CloseBehavior
  notifications: NotificationSettings
  backup: BackupSettings
}

export interface ReminderItem {
  key: string
  type: ReminderType
  title: string
  detail: string
  route: string
}

export interface ResourceRef {
  id: string
  kind: 'File' | 'Folder' | 'Application'
  title: string
  target: string
  ownerType: 'Task' | 'Project' | 'Idea'
  ownerId: string
  ownerTitle: string
  route: string
}

const DAY_MS = 86400000
const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** Returns a fresh copy of the default application settings. */
export function defaultSettings(): AppSettings {
  return {
    startup: 'manual',
    close: 'ask',
    notifications: {
      enabled: true,
      sound: true,
      quietEnabled: false,
      quietStart: '22:00',
      quietEnd: '07:00',
      teachingLeadMinutes: 30,
      dailyPlanTime: '08:00',
      inactiveDays: 7,
      types: {
        deadline: true,
        overdue: true,
        teaching: true,
        attendance: true,
        followUp: true,
        focus: true,
        dailyPlan: true,
        inactiveProject: true,
      },
    },
    backup: {
      folder: '',
      schedule: 'daily',
      retention: 7,
    },
  }
}

/** Validates an HH:MM 24-hour clock string (00:00..23:59). */
export function isValidClock(value: string): boolean {
  return typeof value === 'string' && CLOCK_RE.test(value)
}

function clockMinutes(value: string): number {
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5))
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function fail(): never {
  throw new Error('Invalid settings data.')
}

function assertEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  if (value === undefined) return fallback
  if (typeof value !== 'string' || !allowed.includes(value as T)) fail()
  return value as T
}

function assertBoolean(value: unknown, fallback: boolean): boolean {
  if (value === undefined) return fallback
  if (typeof value !== 'boolean') fail()
  return value
}

function assertClock(value: unknown, fallback: string): string {
  if (value === undefined) return fallback
  if (typeof value !== 'string' || !isValidClock(value)) fail()
  return value
}

function assertIntRange(value: unknown, min: number, max: number, fallback: number): number {
  if (value === undefined) return fallback
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) fail()
  return value
}

/** Validates and merges stored settings with defaults, throwing on invalid structure or types. */
export function normalizeSettings(raw: unknown): AppSettings {
  const defaults = defaultSettings()
  if (raw === null || raw === undefined) return defaults
  if (!isPlainObject(raw)) fail()

  const startup = assertEnum(raw.startup, startupModes, defaults.startup)
  const close = assertEnum(raw.close, closeBehaviors, defaults.close)

  const notifications = defaults.notifications
  if (raw.notifications !== undefined) {
    if (!isPlainObject(raw.notifications)) fail()
    const n = raw.notifications
    notifications.enabled = assertBoolean(n.enabled, notifications.enabled)
    notifications.sound = assertBoolean(n.sound, notifications.sound)
    notifications.quietEnabled = assertBoolean(n.quietEnabled, notifications.quietEnabled)
    notifications.quietStart = assertClock(n.quietStart, notifications.quietStart)
    notifications.quietEnd = assertClock(n.quietEnd, notifications.quietEnd)
    notifications.teachingLeadMinutes = assertIntRange(
      n.teachingLeadMinutes,
      5,
      180,
      notifications.teachingLeadMinutes,
    )
    notifications.dailyPlanTime = assertClock(n.dailyPlanTime, notifications.dailyPlanTime)
    notifications.inactiveDays = assertIntRange(n.inactiveDays, 1, 90, notifications.inactiveDays)

    if (n.types !== undefined) {
      if (!isPlainObject(n.types)) fail()
      for (const type of reminderTypes) {
        notifications.types[type] = assertBoolean(n.types[type], notifications.types[type])
      }
    }
  }

  const backup = defaults.backup
  if (raw.backup !== undefined) {
    if (!isPlainObject(raw.backup)) fail()
    const b = raw.backup
    if (b.folder !== undefined) {
      if (typeof b.folder !== 'string') fail()
      backup.folder = b.folder
    }
    backup.schedule = assertEnum(b.schedule, backupSchedules, backup.schedule)
    backup.retention = assertIntRange(b.retention, 1, 100, backup.retention)
    if (b.lastBackupAt !== undefined) {
      if (typeof b.lastBackupAt !== 'string') fail()
      backup.lastBackupAt = b.lastBackupAt
    }
  }

  return { startup, close, notifications, backup }
}

/** Checks whether the current local time falls inside configured quiet hours. */
export function isQuietHours(notifications: NotificationSettings, now = new Date()): boolean {
  if (!notifications.quietEnabled) return false
  if (!isValidClock(notifications.quietStart) || !isValidClock(notifications.quietEnd)) return false
  const start = clockMinutes(notifications.quietStart)
  const end = clockMinutes(notifications.quietEnd)
  if (start === end) return false
  const current = now.getHours() * 60 + now.getMinutes()
  return start < end ? current >= start && current < end : current >= start || current < end
}

/** Checks whether a focus timer boundary sound is allowed by preset and notification settings. */
export function canPlayFocusSound(
  presetSound: boolean,
  notifications: NotificationSettings,
  now = new Date(),
): boolean {
  return (
    presetSound &&
    notifications.enabled &&
    notifications.types.focus &&
    notifications.sound &&
    !isQuietHours(notifications, now)
  )
}

function localWeekStart(date: Date): string {
  const offset = (date.getDay() + 6) % 7
  return localDate(new Date(date.getFullYear(), date.getMonth(), date.getDate() - offset))
}

/** Determines whether an automatic backup is due for the configured schedule. */
export function isBackupDue(backup: BackupSettings, now = new Date()): boolean {
  if (backup.schedule === 'manual') return false
  if (!backup.lastBackupAt) return true
  const last = new Date(backup.lastBackupAt)
  if (Number.isNaN(last.getTime())) return true
  if (backup.schedule === 'daily') return localDate(last) < localDate(now)
  return last.getTime() < now.getTime() && localWeekStart(last) < localWeekStart(now)
}

function isActiveTask(task: Task): boolean {
  return task.deletedAt === undefined && task.status !== 'Completed' && task.status !== 'Cancelled'
}

function isActiveProject(project: Project): boolean {
  return (
    project.deletedAt === undefined &&
    project.status !== 'Completed' &&
    project.status !== 'Cancelled'
  )
}

function toLocalDate(value?: string): string | undefined {
  if (!value) return undefined
  if (DATE_RE.test(value)) return value
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? undefined : localDate(parsed)
}

function dayNumber(dateStr: string): number {
  return Date.parse(dateStr + 'T00:00:00Z') / DAY_MS
}

/** Evaluates scheduled reminders against current workspace state while skipping seen keys. */
export function evaluateReminders(
  db: { tasks: Task[]; projects: Project[]; lab: LabData; sessions: FocusSession[] },
  settings: NotificationSettings,
  seenKeys: string[],
  now = new Date(),
): ReminderItem[] {
  if (!settings.enabled || isQuietHours(settings, now)) return []

  const seen = new Set(seenKeys)
  const today = localDate(now)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const items: ReminderItem[] = []

  const emit = (item: ReminderItem) => {
    if (!settings.types[item.type] || seen.has(item.key)) return
    seen.add(item.key)
    items.push(item)
  }

  for (const task of db.tasks) {
    if (!isActiveTask(task) || !task.due) continue
    if (task.due === today) {
      emit({
        key: `deadline:${task.id}:${today}`,
        type: 'deadline',
        title: `Due today: ${task.title}`,
        detail: `Deadline ${today}`,
        route: `#tasks/${task.id}`,
      })
    } else if (task.due < today) {
      emit({
        key: `overdue:${task.id}:${today}`,
        type: 'overdue',
        title: `Overdue: ${task.title}`,
        detail: `Was due ${task.due}`,
        route: `#tasks/${task.id}`,
      })
    }
  }

  for (const session of db.lab.sessions) {
    if (session.status !== 'Pending' || session.coveredBy) continue
    if (ended(session, now)) {
      emit({
        key: `attendance:${session.id}`,
        type: 'attendance',
        title: `Confirm attendance: ${session.course} (${session.group})`,
        detail: `${session.date} · ${session.start}–${session.end} · ${session.room}`,
        route: '#lab',
      })
      continue
    }
    if (
      session.date === today &&
      isValidClock(session.start) &&
      nowMinutes >= clockMinutes(session.start) - settings.teachingLeadMinutes
    ) {
      emit({
        key: `teaching:${session.id}:${session.date}`,
        type: 'teaching',
        title: `Lab session: ${session.course} (${session.group})`,
        detail: `${session.start}–${session.end} · ${session.room}`,
        route: '#lab',
      })
    }
  }

  for (const task of db.tasks) {
    if (!needsAttention(task, today) || !task.followUp) continue
    emit({
      key: `followUp:${task.id}:${task.followUp}`,
      type: 'followUp',
      title: `Follow up: ${task.title}`,
      detail: `${task.status} · scheduled ${task.followUp}`,
      route: `#tasks/${task.id}`,
    })
  }

  if (
    isValidClock(settings.dailyPlanTime) &&
    nowMinutes >= clockMinutes(settings.dailyPlanTime) &&
    db.tasks.some(isActiveTask)
  ) {
    emit({
      key: `dailyPlan:${today}`,
      type: 'dailyPlan',
      title: 'Daily planning',
      detail: "Review today's tasks and pick your focus priorities.",
      route: '#today',
    })
  }

  const todayDay = dayNumber(today)
  for (const project of db.projects) {
    if (!isActiveProject(project)) continue
    const projectTaskIds = new Set(
      db.tasks
        .filter((t) => t.deletedAt === undefined && t.projectId === project.id)
        .map((t) => t.id),
    )
    let latestActivity: string | undefined
    const consider = (candidate?: string) => {
      if (candidate && (!latestActivity || candidate > latestActivity)) latestActivity = candidate
    }
    for (const task of db.tasks) {
      if (task.deletedAt === undefined && task.projectId === project.id) {
        if (isActiveTask(task)) {
          consider(toLocalDate(task.lastWorked))
        } else if (task.status === 'Completed') {
          consider(toLocalDate(task.lastWorked))
          consider(toLocalDate(task.completedAt))
        }
      }
    }
    for (const session of db.sessions) {
      if (
        (session.taskId && projectTaskIds.has(session.taskId)) ||
        session.project === project.title
      ) {
        consider(toLocalDate(session.date))
      }
    }

    if (!latestActivity || todayDay - dayNumber(latestActivity) >= settings.inactiveDays) {
      emit({
        key: `inactiveProject:${project.id}:${today}`,
        type: 'inactiveProject',
        title: `Inactive project: ${project.title}`,
        detail: latestActivity ? `Last activity on ${latestActivity}` : 'No recorded activity yet',
        route: `#projects/${project.id}`,
      })
    }
  }

  return items
}

/** Deduplicates reminder keys while preserving the newest entries up to maxEntries. */
export function pruneSeenReminders(seenKeys: string[], maxEntries = 500): string[] {
  if (maxEntries <= 0) return []
  const kept: string[] = []
  const seen = new Set<string>()
  for (let i = seenKeys.length - 1; i >= 0; i--) {
    const key = seenKeys[i]
    if (!key || seen.has(key)) continue
    seen.add(key)
    kept.push(key)
    if (kept.length >= maxEntries) break
  }
  return kept.reverse()
}

type ResourceStore = { tasks: Task[]; projects: Project[]; ideas: Idea[] }
type OwnerType = ResourceRef['ownerType']

function ownerRoute(ownerType: OwnerType, ownerId: string): string {
  if (ownerType === 'Task') return `#tasks/${ownerId}`
  if (ownerType === 'Project') return `#projects/${ownerId}`
  return '#ideas'
}

function localKind(resource: Resource): ResourceRef['kind'] | null {
  if (resource.kind === 'URL') return null
  return resource.kind ?? 'File'
}

function findOwner(db: ResourceStore, ownerType: OwnerType, ownerId: string) {
  const list = ownerType === 'Task' ? db.tasks : ownerType === 'Project' ? db.projects : db.ideas
  return list.find((item) => item.id === ownerId && item.deletedAt === undefined)
}

/** Collects local file, folder, and application shortcuts from active tasks, projects, and ideas. */
export function collectLocalResources(db: ResourceStore): ResourceRef[] {
  const groups: Array<{ ownerType: OwnerType; items: Array<Task | Project | Idea> }> = [
    { ownerType: 'Task', items: db.tasks },
    { ownerType: 'Project', items: db.projects },
    { ownerType: 'Idea', items: db.ideas },
  ]
  const refs: ResourceRef[] = []
  for (const { ownerType, items } of groups) {
    for (const owner of items) {
      if (owner.deletedAt !== undefined) continue
      for (const resource of owner.resources) {
        const kind = localKind(resource)
        if (!kind) continue
        refs.push({
          id: resource.id,
          kind,
          title: resource.title,
          target: resource.target,
          ownerType,
          ownerId: owner.id,
          ownerTitle: owner.title,
          route: ownerRoute(ownerType, owner.id),
        })
      }
    }
  }
  return refs
}

/** Updates a local resource shortcut target and title in place without copying files. */
export function applyResourceRelink(
  db: ResourceStore,
  ownerType: OwnerType,
  ownerId: string,
  resourceId: string,
  newTarget: string,
): boolean {
  if (!newTarget.trim()) return false
  const owner = findOwner(db, ownerType, ownerId)
  if (!owner) return false
  const resource = owner.resources.find((r) => r.id === resourceId && r.kind !== 'URL')
  if (!resource) return false
  resource.target = newTarget
  resource.title = newTarget.split(/[\\/]/).pop() || newTarget
  return true
}

/** Removes a local resource shortcut from its owner without deleting any file on disk. */
export function removeResourceShortcut(
  db: ResourceStore,
  ownerType: OwnerType,
  ownerId: string,
  resourceId: string,
): boolean {
  const owner = findOwner(db, ownerType, ownerId)
  if (!owner) return false
  const index = owner.resources.findIndex((r) => r.id === resourceId && r.kind !== 'URL')
  if (index < 0) return false
  owner.resources.splice(index, 1)
  return true
}
