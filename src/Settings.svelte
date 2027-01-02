<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { onDestroy, onMount } from 'svelte'
  import { db } from './state.svelte'
  import {
    applyResourceRelink,
    collectLocalResources,
    isValidClock,
    removeResourceShortcut,
    startupModes,
    type AppSettings,
    type BackupSchedule,
    type CloseBehavior,
    type ReminderItem,
    type ReminderType,
    type ResourceRef,
    type StartupMode,
  } from './settings'
  import './settings.css'

  interface BackupEntry {
    path: string
    name: string
    kind: string
    created_at: string
    size_bytes: number
    valid: boolean
  }

  let {
    settings,
    reminders = [],
    onPersist,
    onRestore,
    onDismissReminders,
    onBackupDone,
  }: {
    settings: AppSettings
    reminders?: ReminderItem[]
    onPersist: () => void
    onRestore: (path: string) => Promise<{ safetyBackupPath: string | null }>
    onDismissReminders?: () => void
    onBackupDone?: () => void
  } = $props()

  const reminderLabels: Array<{ type: ReminderType; label: string }> = [
    { type: 'deadline', label: 'Deadlines' },
    { type: 'overdue', label: 'Overdue tasks' },
    { type: 'teaching', label: 'Lab teaching schedule' },
    { type: 'attendance', label: 'Pending lab attendance' },
    { type: 'followUp', label: 'Waiting / On Hold follow-ups' },
    { type: 'focus', label: 'Focus & break completion' },
    { type: 'dailyPlan', label: 'Daily planning' },
    { type: 'inactiveProject', label: 'Inactive projects' },
  ]

  let destroyed = false
  onDestroy(() => {
    destroyed = true
  })

  let startupBusy = $state(false)
  let startupError = $state('')
  let startupStatus = $state('')

  let notificationError = $state('')

  let defaultBackupDir = $state('')
  let effectiveFolder = $derived(settings.backup.folder || defaultBackupDir)
  let backups = $state<BackupEntry[]>([])
  let backupBusy = $state(false)
  let backupError = $state('')
  let backupStatus = $state('')

  let restoreDialog: HTMLDialogElement
  let pendingRestore = $state<{ path: string; label: string } | null>(null)

  let scanning = $state(false)
  let scannedOnce = $state(false)
  let missingResources = $state<ResourceRef[]>([])
  let resourceBusy = $state(false)
  let resourceError = $state('')
  let resourceStatus = $state('')

  function resourceKey(item: ResourceRef): string {
    return `${item.ownerType}:${item.ownerId}:${item.id}`
  }

  function formatTimestamp(value?: string, emptyLabel = 'Never'): string {
    if (!value) return emptyLabel
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return value
    return date.toLocaleString()
  }

  function formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  }

  async function refreshBackups(): Promise<boolean> {
    const folder = effectiveFolder
    if (!folder) {
      if (!destroyed) backups = []
      return true
    }
    try {
      const list = await invoke<BackupEntry[]>('list_backups', { folder })
      if (!destroyed) backups = list
      return true
    } catch (error) {
      if (!destroyed) {
        backups = []
        backupError = String(error)
      }
      return false
    }
  }

  async function scanMissingResources() {
    if (scanning) return
    scanning = true
    resourceError = ''
    try {
      const refs = collectLocalResources({
        tasks: db.tasks,
        projects: db.projects,
        ideas: db.ideas,
      })
      if (!refs.length) {
        if (!destroyed) {
          missingResources = []
          scannedOnce = true
          resourceStatus = 'No local file, folder, or application shortcuts to check.'
        }
        return
      }
      const missingIds = await invoke<string[]>('check_missing_resources', {
        items: refs.map((item) => ({
          id: resourceKey(item),
          kind: item.kind,
          target: item.target,
        })),
      })
      if (destroyed) return
      const missingSet = new Set(missingIds)
      missingResources = refs.filter((item) => missingSet.has(resourceKey(item)))
      scannedOnce = true
      resourceStatus =
        missingResources.length === 0
          ? 'All local resource shortcuts are intact.'
          : `Found ${missingResources.length} missing resource shortcut(s).`
    } catch (error) {
      if (!destroyed) resourceError = String(error)
    } finally {
      if (!destroyed) scanning = false
    }
  }

  onMount(async () => {
    try {
      const [dir, osStartup] = await Promise.all([
        invoke<string>('default_backup_dir'),
        invoke<string>('get_startup_mode').catch(() => null),
      ])
      if (destroyed) return
      defaultBackupDir = dir
      if (osStartup && startupModes.includes(osStartup as StartupMode)) {
        settings.startup = osStartup as StartupMode
      }
      await refreshBackups()
    } catch (error) {
      if (!destroyed) backupError = String(error)
    }
  })

  async function changeStartupMode(event: Event) {
    const select = event.currentTarget as HTMLSelectElement
    const nextMode = select.value as StartupMode
    const previousMode = settings.startup
    startupBusy = true
    startupError = ''
    startupStatus = ''
    try {
      const applied = await invoke<string>('set_startup_mode', { mode: nextMode })
      if (destroyed) return
      const resolved = startupModes.includes(applied as StartupMode)
        ? (applied as StartupMode)
        : nextMode
      settings.startup = resolved
      onPersist()
      startupStatus = 'Startup preference updated.'
    } catch (error) {
      if (!destroyed) {
        settings.startup = previousMode
        select.value = previousMode
        startupError = `Could not update Windows startup setting: ${String(error)}`
      }
    } finally {
      if (!destroyed) startupBusy = false
    }
  }

  function changeCloseBehavior(event: Event) {
    const select = event.currentTarget as HTMLSelectElement
    settings.close = select.value as CloseBehavior
    onPersist()
  }

  function updateClockField(field: 'quietStart' | 'quietEnd' | 'dailyPlanTime', event: Event) {
    const input = event.currentTarget as HTMLInputElement
    const value = input.value
    if (!isValidClock(value)) {
      notificationError = 'Enter a valid 24-hour time (HH:MM).'
      input.value = settings.notifications[field]
      return
    }
    notificationError = ''
    settings.notifications[field] = value
    onPersist()
  }

  function updateIntField(
    field: 'teachingLeadMinutes' | 'inactiveDays',
    min: number,
    max: number,
    event: Event,
  ) {
    const input = event.currentTarget as HTMLInputElement
    const value = input.valueAsNumber
    if (!Number.isInteger(value) || value < min || value > max) {
      notificationError = `Enter a whole number between ${min} and ${max}.`
      input.value = String(settings.notifications[field])
      return
    }
    notificationError = ''
    settings.notifications[field] = value
    onPersist()
  }

  async function chooseBackupFolder() {
    backupError = ''
    backupStatus = ''
    try {
      const folder = await invoke<string | null>('pick_backup_folder')
      if (!folder || destroyed) return
      settings.backup.folder = folder
      onPersist()
      await refreshBackups()
    } catch (error) {
      if (!destroyed) backupError = String(error)
    }
  }

  async function useDefaultBackupFolder() {
    backupError = ''
    backupStatus = ''
    settings.backup.folder = ''
    onPersist()
    await refreshBackups()
  }

  function updateRetention(event: Event) {
    const input = event.currentTarget as HTMLInputElement
    const value = input.valueAsNumber
    if (!Number.isInteger(value) || value < 1 || value > 100) {
      backupError = 'Retention must be a whole number between 1 and 100.'
      input.value = String(settings.backup.retention)
      return
    }
    backupError = ''
    settings.backup.retention = value
    onPersist()
  }

  async function runManualBackup() {
    if (backupBusy) return
    const folder = effectiveFolder
    if (!folder) {
      backupError = 'Backup folder is not available yet.'
      return
    }
    backupBusy = true
    backupError = ''
    backupStatus = ''
    try {
      const result = await invoke<{ path: string; created_at: string; pruned: number }>(
        'create_backup',
        {
          folder,
          scheduled: false,
          retention: settings.backup.retention,
        },
      )
      if (destroyed) return
      settings.backup.lastBackupAt = result.created_at
      onPersist()
      onBackupDone?.()
      await refreshBackups()
      backupStatus =
        result.pruned > 0
          ? `Backup created (${result.pruned} old copy pruned).`
          : 'Backup created successfully.'
    } catch (error) {
      if (!destroyed) backupError = String(error)
    } finally {
      if (!destroyed) backupBusy = false
    }
  }

  function openRestoreConfirmation(path: string, label: string) {
    pendingRestore = { path, label }
    restoreDialog.showModal()
  }

  async function pickRestoreFile() {
    backupError = ''
    backupStatus = ''
    try {
      const path = await invoke<string | null>('pick_backup_file')
      if (!path || destroyed) return
      const name = path.split(/[\\/]/).pop() || path
      openRestoreConfirmation(path, name)
    } catch (error) {
      if (!destroyed) backupError = String(error)
    }
  }

  async function confirmRestore() {
    const target = pendingRestore
    pendingRestore = null
    restoreDialog.close()
    if (!target) return

    backupBusy = true
    backupError = ''
    backupStatus = ''
    try {
      const { safetyBackupPath } = await onRestore(target.path)
      if (destroyed) return
      const refreshed = await refreshBackups()
      await scanMissingResources()
      if (destroyed) return
      if (refreshed) {
        backupStatus = safetyBackupPath
          ? `Workspace restored. Safety backup saved to ${safetyBackupPath}.`
          : 'Workspace restored successfully.'
      } else {
        backupStatus = safetyBackupPath
          ? `Workspace restored (safety backup saved to ${safetyBackupPath}), but the backup list could not be refreshed.`
          : 'Workspace restored, but the backup list could not be refreshed.'
      }
    } catch (error) {
      if (!destroyed) backupError = `Could not restore backup: ${String(error)}`
    } finally {
      if (!destroyed) backupBusy = false
    }
  }

  async function relinkItem(item: ResourceRef) {
    if (resourceBusy || scanning) return
    resourceBusy = true
    resourceError = ''
    resourceStatus = ''
    try {
      const target = await invoke<string | null>('pick_resource', { kind: item.kind })
      if (!target || destroyed) return
      if (!applyResourceRelink(db, item.ownerType, item.ownerId, item.id, target)) {
        resourceError = 'That shortcut is no longer available.'
        return
      }
      onPersist()
      await scanMissingResources()
      if (!destroyed) resourceStatus = `Relinked "${item.title}" without modifying original files.`
    } catch (error) {
      if (!destroyed) resourceError = String(error)
    } finally {
      if (!destroyed) resourceBusy = false
    }
  }

  async function removeItemShortcut(item: ResourceRef) {
    if (resourceBusy || scanning) return
    resourceBusy = true
    resourceError = ''
    resourceStatus = ''
    try {
      if (!removeResourceShortcut(db, item.ownerType, item.ownerId, item.id)) {
        resourceError = 'That shortcut is no longer available.'
        return
      }
      onPersist()
      await scanMissingResources()
      if (!destroyed) {
        resourceStatus = `Removed shortcut "${item.title}". Original files on disk were not touched.`
      }
    } catch (error) {
      if (!destroyed) resourceError = String(error)
    } finally {
      if (!destroyed) resourceBusy = false
    }
  }
</script>

<div class="settings-layout">
  <div class="settings-column">
    <section class="panel settings-section" aria-labelledby="settings-startup-heading">
      <h2 id="settings-startup-heading">Startup &amp; Window Behavior</h2>
      <div class="settings-grid">
        <label class="settings-field">
          When Windows starts
          <select
            aria-label="Startup behavior"
            disabled={startupBusy}
            value={settings.startup}
            onchange={changeStartupMode}
          >
            <option value="dashboard">Open Dashboard</option>
            <option value="tray">Start in System Tray</option>
            <option value="manual">Manual Launch</option>
          </select>
        </label>

        <label class="settings-field">
          When closing the main window
          <select
            aria-label="Close button behavior"
            value={settings.close}
            onchange={changeCloseBehavior}
          >
            <option value="tray">Minimize to System Tray</option>
            <option value="exit">Exit Application</option>
            <option value="ask">Ask Every Time</option>
          </select>
        </label>
      </div>

      <p class="settings-note">
        Choosing <strong>Minimize to System Tray</strong> keeps NextUp running in the background for
        reminders and scheduled backups. Choosing <strong>Exit Application</strong> stops reminders and
        scheduled backups until you launch NextUp again.
      </p>

      {#if startupError}<p class="settings-error" role="alert">{startupError}</p>{/if}
      {#if startupStatus}<p class="settings-status" role="status">{startupStatus}</p>{/if}
    </section>

    <section class="panel settings-section" aria-labelledby="settings-backup-heading">
      <div class="settings-section-head">
        <h2 id="settings-backup-heading">Backup &amp; Recovery</h2>
        <div class="actions">
          <button type="button" disabled={backupBusy} onclick={pickRestoreFile}>
            Restore from File...
          </button>
          <button type="button" class="primary" disabled={backupBusy} onclick={runManualBackup}>
            Back Up Now
          </button>
        </div>
      </div>

      <div class="settings-box">
        <div class="settings-item-meta">
          <span class="settings-badge">
            {settings.backup.folder ? 'Custom folder' : 'Default folder'}
          </span>
          <span>Last backup: {formatTimestamp(settings.backup.lastBackupAt)}</span>
        </div>
        <div class="settings-path">{effectiveFolder || 'Loading backup folder...'}</div>
        <div class="actions">
          <button type="button" disabled={backupBusy} onclick={chooseBackupFolder}>
            Choose Folder
          </button>
          <button
            type="button"
            disabled={backupBusy || !settings.backup.folder}
            onclick={useDefaultBackupFolder}
          >
            Use Default
          </button>
        </div>
      </div>

      <div class="settings-grid">
        <label class="settings-field">
          Automatic backup schedule
          <select
            aria-label="Automatic backup schedule"
            value={settings.backup.schedule}
            onchange={(e) => {
              settings.backup.schedule = e.currentTarget.value as BackupSchedule
              onPersist()
            }}
          >
            <option value="manual">Manual only</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
          </select>
        </label>

        <label class="settings-field">
          Retention (copies to keep)
          <input
            type="number"
            min="1"
            max="100"
            step="1"
            value={settings.backup.retention}
            onchange={updateRetention}
          />
        </label>
      </div>

      <p class="settings-note">
        Backups store workspace data and resource shortcuts only. Original files and folders are
        never copied.
      </p>

      {#if backupError}<p class="settings-error" role="alert">{backupError}</p>{/if}
      {#if backupStatus}<p class="settings-status" role="status">{backupStatus}</p>{/if}

      <div class="settings-list" aria-label="Recent backups">
        <h3>Recent backups ({backups.length})</h3>
        {#if backups.length === 0}
          <p class="settings-item-meta">No backup files found in this folder yet.</p>
        {:else}
          {#each backups as entry (entry.path)}
            <div class="settings-item">
              <div class="settings-item-info">
                <strong>{entry.name}</strong>
                <div class="settings-item-meta">
                  <span class="settings-badge">{entry.kind}</span>
                  {#if !entry.valid}
                    <span class="settings-badge danger">Damaged</span>
                  {/if}
                  <span>{formatTimestamp(entry.created_at, 'Unknown date')}</span>
                  <span>{formatBytes(entry.size_bytes)}</span>
                </div>
              </div>
              {#if entry.valid}
                <button
                  type="button"
                  disabled={backupBusy}
                  onclick={() => openRestoreConfirmation(entry.path, entry.name)}
                >
                  Restore
                </button>
              {/if}
            </div>
          {/each}
        {/if}
      </div>
    </section>
  </div>

  <div class="settings-column">
    <section class="panel settings-section" aria-labelledby="settings-notifications-heading">
      <div class="settings-section-head">
        <h2 id="settings-notifications-heading">Notifications &amp; Reminders</h2>
        {#if reminders.length > 0 && onDismissReminders}
          <button type="button" onclick={() => onDismissReminders?.()}>Dismiss All</button>
        {/if}
      </div>

      {#if reminders.length > 0}
        <div class="settings-box" role="region" aria-label="Active reminders">
          <strong>Active &amp; Catch-up Reminders ({reminders.length})</strong>
          <div class="settings-list">
            {#each reminders as item (item.key)}
              <div class="settings-item">
                <div class="settings-item-info">
                  <strong>{item.title}</strong>
                  <span class="settings-item-meta">{item.detail}</span>
                </div>
                <a class="outline" href={item.route}>Open</a>
              </div>
            {/each}
          </div>
        </div>
      {/if}

      <div class="settings-grid">
        <label class="settings-toggle">
          <input
            type="checkbox"
            checked={settings.notifications.enabled}
            onchange={(e) => {
              settings.notifications.enabled = e.currentTarget.checked
              onPersist()
            }}
          />
          Enable Windows notifications &amp; reminders
        </label>

        <label class="settings-toggle">
          <input
            type="checkbox"
            checked={settings.notifications.sound}
            onchange={(e) => {
              settings.notifications.sound = e.currentTarget.checked
              onPersist()
            }}
          />
          Notification sound
        </label>

        <label class="settings-toggle">
          <input
            type="checkbox"
            checked={settings.notifications.quietEnabled}
            onchange={(e) => {
              settings.notifications.quietEnabled = e.currentTarget.checked
              onPersist()
            }}
          />
          Quiet hours (mute notifications)
        </label>
      </div>

      <div class="settings-grid">
        <label class="settings-field">
          Quiet hours start
          <input
            type="time"
            disabled={!settings.notifications.quietEnabled}
            value={settings.notifications.quietStart}
            onchange={(e) => updateClockField('quietStart', e)}
          />
        </label>

        <label class="settings-field">
          Quiet hours end
          <input
            type="time"
            disabled={!settings.notifications.quietEnabled}
            value={settings.notifications.quietEnd}
            onchange={(e) => updateClockField('quietEnd', e)}
          />
        </label>

        <label class="settings-field">
          Lab teaching lead time (minutes)
          <input
            type="number"
            min="5"
            max="180"
            step="1"
            value={settings.notifications.teachingLeadMinutes}
            onchange={(e) => updateIntField('teachingLeadMinutes', 5, 180, e)}
          />
        </label>

        <label class="settings-field">
          Daily planning time
          <input
            type="time"
            value={settings.notifications.dailyPlanTime}
            onchange={(e) => updateClockField('dailyPlanTime', e)}
          />
        </label>

        <label class="settings-field">
          Inactive project threshold (days)
          <input
            type="number"
            min="1"
            max="90"
            step="1"
            value={settings.notifications.inactiveDays}
            onchange={(e) => updateIntField('inactiveDays', 1, 90, e)}
          />
        </label>
      </div>

      <div class="settings-types" role="group" aria-label="Reminder categories">
        {#each reminderLabels as item (item.type)}
          <label class="settings-toggle">
            <input
              type="checkbox"
              checked={settings.notifications.types[item.type]}
              onchange={(e) => {
                settings.notifications.types[item.type] = e.currentTarget.checked
                onPersist()
              }}
            />
            {item.label}
          </label>
        {/each}
      </div>

      {#if notificationError}<p class="settings-error" role="alert">{notificationError}</p>{/if}
    </section>

    <section class="panel settings-section" aria-labelledby="settings-resources-heading">
      <div class="settings-section-head">
        <h2 id="settings-resources-heading">Resource Integrity &amp; Relink</h2>
        <button
          type="button"
          disabled={scanning || resourceBusy}
          onclick={() => void scanMissingResources()}
        >
          {scanning ? 'Scanning...' : 'Scan Missing Resources'}
        </button>
      </div>

      <p class="settings-note">
        Check whether local file, folder, and application shortcuts still exist on disk—especially
        after restoring a backup or moving folders. Relinking or removing a shortcut never alters
        your original files.
      </p>

      {#if resourceError}<p class="settings-error" role="alert">{resourceError}</p>{/if}
      {#if resourceStatus}<p class="settings-status" role="status">{resourceStatus}</p>{/if}

      {#if scannedOnce && missingResources.length > 0}
        <div class="settings-list" aria-label="Missing resources">
          {#each missingResources as item (resourceKey(item))}
            <div class="settings-item">
              <div class="settings-item-info">
                <div class="settings-item-meta">
                  <span class="settings-badge">{item.ownerType}</span>
                  <span class="settings-badge">{item.kind}</span>
                  <a class="settings-link" href={item.route}>{item.ownerTitle}</a>
                </div>
                <strong>{item.title}</strong>
                <span class="settings-path">{item.target}</span>
              </div>
              <div class="actions">
                <button
                  type="button"
                  disabled={scanning || resourceBusy}
                  onclick={() => void relinkItem(item)}
                >
                  Relink Resource
                </button>
                <button
                  type="button"
                  disabled={scanning || resourceBusy}
                  onclick={() => void removeItemShortcut(item)}
                >
                  Remove Shortcut
                </button>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </section>
  </div>
</div>

<dialog
  bind:this={restoreDialog}
  class="task-dialog"
  aria-labelledby="restore-dialog-title"
  onclose={() => (pendingRestore = null)}
>
  <div class="task-stack">
    <h2 id="restore-dialog-title">Restore workspace backup?</h2>
    <p>
      Restoring <strong>{pendingRestore?.label}</strong> will replace your current tasks, projects, goals,
      ideas, focus sessions, lab schedule, and settings.
    </p>
    <p class="settings-note">
      A safety backup of your current workspace will be created automatically before replacing any
      data.
    </p>
    <div class="actions">
      <button
        type="button"
        onclick={() => {
          pendingRestore = null
          restoreDialog.close()
        }}
      >
        Cancel
      </button>
      <button type="button" class="primary" onclick={() => void confirmRestore()}>
        Restore Backup
      </button>
    </div>
  </div>
</dialog>
