import assert from 'node:assert/strict'
import test from 'node:test'
import { createIdea, createProject, type Idea, type Project } from '../src/projects.ts'
import { createTask, localDate, type Task } from '../src/tasks.ts'
import type { LabData, Session as LabSession } from '../src/lab.ts'
import type { FocusSession } from '../src/session.ts'
import {
  applyResourceRelink,
  canPlayFocusSound,
  collectLocalResources,
  defaultSettings,
  evaluateReminders,
  isBackupDue,
  isQuietHours,
  isValidClock,
  normalizeSettings,
  pruneSeenReminders,
  removeResourceShortcut,
  type AppSettings,
} from '../src/settings.ts'

function localAt(year: number, month: number, day: number, hour = 10, minute = 0) {
  return new Date(year, month - 1, day, hour, minute, 0, 0)
}

test('defaultSettings and normalizeSettings handle defaults, partials, and invalid input', () => {
  const defaults = defaultSettings()
  assert.equal(defaults.startup, 'manual')
  assert.equal(defaults.close, 'ask')
  assert.equal(defaults.notifications.enabled, true)
  assert.equal(defaults.notifications.sound, true)
  assert.equal(defaults.notifications.quietEnabled, false)
  assert.equal(defaults.notifications.quietStart, '22:00')
  assert.equal(defaults.notifications.quietEnd, '07:00')
  assert.equal(defaults.notifications.teachingLeadMinutes, 30)
  assert.equal(defaults.notifications.dailyPlanTime, '08:00')
  assert.equal(defaults.notifications.inactiveDays, 7)
  assert.deepEqual(defaults.notifications.types, {
    deadline: true,
    overdue: true,
    teaching: true,
    attendance: true,
    followUp: true,
    focus: true,
    dailyPlan: true,
    inactiveProject: true,
  })
  assert.equal(defaults.backup.folder, '')
  assert.equal(defaults.backup.schedule, 'daily')
  assert.equal(defaults.backup.retention, 7)
  assert.equal(defaults.backup.lastBackupAt, undefined)

  assert.deepEqual(normalizeSettings(null), defaults)
  assert.deepEqual(normalizeSettings(undefined), defaults)

  const merged = normalizeSettings({
    startup: 'tray',
    notifications: {
      quietEnabled: true,
      types: { deadline: false },
    },
    backup: {
      folder: 'D:\\Backups\\NextUp',
      retention: 14,
      lastBackupAt: '2026-12-30T10:00:00.000Z',
    },
  })
  assert.equal(merged.startup, 'tray')
  assert.equal(merged.close, 'ask')
  assert.equal(merged.notifications.quietEnabled, true)
  assert.equal(merged.notifications.quietStart, '22:00')
  assert.equal(merged.notifications.types.deadline, false)
  assert.equal(merged.notifications.types.overdue, true)
  assert.equal(merged.backup.folder, 'D:\\Backups\\NextUp')
  assert.equal(merged.backup.schedule, 'daily')
  assert.equal(merged.backup.retention, 14)
  assert.equal(merged.backup.lastBackupAt, '2026-12-30T10:00:00.000Z')

  assert.equal(isValidClock('00:00'), true)
  assert.equal(isValidClock('23:59'), true)
  assert.equal(isValidClock('24:00'), false)
  assert.equal(isValidClock('8:00'), false)
  assert.equal(isValidClock('12:60'), false)

  for (const bad of [
    'string',
    42,
    [],
    new Date(),
    { startup: 'auto' },
    { close: 'minimize' },
    { notifications: [] },
    { notifications: null },
    { notifications: { enabled: 'yes' } },
    { notifications: { quietStart: '25:00' } },
    { notifications: { dailyPlanTime: '8:00' } },
    { notifications: { teachingLeadMinutes: 4 } },
    { notifications: { teachingLeadMinutes: 181 } },
    { notifications: { teachingLeadMinutes: 15.5 } },
    { notifications: { inactiveDays: 0 } },
    { notifications: { inactiveDays: 91 } },
    { notifications: { types: [] } },
    { notifications: { types: { deadline: 'no' } } },
    { backup: 'bad' },
    { backup: { schedule: 'hourly' } },
    { backup: { retention: 0 } },
    { backup: { retention: 101 } },
    { backup: { retention: 7.5 } },
    { backup: { folder: 123 } },
  ]) {
    assert.throws(() => normalizeSettings(bad), /Invalid settings data\./)
  }
})

test('isQuietHours handles disabled, same-day, and midnight-crossing windows', () => {
  const settings = defaultSettings().notifications

  assert.equal(isQuietHours(settings, localAt(2026, 12, 31, 23, 30)), false)

  const sameDay = { ...settings, quietEnabled: true, quietStart: '13:00', quietEnd: '15:00' }
  assert.equal(isQuietHours(sameDay, localAt(2026, 12, 31, 12, 59)), false)
  assert.equal(isQuietHours(sameDay, localAt(2026, 12, 31, 13, 0)), true)
  assert.equal(isQuietHours(sameDay, localAt(2026, 12, 31, 14, 30)), true)
  assert.equal(isQuietHours(sameDay, localAt(2026, 12, 31, 15, 0)), false)

  const overnight = { ...settings, quietEnabled: true, quietStart: '22:00', quietEnd: '07:00' }
  assert.equal(isQuietHours(overnight, localAt(2026, 12, 31, 21, 59)), false)
  assert.equal(isQuietHours(overnight, localAt(2026, 12, 31, 22, 0)), true)
  assert.equal(isQuietHours(overnight, localAt(2026, 12, 31, 23, 30)), true)
  assert.equal(isQuietHours(overnight, localAt(2027, 1, 1, 2, 0)), true)
  assert.equal(isQuietHours(overnight, localAt(2027, 1, 1, 6, 59)), true)
  assert.equal(isQuietHours(overnight, localAt(2027, 1, 1, 7, 0)), false)

  const zeroLength = { ...settings, quietEnabled: true, quietStart: '09:00', quietEnd: '09:00' }
  assert.equal(isQuietHours(zeroLength, localAt(2026, 12, 31, 9, 0)), false)
})

test('isBackupDue evaluates manual, daily, and weekly Mon-Sun schedules', () => {
  const base: AppSettings['backup'] = { folder: '', schedule: 'manual', retention: 7 }
  const now = localAt(2026, 12, 31, 14, 0) // Thursday

  assert.equal(isBackupDue(base, now), false)
  assert.equal(isBackupDue({ ...base, schedule: 'daily' }, now), true)
  assert.equal(
    isBackupDue({ ...base, schedule: 'daily', lastBackupAt: 'invalid-timestamp' }, now),
    true,
  )
  assert.equal(
    isBackupDue(
      { ...base, schedule: 'daily', lastBackupAt: localAt(2026, 12, 31, 1, 0).toISOString() },
      now,
    ),
    false,
  )
  assert.equal(
    isBackupDue(
      { ...base, schedule: 'daily', lastBackupAt: localAt(2026, 12, 30, 23, 55).toISOString() },
      now,
    ),
    true,
  )

  // Monday 2026-12-28 to Sunday 2027-01-03 is one Mon-Sun week
  assert.equal(isBackupDue({ ...base, schedule: 'weekly' }, now), true)
  assert.equal(
    isBackupDue(
      { ...base, schedule: 'weekly', lastBackupAt: localAt(2026, 12, 28, 9, 0).toISOString() },
      localAt(2027, 1, 3, 20, 0),
    ),
    false,
  )
  assert.equal(
    isBackupDue(
      { ...base, schedule: 'weekly', lastBackupAt: localAt(2026, 12, 27, 23, 0).toISOString() },
      localAt(2026, 12, 28, 8, 0),
    ),
    true,
  )
  assert.equal(
    isBackupDue(
      { ...base, schedule: 'weekly', lastBackupAt: localAt(2027, 1, 5, 8, 0).toISOString() },
      now,
    ),
    false,
  )
})

test('evaluateReminders produces all 7 scheduled types, respects toggles/quiet hours, and deduplicates', () => {
  const now = localAt(2026, 12, 31, 10, 0)
  const today = localDate(now)

  const dueTask = createTask('Submit thesis draft')
  dueTask.due = today

  const overdueTask = createTask('Pay lab fee')
  overdueTask.due = '2026-12-29'

  const completedDue = createTask('Done task')
  completedDue.due = today
  completedDue.status = 'Completed'

  const trashedDue = createTask('Trashed task')
  trashedDue.due = today
  trashedDue.deletedAt = Date.now()

  const followUpTask = createTask('Waiting on advisor')
  followUpTask.status = 'Waiting'
  followUpTask.followUp = '2026-12-30'

  const activeProject = createProject('Active Research')
  const activeProjectTask = createTask('Read papers')
  activeProjectTask.projectId = activeProject.id
  activeProjectTask.lastWorked = localAt(2026, 12, 29, 15, 0).toISOString()

  const sessionActiveProject = createProject('Session Active Project')
  const inactiveProject = createProject('Stale Thesis')
  const staleTask = createTask('Old draft')
  staleTask.projectId = inactiveProject.id
  staleTask.lastWorked = localAt(2026, 12, 20, 12, 0).toISOString()

  const completedProject = createProject('Finished Project')
  completedProject.status = 'Completed'

  const completedTaskProject = createProject('Recently Completed Task Project')
  const completedRecentTask = createTask('Wrapped up deliverable')
  completedRecentTask.projectId = completedTaskProject.id
  completedRecentTask.status = 'Completed'
  completedRecentTask.completedAt = localAt(2026, 12, 29, 9, 0).toISOString()

  const completedWorkedProject = createProject('Completed LastWorked Project')
  const completedWorkedTask = createTask('Finished milestone')
  completedWorkedTask.projectId = completedWorkedProject.id
  completedWorkedTask.status = 'Completed'
  completedWorkedTask.lastWorked = localAt(2026, 12, 28, 16, 0).toISOString()

  const deletedCompletedProject = createProject('Deleted Completed Task Project')
  const deletedCompletedTask = createTask('Trashed done task')
  deletedCompletedTask.projectId = deletedCompletedProject.id
  deletedCompletedTask.status = 'Completed'
  deletedCompletedTask.completedAt = localAt(2026, 12, 30, 12, 0).toISOString()
  deletedCompletedTask.deletedAt = Date.now()

  const lab: LabData = {
    rules: [],
    sessions: [
      {
        id: 'teach-soon',
        course: 'Algorithms',
        group: 'A',
        room: 'Lab 1',
        date: today,
        start: '10:25',
        end: '12:00',
        status: 'Pending',
        paid: false,
      } satisfies LabSession,
      {
        id: 'teach-later',
        course: 'Networks',
        group: 'B',
        room: 'Lab 2',
        date: today,
        start: '13:00',
        end: '15:00',
        status: 'Pending',
        paid: false,
      } satisfies LabSession,
      {
        id: 'attend-ended',
        course: 'Databases',
        group: 'C',
        room: 'Lab 3',
        date: today,
        start: '07:00',
        end: '09:00',
        status: 'Pending',
        paid: false,
      } satisfies LabSession,
      {
        id: 'attend-covered',
        course: 'OS',
        group: 'D',
        room: 'Lab 4',
        date: today,
        start: '07:00',
        end: '09:00',
        status: 'Pending',
        coveredBy: 'Budi',
        paid: false,
      } satisfies LabSession,
    ],
  }

  const sessions: FocusSession[] = [
    {
      id: 'fs-1',
      title: 'Work on session project',
      project: sessionActiveProject.title,
      mode: 'Pomodoro',
      date: '2026-12-28',
      seconds: 1500,
    },
  ]

  const workspace = {
    tasks: [
      dueTask,
      overdueTask,
      completedDue,
      trashedDue,
      followUpTask,
      activeProjectTask,
      staleTask,
      completedRecentTask,
      completedWorkedTask,
      deletedCompletedTask,
    ],
    projects: [
      activeProject,
      sessionActiveProject,
      inactiveProject,
      completedProject,
      completedTaskProject,
      completedWorkedProject,
      deletedCompletedProject,
    ],
    lab,
    sessions,
  }

  const settings = defaultSettings().notifications

  // Master switch off -> empty
  assert.deepEqual(evaluateReminders(workspace, { ...settings, enabled: false }, [], now), [])

  // Quiet hours -> empty
  assert.deepEqual(
    evaluateReminders(
      workspace,
      { ...settings, quietEnabled: true, quietStart: '09:00', quietEnd: '11:00' },
      [],
      now,
    ),
    [],
  )

  const items = evaluateReminders(workspace, settings, [], now)
  const keys = items.map((i) => i.key)

  assert.deepEqual(
    items.map((i) => [i.type, i.key, i.route]),
    [
      ['deadline', `deadline:${dueTask.id}:${today}`, `#tasks/${dueTask.id}`],
      ['overdue', `overdue:${overdueTask.id}:${today}`, `#tasks/${overdueTask.id}`],
      ['teaching', `teaching:teach-soon:${today}`, '#lab'],
      ['attendance', 'attendance:attend-ended', '#lab'],
      ['followUp', `followUp:${followUpTask.id}:2026-12-30`, `#tasks/${followUpTask.id}`],
      ['dailyPlan', `dailyPlan:${today}`, '#today'],
      [
        'inactiveProject',
        `inactiveProject:${inactiveProject.id}:${today}`,
        `#projects/${inactiveProject.id}`,
      ],
      [
        'inactiveProject',
        `inactiveProject:${deletedCompletedProject.id}:${today}`,
        `#projects/${deletedCompletedProject.id}`,
      ],
    ],
  )

  // Deduplicated via seenKeys (catch-up only emits unseen keys)
  const secondPass = evaluateReminders(workspace, settings, keys.slice(0, 4), now)
  assert.deepEqual(
    secondPass.map((i) => i.key),
    keys.slice(4),
  )

  // Per-type toggle disables only that type
  const noDeadline = evaluateReminders(
    workspace,
    { ...settings, types: { ...settings.types, deadline: false } },
    [],
    now,
  )
  assert.equal(
    noDeadline.some((i) => i.type === 'deadline'),
    false,
  )
  assert.equal(noDeadline.length, items.length - 1)

  // pruneSeenReminders keeps newest unique entries up to maxEntries
  assert.deepEqual(pruneSeenReminders(['a', 'b', 'a', 'c', 'd'], 3), ['a', 'c', 'd'])
  assert.equal(pruneSeenReminders(Array.from({ length: 600 }, (_, i) => `k-${i}`)).length, 500)
})

test('collectLocalResources, applyResourceRelink, and removeResourceShortcut handle local shortcuts safely', () => {
  const unicodePath = 'D:\\Kuliah Semester 5\\Catatan & Tugas\\Pertemuan 1 (Revisi).pdf'
  const appPath = 'C:\\Program Files\\My App\\app.exe'
  const folderPath = 'D:\\Kuliah\\Project Docs'

  const t1: Task = createTask('Task One')
  t1.resources = [
    { id: 'r-file', kind: 'File', title: 'Pertemuan 1.pdf', target: unicodePath },
    { id: 'r-url', kind: 'URL', title: 'example.com', target: 'https://example.com' },
  ]
  const trashedTask: Task = createTask('Trashed Task')
  trashedTask.deletedAt = Date.now()
  trashedTask.resources = [{ id: 'r-trash', kind: 'File', title: 'old.txt', target: 'C:\\old.txt' }]

  const p1: Project = createProject('Project One')
  p1.resources = [{ id: 'r-folder', kind: 'Folder', title: 'Project Docs', target: folderPath }]

  const i1: Idea = createIdea('Idea One')
  i1.resources = [{ id: 'r-app', kind: 'Application', title: 'app.exe', target: appPath }]

  const store = { tasks: [t1, trashedTask], projects: [p1], ideas: [i1] }

  const collected = collectLocalResources(store)
  assert.deepEqual(collected, [
    {
      id: 'r-file',
      kind: 'File',
      title: 'Pertemuan 1.pdf',
      target: unicodePath,
      ownerType: 'Task',
      ownerId: t1.id,
      ownerTitle: 'Task One',
      route: `#tasks/${t1.id}`,
    },
    {
      id: 'r-folder',
      kind: 'Folder',
      title: 'Project Docs',
      target: folderPath,
      ownerType: 'Project',
      ownerId: p1.id,
      ownerTitle: 'Project One',
      route: `#projects/${p1.id}`,
    },
    {
      id: 'r-app',
      kind: 'Application',
      title: 'app.exe',
      target: appPath,
      ownerType: 'Idea',
      ownerId: i1.id,
      ownerTitle: 'Idea One',
      route: '#ideas',
    },
  ])

  const relinkedPath = 'E:\\Moved Archive\\Pertemuan 1 (Final) — Salinan.pdf'
  assert.equal(applyResourceRelink(store, 'Task', t1.id, 'r-file', relinkedPath), true)
  assert.equal(t1.resources[0].target, relinkedPath)
  assert.equal(t1.resources[0].title, 'Pertemuan 1 (Final) — Salinan.pdf')
  assert.equal(t1.resources[1].target, 'https://example.com')

  assert.equal(applyResourceRelink(store, 'Task', t1.id, 'r-url', 'C:\\nope.txt'), false)
  assert.equal(applyResourceRelink(store, 'Task', trashedTask.id, 'r-trash', 'C:\\new.txt'), false)

  assert.equal(removeResourceShortcut(store, 'Project', p1.id, 'r-folder'), true)
  assert.equal(p1.resources.length, 0)
  assert.equal(removeResourceShortcut(store, 'Project', p1.id, 'r-folder'), false)
  assert.equal(i1.resources.length, 1)
})

test('canPlayFocusSound checks preset, master switch, focus toggle, sound toggle, and quiet hours', () => {
  const base = defaultSettings().notifications
  const daytime = localAt(2026, 12, 31, 10, 0)
  const quietNow = localAt(2026, 12, 31, 23, 0)

  assert.equal(canPlayFocusSound(true, base, daytime), true)
  assert.equal(canPlayFocusSound(false, base, daytime), false)
  assert.equal(canPlayFocusSound(true, { ...base, enabled: false }, daytime), false)
  assert.equal(canPlayFocusSound(true, { ...base, sound: false }, daytime), false)
  assert.equal(
    canPlayFocusSound(true, { ...base, types: { ...base.types, focus: false } }, daytime),
    false,
  )

  const quiet = { ...base, quietEnabled: true, quietStart: '22:00', quietEnd: '07:00' }
  assert.equal(canPlayFocusSound(true, quiet, quietNow), false)
  assert.equal(canPlayFocusSound(true, quiet, daytime), true)
})
