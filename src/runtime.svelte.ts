import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { db, persist, replaceWorkspace } from './state.svelte'
import { exitApplication, flush, minimizeToTray } from './database'
import {
  advance,
  toggle,
  createTimer,
  resolveIdle,
  recover,
  continueTimer,
  displayTime,
  type Mode,
  type Preset,
  type Sample,
} from './focus'
import { snapshotSession, finishTask } from './session'
import { startWorking } from './tasks'
import {
  canPlayFocusSound,
  evaluateReminders,
  isBackupDue,
  pruneSeenReminders,
  startupModes,
  type ReminderItem,
  type StartupMode,
} from './settings'

export const controls = $state({
  finish: false,
  message: '',
  reminders: [] as ReminderItem[],
  backupError: '',
  askClose: false,
})
let previous = ''
let lastSave = 0
let sequence = Promise.resolve()
let polling = false
let backgroundRunning = false
let restoring = false
let restoreGeneration = 0

async function reveal() {
  await invoke('show_main')
  if (location.hash.split('/')[0] === '#focus') return
  const dialog = document.querySelector('dialog[open]')
  if (dialog) {
    dialog.addEventListener('close', () => void reveal(), { once: true })
    return
  }
  location.hash = 'focus'
}

async function publish() {
  const a = db.focus.active
  const info = {
    title: a?.title ?? 'NextUp',
    time: a ? displayTime(a.timer) : '00:00:00',
    running: a?.timer.running ?? false,
    active: !!a,
    review: !!(a?.timer.finished || a?.timer.idlePending || controls.finish),
    phase: a?.timer.phase,
    top: db.focus.top,
  }
  const key = JSON.stringify(info)
  if (key !== previous) {
    await invoke('publish_timer', { info })
    previous = key
  }
}

function update(action?: (sample: Sample) => void) {
  if (restoring) return sequence
  sequence = sequence
    .then(async () => {
      if (restoring) return
      const sample = await invoke<Sample>('clock_sample')
      const t = db.focus.active?.timer
      let changed = false
      if (t) {
        const { running, phase, rounds, finished, idlePending } = t
        advance(t, sample, db.focus.idleMinutes)
        const boundary = t.phase !== phase || rounds !== t.rounds || (!finished && t.finished)
        changed = boundary || running !== t.running || !!idlePending !== !!t.idlePending
        if (boundary && canPlayFocusSound(t.preset.sound, db.settings.notifications))
          void invoke('timer_sound')
        if (running && !t.running && !t.finished && !t.idlePending)
          controls.message = 'Timer paused after sleep. Resume when ready.'
        if (changed && (t.finished || t.idlePending)) void reveal()
      }
      if (action) action(sample)
      if (action || changed || ((t?.running || t?.trackingIdle) && sample[0] - lastSave >= 15000)) {
        persist()
        lastSave = sample[0]
      }
      await publish()
    })
    .catch((e) => {
      controls.message = String(e)
    })
  return sequence
}

export function startFocus(o: {
  mode: Mode
  minutes: number
  preset: Preset
  title: string
  taskId?: string
  categoryId?: string
}) {
  return update((sample) => {
    if (db.focus.active) return
    const task = db.tasks.find((t) => t.id === o.taskId)
    const session = snapshotSession(db, o.mode, o.title, o.taskId, o.categoryId)
    const timer = createTimer(o.mode, o.minutes, o.preset, sample)
    if (task) startWorking(task)
    db.focus.mode = o.mode
    db.focus.active = { ...session, timer }
    controls.message = ''
  })
}
export function toggleFocus() {
  return update((s) => {
    const timer = db.focus.active?.timer
    if (!timer) return
    if (timer.idlePending || timer.finished || controls.finish) {
      void reveal()
      return
    }
    toggle(timer, s)
    controls.message = ''
  })
}
export function decideIdle(keep: boolean) {
  return update((s) => {
    if (db.focus.active) resolveIdle(db.focus.active.timer, keep, s)
  })
}
export function proceed(action: 'extend' | 'restart' | 'break' | 'next') {
  return update((s) => {
    if (db.focus.active) continueTimer(db.focus.active.timer, s, action)
  })
}
export async function showWidget() {
  await publish()
  await invoke('show_widget', { top: db.focus.top })
}
export function requestFinish() {
  return update((s) => {
    const t = db.focus.active?.timer
    if (!t) return
    if (t.running) toggle(t, s)
    if (!t.idlePending) controls.finish = true
    void reveal()
  })
}
export function finishFocus(note: string, next: string, complete: boolean) {
  return update(() => {
    if (!db.focus.active || db.focus.active.timer.idlePending) return
    const { timer, ...entry } = db.focus.active
    entry.seconds = Math.floor(timer.elapsed / 1000)
    if (entry.seconds > 0) db.sessions.unshift(entry)
    finishTask(
      db.tasks.find((t) => t.id === entry.taskId),
      note,
      next,
      complete,
    )
    db.focus.active = undefined
    controls.finish = false
    controls.message = 'Session finished.'
  })
}
export function discardFocus() {
  return update(() => {
    db.focus.active = undefined
    controls.finish = false
    controls.message = 'Session discarded.'
  })
}
export function checkpoint() {
  return update(() => {})
}

export function dismissReminders() {
  controls.reminders = []
}

export function clearBackupError() {
  controls.backupError = ''
}

export function runReminderCheck(now = new Date()) {
  const fresh = evaluateReminders(db, db.settings.notifications, db.reminders, now)
  if (!fresh.length) return
  const existing = new Set(controls.reminders.map((item) => item.key))
  controls.reminders = [...fresh.filter((item) => !existing.has(item.key)), ...controls.reminders]
  db.reminders = pruneSeenReminders([...db.reminders, ...fresh.map((item) => item.key)])
  persist()
  if (db.settings.notifications.sound) void invoke('timer_sound')
}

export async function runScheduledBackupIfDue(now = new Date()) {
  if (restoring || !isBackupDue(db.settings.backup, now)) return
  const gen = restoreGeneration
  try {
    const result = await invoke<{ path: string; created_at: string; pruned: number }>(
      'create_backup',
      {
        folder: db.settings.backup.folder,
        scheduled: true,
        retention: db.settings.backup.retention,
      },
    )
    if (restoring || gen !== restoreGeneration) return
    db.settings.backup.lastBackupAt = result.created_at
    controls.backupError = ''
    persist()
  } catch (error) {
    if (restoring || gen !== restoreGeneration) return
    controls.backupError = `Scheduled backup failed: ${String(error)}`
  }
}

export async function runRestore(path: string): Promise<{ safetyBackupPath: string | null }> {
  if (restoring) throw new Error('A restore is already in progress.')
  await checkpoint()
  if (restoring) throw new Error('A restore is already in progress.')
  restoring = true
  restoreGeneration++
  try {
    try {
      await flush()
    } catch {
      throw new Error('Could not save pending changes before restore.')
    }
    const res = await invoke<{
      revision: number
      safety_backup_path: string | null
      data: string
    }>('restore_backup', { path })
    const parsed: unknown = JSON.parse(res.data)
    replaceWorkspace(parsed, res.revision)
    try {
      await invoke('set_startup_mode', { mode: db.settings.startup })
    } catch {
      // Keep restored preference and allow manual retry in Settings.
    }
    controls.finish = false
    controls.reminders = []
    controls.backupError = ''
    if (db.focus.active) {
      recover(db.focus.active.timer, await invoke<Sample>('clock_sample'))
      controls.message = db.focus.active.timer.finished
        ? 'A restored session had finished before backup. Continue or save your session.'
        : 'A restored session was paused. Resume or finish using the saved time.'
    } else {
      controls.message = ''
    }
    lastSave = 0
    previous = ''
    await publish()
    runReminderCheck()
    return { safetyBackupPath: res.safety_backup_path }
  } finally {
    restoring = false
  }
}

export async function chooseCloseAction(choice: 'tray' | 'exit' | 'cancel') {
  controls.askClose = false
  if (choice === 'tray') await minimizeToTray(checkpoint)
  else if (choice === 'exit') await exitApplication(checkpoint)
}

export async function initializeBackgroundJobs() {
  try {
    const osStartup = await invoke<string>('get_startup_mode')
    if (startupModes.includes(osStartup as StartupMode)) {
      db.settings.startup = osStartup as StartupMode
    }
  } catch {
    // Keep persisted preference if OS startup query is unavailable.
  }
  await runScheduledBackupIfDue()
  runReminderCheck()
  setInterval(async () => {
    if (restoring || backgroundRunning) return
    backgroundRunning = true
    try {
      runReminderCheck()
      await runScheduledBackupIfDue()
    } finally {
      backgroundRunning = false
    }
  }, 60000)
}

export async function initializeTimer() {
  if (db.focus.active) {
    recover(db.focus.active.timer, await invoke<Sample>('clock_sample'))
    controls.message = db.focus.active.timer.finished
      ? 'A previous session finished before closing. Continue or save your session.'
      : 'A previous session was interrupted. Resume or finish using the saved time.'
    location.hash = 'focus'
  }
  await listen<string>('timer-action', async ({ payload }) => {
    if (payload === 'exit') await exitApplication(checkpoint)
    else if (payload === 'widget') await showWidget()
    else if (!db.focus.active) await reveal()
    else if (payload === 'finish') await requestFinish()
    else if (payload === 'toggle') await toggleFocus()
  })
  await publish()
  setInterval(async () => {
    if (restoring || !db.focus.active || polling) return
    polling = true
    try {
      await update()
    } finally {
      polling = false
    }
  }, 500)
}
