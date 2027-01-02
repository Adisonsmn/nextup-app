<script lang="ts">
  import { onMount, tick } from 'svelte'
  import Plus from '@lucide/svelte/icons/plus'
  import Trash2 from '@lucide/svelte/icons/trash-2'
  import { db, persist } from './state.svelte'
  import { localDate } from './tasks'
  import {
    createManualEntry,
    formatDuration,
    resolvePeriod,
    summarizeInsights,
    type PeriodPreset,
    type PeriodRange,
  } from './insights'
  import type { FocusSession } from './session'
  import './tasks.css'
  import './insights.css'

  const presets: { id: PeriodPreset; label: string }[] = [
    { id: 'daily', label: 'Daily' },
    { id: 'weekly', label: 'Weekly' },
    { id: 'monthly', label: 'Monthly' },
    { id: 'custom', label: 'Custom' },
  ]

  function defaultCustomStart() {
    const d = new Date()
    d.setDate(d.getDate() - 6)
    return localDate(d)
  }

  let now = $state(new Date())
  onMount(() => {
    const timer = setInterval(() => (now = new Date()), 30000)
    return () => clearInterval(timer)
  })

  let today = $derived(localDate(now))
  let preset = $state<PeriodPreset>('weekly')
  let customStart = $state(defaultCustomStart())
  let customEnd = $state(localDate())

  let periodState = $derived.by<{ range?: PeriodRange; error?: string }>(() => {
    try {
      return { range: resolvePeriod(preset, now, customStart, customEnd) }
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) }
    }
  })

  let activeRange = $derived(periodState.range)
  let inactiveThreshold = $derived(db.settings.notifications.inactiveDays)
  let summary = $derived(
    activeRange ? summarizeInsights(db, activeRange, now, inactiveThreshold) : undefined,
  )

  let activeTasks = $derived(db.tasks.filter((t) => t.deletedAt === undefined))
  let activeCategories = $derived(db.categories.filter((c) => !c.archived))

  let manualDialog: HTMLDialogElement
  let deleteDialog: HTMLDialogElement
  let sessionsHeading: HTMLHeadingElement | undefined = $state()
  let manualTitle = $state('')
  let manualDate = $state('')
  let manualMinutes = $state<number>(30)
  let manualTaskId = $state('')
  let manualCategoryId = $state('')
  let manualError = $state('')
  let pendingDelete = $state<FocusSession>()

  async function openManualDialog() {
    manualTitle = ''
    manualDate = today
    manualMinutes = 30
    manualTaskId = ''
    manualCategoryId = ''
    manualError = ''
    await tick()
    manualDialog.showModal()
  }

  function handleTaskChange(id: string) {
    manualTaskId = id
    if (id && !manualTitle.trim()) {
      const selected = activeTasks.find((t) => t.id === id)
      if (selected) manualTitle = selected.title
    }
  }

  function submitManualEntry(event: SubmitEvent) {
    event.preventDefault()
    manualError = ''
    try {
      const entry = createManualEntry(db, {
        title: manualTitle,
        date: manualDate,
        minutes: Number(manualMinutes),
        taskId: manualTaskId || undefined,
        categoryId: manualCategoryId || undefined,
      })
      db.sessions.unshift(entry)
      persist()
      manualDialog.close()
    } catch (err) {
      manualError = err instanceof Error ? err.message : String(err)
    }
  }

  async function confirmDelete(session: FocusSession) {
    pendingDelete = session
    await tick()
    deleteDialog.showModal()
  }

  async function deleteManualSession() {
    if (!pendingDelete) return
    const targetId = pendingDelete.id
    const idx = db.sessions.findIndex((s) => s.id === targetId && s.mode === 'Manual Entry')
    if (idx >= 0) {
      db.sessions.splice(idx, 1)
      persist()
    }
    deleteDialog.close()
    await tick()
    sessionsHeading?.focus()
  }

  function formatDeltaDuration(delta: number, percentChange: number | null) {
    if (delta === 0) {
      return percentChange === null ? 'No prior baseline' : 'No change vs previous period'
    }
    const sign = delta > 0 ? '+' : '-'
    const absText = formatDuration(Math.abs(delta))
    const pctText =
      percentChange === null ? '' : ` (${percentChange > 0 ? '+' : ''}${percentChange}%)`
    return `${sign}${absText}${pctText} vs previous period`
  }

  function formatDeltaCount(delta: number, noun: string) {
    if (delta === 0) return `Same ${noun} as previous period`
    const sign = delta > 0 ? '+' : ''
    return `${sign}${delta} vs previous period`
  }

  let maxTrendSeconds = $derived(
    summary ? Math.max(0, ...summary.dailyTrend.map((d) => d.seconds)) : 0,
  )
  let maxHourSeconds = $derived(summary ? Math.max(0, ...summary.hourly.map((h) => h.seconds)) : 0)
  let maxWeekdaySeconds = $derived(
    summary ? Math.max(0, ...summary.byDayOfWeek.map((d) => d.seconds)) : 0,
  )
</script>

<div class="insights-stack">
  <section class="panel insights-toolbar" aria-label="Period and manual entry controls">
    <div class="insights-period-controls">
      <div class="segmented insights-periods" role="group" aria-label="Reporting period">
        {#each presets as item (item.id)}
          <button
            type="button"
            aria-pressed={preset === item.id}
            onclick={() => (preset = item.id)}
          >
            {item.label}
          </button>
        {/each}
      </div>

      {#if preset === 'custom'}
        <div class="insights-custom-dates">
          <label class="insights-field">
            From
            <input type="date" bind:value={customStart} />
          </label>
          <label class="insights-field">
            To
            <input type="date" bind:value={customEnd} />
          </label>
        </div>
      {/if}

      {#if activeRange}
        <span class="insights-range-badge">{activeRange.start} – {activeRange.end}</span>
      {/if}
    </div>

    <button type="button" class="primary" onclick={openManualDialog}>
      <Plus size={18} /> Manual Entry
    </button>
  </section>

  {#if periodState.error}
    <p class="panel insights-error" role="alert">{periodState.error}</p>
  {/if}

  {#if summary}
    <div class="insights-kpis">
      <section class="insights-kpi-cell">
        <span class="insights-kpi-label">Total Focus Time</span>
        <strong class="insights-kpi-value">{formatDuration(summary.totalSeconds)}</strong>
        <span
          class={[
            'insights-delta',
            summary.comparison.deltaSeconds > 0
              ? 'up'
              : summary.comparison.deltaSeconds < 0
                ? 'down'
                : 'flat',
          ]}
        >
          {formatDeltaDuration(summary.comparison.deltaSeconds, summary.comparison.percentChange)}
        </span>
      </section>

      <section class="insights-kpi-cell">
        <span class="insights-kpi-label">Tasks Completed</span>
        <strong class="insights-kpi-value">{summary.completedTasks}</strong>
        <span
          class={[
            'insights-delta',
            summary.comparison.deltaCompleted > 0
              ? 'up'
              : summary.comparison.deltaCompleted < 0
                ? 'down'
                : 'flat',
          ]}
        >
          {formatDeltaCount(summary.comparison.deltaCompleted, 'tasks')}
        </span>
      </section>

      <section class="insights-kpi-cell">
        <span class="insights-kpi-label">Focus Sessions</span>
        <strong class="insights-kpi-value">{summary.sessionCount}</strong>
        <span class="insights-kpi-sub">
          Avg {formatDuration(summary.averageSeconds)} · {summary.timerCount} timer / {summary.manualCount}
          manual
        </span>
      </section>

      <section class="insights-kpi-cell">
        <span class="insights-kpi-label">Peak Productivity</span>
        <strong class="insights-kpi-value">
          {summary.mostProductiveDay ? summary.mostProductiveDay.day : 'No data'}
        </strong>
        <span class="insights-kpi-sub">
          {summary.mostProductiveHour
            ? `Best hour: ${summary.mostProductiveHour.label} (${formatDuration(summary.mostProductiveHour.seconds)})`
            : 'No timed sessions with start hour'}
        </span>
      </section>
    </div>

    <section class="panel insights-panel">
      <div class="insights-panel-header">
        <h2>Daily Trend</h2>
        <span>{summary.dailyTrend.length} day(s) in range</span>
      </div>

      {#if summary.sessionCount === 0 && summary.completedTasks === 0}
        <p>No focus sessions or completed tasks recorded for this period.</p>
      {:else}
        <div class="insights-scroll" role="region" aria-label="Daily trend chart">
          <ul class="insights-trend">
            {#each summary.dailyTrend as day (day.date)}
              {const pct = $derived(
                maxTrendSeconds > 0 ? Math.round((day.seconds / maxTrendSeconds) * 100) : 0,
              )}
              <li
                class="insights-trend-item"
                aria-label={`${day.date}: ${formatDuration(day.seconds)}, ${day.sessions} session(s), ${day.completedTasks} task(s) completed`}
                title={`${day.date}: ${formatDuration(day.seconds)} (${day.sessions} sessions, ${day.completedTasks} completed)`}
              >
                <span class="insights-trend-val">
                  {day.seconds > 0 ? formatDuration(day.seconds) : '0m'}
                </span>
                <div class="insights-trend-track" aria-hidden="true">
                  <div
                    class={['insights-trend-fill', { empty: day.seconds === 0 }]}
                    style={`height: ${day.seconds > 0 ? Math.max(8, pct) : 0}%`}
                  ></div>
                </div>
                <span class="insights-trend-label">{day.label}</span>
              </li>
            {/each}
          </ul>
        </div>
      {/if}
    </section>

    <div class="insights-grid">
      <section class="panel insights-panel">
        <div class="insights-panel-header">
          <h2>Time by Category</h2>
          <span>{summary.byCategory.length} group(s)</span>
        </div>
        {#if summary.byCategory.length === 0}
          <p>No focus sessions recorded in this period.</p>
        {:else}
          <ul class="insights-bars">
            {#each summary.byCategory as item (item.name)}
              <li class="insights-bar-row">
                <div class="insights-bar-meta">
                  <strong>{item.name}</strong>
                  <span>
                    {formatDuration(item.seconds)} · {item.percent}% · {item.sessions} session(s)
                  </span>
                </div>
                <div class="insights-bar-track" aria-hidden="true">
                  <div class="insights-bar-fill" style={`width: ${item.percent}%`}></div>
                </div>
              </li>
            {/each}
          </ul>
        {/if}
      </section>

      <section class="panel insights-panel">
        <div class="insights-panel-header">
          <h2>Time by Project</h2>
          <span>{summary.byProject.length} group(s)</span>
        </div>
        {#if summary.byProject.length === 0}
          <p>No focus sessions recorded in this period.</p>
        {:else}
          <ul class="insights-bars">
            {#each summary.byProject as item (item.name)}
              <li class="insights-bar-row">
                <div class="insights-bar-meta">
                  <strong>{item.name}</strong>
                  <span>
                    {formatDuration(item.seconds)} · {item.percent}% · {item.sessions} session(s)
                  </span>
                </div>
                <div class="insights-bar-track" aria-hidden="true">
                  <div class="insights-bar-fill" style={`width: ${item.percent}%`}></div>
                </div>
              </li>
            {/each}
          </ul>
        {/if}
      </section>
    </div>

    <div class="insights-grid">
      <section class="panel insights-panel">
        <div class="insights-panel-header">
          <h2>Hourly Distribution</h2>
          <span>
            {summary.mostProductiveHour
              ? `Peak: ${summary.mostProductiveHour.label}`
              : 'No timed start hours'}
          </span>
        </div>
        {#if summary.excludedFromHours > 0}
          <p class="insights-note">
            {summary.excludedFromHours} manual {summary.excludedFromHours === 1
              ? 'entry'
              : 'entries'} without a start time {summary.excludedFromHours === 1 ? 'is' : 'are'} excluded
            from hourly statistics.
          </p>
        {/if}
        {#if maxHourSeconds === 0}
          <p>No sessions with a start timestamp in this period.</p>
        {:else}
          <div class="insights-scroll" role="region" aria-label="Hourly distribution chart">
            <ul class="insights-hourly">
              {#each summary.hourly as bucket (bucket.hour)}
                {const pct = $derived(
                  maxHourSeconds > 0 ? Math.round((bucket.seconds / maxHourSeconds) * 100) : 0,
                )}
                {const isPeak = $derived(summary.mostProductiveHour?.hour === bucket.hour)}
                <li
                  class={['insights-hour-item', { peak: isPeak }]}
                  aria-label={`${bucket.label}: ${formatDuration(bucket.seconds)}, ${bucket.sessions} session(s)`}
                  title={`${bucket.label}: ${formatDuration(bucket.seconds)} (${bucket.sessions} sessions)`}
                >
                  <div class="insights-hour-track" aria-hidden="true">
                    {#if bucket.seconds > 0}
                      <div class="insights-hour-fill" style={`height: ${Math.max(8, pct)}%`}></div>
                    {/if}
                  </div>
                  <span class="insights-hour-label">{String(bucket.hour).padStart(2, '0')}</span>
                </li>
              {/each}
            </ul>
          </div>
        {/if}
      </section>

      <section class="panel insights-panel">
        <div class="insights-panel-header">
          <h2>Day of Week</h2>
          <span>
            {summary.mostProductiveDay
              ? `Peak: ${summary.mostProductiveDay.day}`
              : 'Includes all sessions'}
          </span>
        </div>
        {#if maxWeekdaySeconds === 0}
          <p>No focus sessions recorded in this period.</p>
        {:else}
          <ul class="insights-bars">
            {#each summary.byDayOfWeek as day (day.day)}
              {const pct = $derived(
                maxWeekdaySeconds > 0 ? Math.round((day.seconds / maxWeekdaySeconds) * 100) : 0,
              )}
              <li class="insights-bar-row">
                <div class="insights-bar-meta">
                  <strong>{day.day}</strong>
                  <span>{formatDuration(day.seconds)} · {day.sessions} session(s)</span>
                </div>
                <div class="insights-bar-track" aria-hidden="true">
                  <div class="insights-bar-fill" style={`width: ${pct}%`}></div>
                </div>
              </li>
            {/each}
          </ul>
        {/if}
      </section>
    </div>

    <div class="insights-grid">
      <section class="panel insights-panel">
        <div class="insights-panel-header">
          <h2>Overdue Tasks</h2>
          <span>{summary.overdueTasks.length} task(s)</span>
        </div>
        {#if summary.overdueTasks.length === 0}
          <p>No overdue tasks.</p>
        {:else}
          <ul class="insights-list">
            {#each summary.overdueTasks as task (task.id)}
              <li>
                <a href={'#tasks/' + task.id}>
                  <div>
                    <strong>{task.title}</strong>
                    <div class="insights-meta">Due {task.due} · {task.priority} priority</div>
                  </div>
                  <span class="insights-late">{task.daysOverdue}d overdue</span>
                </a>
              </li>
            {/each}
          </ul>
        {/if}
      </section>

      <section class="panel insights-panel">
        <div class="insights-panel-header">
          <h2>Inactive Projects</h2>
          <span>{inactiveThreshold}+ days or never worked</span>
        </div>
        {#if summary.staleProjects.length === 0}
          <p>All active projects have recent activity.</p>
        {:else}
          <ul class="insights-list">
            {#each summary.staleProjects as project (project.id)}
              <li>
                <a href={'#projects/' + project.id}>
                  <div>
                    <strong>{project.title}</strong>
                    <div class="insights-meta">
                      {project.lastActive
                        ? `Last active ${project.lastActive}`
                        : 'No recorded activity yet'}
                    </div>
                  </div>
                  <span class="insights-late">
                    {project.daysInactive === null
                      ? 'Never worked'
                      : `${project.daysInactive}d inactive`}
                  </span>
                </a>
              </li>
            {/each}
          </ul>
        {/if}
      </section>
    </div>

    <section class="panel insights-panel">
      <div class="insights-panel-header">
        <h2 tabindex="-1" bind:this={sessionsHeading}>Source Sessions</h2>
        <span>{summary.sessions.length} session(s) in period</span>
      </div>
      {#if summary.sessions.length === 0}
        <p>No focus sessions recorded in this period.</p>
      {:else}
        <div class="insights-sessions-list">
          {#each summary.sessions as session (session.id)}
            <div class="insights-session-row">
              <div class="insights-session-main">
                <strong>{session.title}</strong>
                <div class="insights-session-badges">
                  <span class="insights-badge">{session.mode}</span>
                  <span>{session.date}</span>
                  <span>{session.project || 'No project'}</span>
                  <span>{session.category || 'Uncategorized'}</span>
                </div>
              </div>
              <div class="insights-session-actions">
                <span class="insights-duration">{formatDuration(session.seconds)}</span>
                {#if session.mode === 'Manual Entry'}
                  <button
                    type="button"
                    class="insights-danger"
                    aria-label={`Delete manual entry ${session.title}`}
                    onclick={() => confirmDelete(session)}
                  >
                    <Trash2 size={16} /> Delete
                  </button>
                {/if}
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </section>
  {/if}
</div>

<dialog bind:this={manualDialog} aria-labelledby="manual-entry-title" class="task-dialog">
  <h2 id="manual-entry-title">Log Manual Focus Session</h2>
  <form class="task-stack" onsubmit={submitManualEntry}>
    <label>
      Activity title
      <input type="text" bind:value={manualTitle} placeholder="What did you work on?" required />
    </label>
    <div class="task-grid">
      <label>
        Date
        <input type="date" bind:value={manualDate} required />
      </label>
      <label>
        Duration (minutes)
        <input type="number" min="1" max="1440" step="1" bind:value={manualMinutes} required />
      </label>
    </div>
    <div class="task-grid">
      <label>
        Task (optional)
        <select value={manualTaskId} onchange={(e) => handleTaskChange(e.currentTarget.value)}>
          <option value="">No linked task</option>
          {#each activeTasks as task (task.id)}
            <option value={task.id}>{task.title}</option>
          {/each}
        </select>
      </label>
      <label>
        Category (optional)
        <select bind:value={manualCategoryId}>
          <option value="">Auto / Uncategorized</option>
          {#each activeCategories as cat (cat.id)}
            <option value={cat.id}>{cat.name}</option>
          {/each}
        </select>
      </label>
    </div>
    <p class="insights-meta">
      Project and category names are snapshotted at creation so later changes never alter historical
      insights. Manual entries without a start time are excluded from hourly statistics.
    </p>
    {#if manualError}
      <p class="insights-error" role="alert">{manualError}</p>
    {/if}
    <div class="actions">
      <button type="button" onclick={() => manualDialog.close()}>Cancel</button>
      <button type="submit" class="primary">Save Entry</button>
    </div>
  </form>
</dialog>

<dialog
  bind:this={deleteDialog}
  aria-labelledby="delete-manual-title"
  class="task-dialog"
  onclose={() => (pendingDelete = undefined)}
>
  <div class="task-stack">
    <h2 id="delete-manual-title">Delete manual entry?</h2>
    {#if pendingDelete}
      <p>
        Remove "{pendingDelete.title}" ({formatDuration(pendingDelete.seconds)} on {pendingDelete.date})
        from your session history?
      </p>
    {/if}
    <div class="actions">
      <button type="button" onclick={() => deleteDialog.close()}>Cancel</button>
      <button type="button" class="primary" onclick={deleteManualSession}>Delete</button>
    </div>
  </div>
</dialog>
