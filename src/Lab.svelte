<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { db, persist } from './state.svelte'
  import { localDate } from './tasks'
  import {
    type Rule,
    type Session,
    addRule,
    addSession,
    editSession,
    reactivationConflict,
    assignSubstitute,
    ended,
    payable,
    setAttendance,
    RATE,
  } from './lab'
  import Payments from './Payments.svelte'
  import './lab.css'

  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  const currency = new Intl.NumberFormat('id-ID')
  let tab = $state('Overview')
  let now = $state(new Date())
  onMount(() => {
    const clock = setInterval(() => (now = new Date()), 15000)
    return () => clearInterval(clock)
  })
  let rules = $derived(
    [...db.lab.rules].sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start)),
  )
  let sessions = $derived(
    [...db.lab.sessions].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)),
  )
  let taught = $derived(sessions.filter((s) => payable(s)))
  let paid = $derived(taught.filter((s) => s.paid).length)
  let covered = $derived(taught.filter((s) => s.covering).length)
  let earnings = $derived([
    { label: 'Unpaid', count: taught.length - paid, tone: 'unpaid' },
    { label: 'Paid', count: paid, tone: 'paid' },
    { label: 'Total earned', count: taught.length, tone: 'total' },
  ])
  function pending(s: Session) {
    return s.status === 'Pending' && !s.coveredBy && ended(s, now)
  }
  let upcoming = $derived(
    sessions.find((s) => s.status === 'Pending' && !s.coveredBy && !ended(s, now)),
  )
  let waiting = $derived(sessions.filter(pending))
  let periods = $derived([...new Set(rules.map((r) => r.from + ' / ' + r.to))].sort().reverse())
  let period = $state('')
  let from = $state('')
  let to = $state('')
  let filter = $state('')
  let selected = $state<string[]>([])
  let visible = $derived(
    sessions.filter(
      (s) =>
        (!period || (s.date >= period.slice(0, 10) && s.date <= period.slice(-10))) &&
        (!from || s.date >= from) &&
        (!to || s.date <= to) &&
        (!filter || stateOf(s) === filter),
    ),
  )
  let review = $derived(visible.filter(pending))
  let checked = $derived(review.filter((s) => selected.includes(s.id)))
  let message = $state('')
  let editor: HTMLDialogElement
  let conflict: HTMLDialogElement
  let confirmConflict: () => void
  let warning = $state('')
  let problem = $state('')
  let draft = $state<Rule | Session>()
  let substituting = $state<Session>()
  let name = $state('')
  let heading = $state('')
  function stateOf(s: Session) {
    if (s.status === 'Cancelled') return 'Cancelled'
    if (s.coveredBy) return 'Covered by others'
    if (s.status === 'Pending') return pending(s) ? 'Pending' : 'Upcoming'
    return s.status
  }
  function view(next: string, onlyPending = false) {
    tab = next
    selected = []
    message = ''
    if (onlyPending) {
      filter = 'Pending'
      period = from = to = ''
    }
  }
  function reviewConflict(description: string, proceed: () => void) {
    if (!description) return false
    warning = description
    confirmConflict = proceed
    conflict.showModal()
    return true
  }
  function attend(list: Session[], status: Session['status'], force = false) {
    if (!list.length) return
    try {
      const stamp = new Date()
      const changes = list.map((s) => {
        const copy = { ...s }
        setAttendance(copy, status, stamp)
        return copy
      })
      if (!force && (status === 'Pending' || status === 'Present')) {
        const conflicts = list
          .filter((s) => s.status === 'Absent' || s.status === 'Cancelled')
          .map((s) => reactivationConflict(db.lab, s))
          .filter(Boolean)
          .join('\n')
        if (reviewConflict(conflicts, () => attend(list, status, true))) return
      }
      list.forEach((s, i) => Object.assign(s, changes[i]))
      selected = []
      persist()
      message = list.length + ' session(s) marked ' + status + '.'
    } catch (error) {
      message = String(error)
    }
  }
  async function open(
    type: 'weekly' | 'cover' | 'substitute' | 'edit',
    rule?: Rule,
    session?: Session,
  ) {
    problem = ''
    warning = ''
    message = ''
    substituting = type === 'substitute' ? session : undefined
    name = session?.coveredBy ?? ''
    const date = new Date()
    const fields = {
      id: crypto.randomUUID(),
      course: '',
      room: '',
      group: '',
      start: '08:00',
      end: '10:00',
    }
    if (type === 'weekly') {
      heading = rule ? 'Edit weekly class' : 'Add weekly class'
      draft = rule
        ? $state.snapshot(rule)
        : { ...fields, from: localDate(date), to: localDate(date), weekday: date.getDay() }
    } else if (type === 'edit' && session) {
      heading = 'Edit this session'
      draft = $state.snapshot(session)
    } else if (type === 'cover') {
      heading = 'Cover a session'
      draft = { ...fields, date: localDate(date), status: 'Pending', paid: false, covering: '' }
    } else {
      heading = 'Assign a substitute'
      draft = undefined
    }
    await tick()
    editor.showModal()
  }
  function save(force = false) {
    try {
      problem = ''
      if (substituting) {
        if (
          !force &&
          !name.trim() &&
          substituting.coveredBy &&
          reviewConflict(reactivationConflict(db.lab, substituting), () => save(true))
        )
          return
        assignSubstitute(substituting, name.trim())
      } else if (draft) {
        const entry = $state.snapshot(draft)
        entry.course = entry.course.trim()
        entry.group = entry.group.trim()
        entry.room = entry.room.trim()
        if ('date' in entry) entry.covering = entry.covering?.trim()
        warning =
          'weekday' in entry
            ? addRule(db.lab, entry, force)
            : sessions.some((s) => s.id === entry.id)
              ? editSession(db.lab, entry, force)
              : addSession(db.lab, entry, force)
        if (reviewConflict(warning, () => save(true))) return
      } else return
      persist()
      selected = []
      editor.close()
      message = heading + ' · Saved.'
    } catch (error) {
      problem = String(error)
    }
  }
</script>

{#snippet info(s: Session)}
  <div>
    <strong>{s.course} · {s.group}</strong>
    <p>{s.date} · {s.start}–{s.end} · {s.room}</p>
    {#if s.covering}<p>Covering for {s.covering}</p>{/if}
    {#if s.coveredBy}<p>Covered by {s.coveredBy}</p>{/if}
  </div>
{/snippet}
<div class="task-stack">
  <div class="lab-toolbar">
    <div class="segmented" role="group" aria-label="Lab Assistant views">
      {#each ['Overview', 'Sessions', 'Payments'] as name}
        <button type="button" aria-pressed={tab === name} onclick={() => view(name)}>
          {name}
        </button>
      {/each}
    </div>
    <button type="button" class="primary" onclick={() => open('cover')}>Cover a session</button>
  </div>
  <div class="metric-strip lab-summary">
    {#each earnings as total}
      <div class={['metric-cell', `lab-metric-${total.tone}`]}>
        <span class="eyebrow">{total.label}</span>
        <strong>Rp{currency.format(total.count * RATE)}</strong>
        <span>{total.count} {total.count === 1 ? 'session' : 'sessions'}</span>
      </div>
    {/each}
  </div>
  {#if message}<p class="lab-status" role="status">{message}</p>{/if}
  {#if tab === 'Overview'}
    <div class="split-layout lab-overview">
      <div class="task-stack">
        <section class="panel task-stack">
          <div class="lab-panel-head">
            <h3>Weekly schedule</h3>
            <button type="button" onclick={() => open('weekly')}>Add weekly class</button>
          </div>
          <p>
            Up to three regular classes per week. Covering another assistant does not use a slot.
          </p>
          {#each rules as rule (rule.id)}
            <div class="lab-row">
              <div class="lab-row-info">
                <strong>{days[rule.weekday]} · {rule.course} · {rule.group}</strong>
                <span class="lab-row-meta">
                  {rule.start}–{rule.end} · {rule.room} · {rule.from} to {rule.to}
                </span>
              </div>
              <button type="button" onclick={() => open('weekly', rule)}>Edit schedule</button>
            </div>
          {:else}
            <p>No regular weekly classes configured yet.</p>
          {/each}
        </section>
        <section class="panel task-stack lab-next-session">
          <h3>Next session</h3>
          {#if upcoming}
            {@render info(upcoming)}
            {#if !upcoming.covering}
              <div>
                <button type="button" onclick={() => open('substitute', undefined, upcoming)}>
                  Assign a substitute
                </button>
              </div>
            {/if}
          {:else}
            <p>No upcoming sessions.</p>
          {/if}
        </section>
      </div>
      <div class="task-stack">
        <section class="panel task-stack lab-review-panel">
          <h3>To review</h3>
          <p>{waiting.length} sessions awaiting attendance</p>
          <div class="actions">
            <button type="button" class="primary" onclick={() => view('Sessions', true)}>
              Review attendance
            </button>
            <button type="button" onclick={() => view('Payments')}>
              Review payments ({taught.length - paid})
            </button>
          </div>
        </section>
        <section class="panel task-stack">
          <h3>Attendance</h3>
          <div class="lab-stat-list">
            <div class="lab-stat-row">
              <span>Regular sessions taught</span>
              <strong>{taught.length - covered}</strong>
            </div>
            <div class="lab-stat-row">
              <span>Covered for others</span>
              <strong>{covered}</strong>
            </div>
            <div class="lab-stat-row">
              <span>Covered by others</span>
              <strong>
                {sessions.filter((s) => s.coveredBy && s.status !== 'Cancelled').length}
              </strong>
            </div>
          </div>
          <p>Each session you teach earns Rp{currency.format(RATE)} once you confirm attendance.</p>
        </section>
      </div>
    </div>
  {:else if tab === 'Sessions'}
    <section class="panel task-stack">
      <div class="actions lab-filters">
        <label>
          Practicum period<select bind:value={period} onchange={() => (selected = [])}>
            <option value="">All periods</option>
            {#each periods as p}<option>{p}</option>{/each}
          </select>
        </label>
        <label>From<input type="date" bind:value={from} onchange={() => (selected = [])} /></label>
        <label>To<input type="date" bind:value={to} onchange={() => (selected = [])} /></label>
        <label>
          Attendance<select bind:value={filter} onchange={() => (selected = [])}>
            <option value="">All sessions</option>
            {#each ['Pending', 'Upcoming', 'Present', 'Absent', 'Covered by others', 'Cancelled'] as status}<option>
                {status}
              </option>{/each}
          </select>
        </label>
        <button
          type="button"
          onclick={() => {
            from = to = period = filter = ''
            selected = []
          }}
        >
          Reset
        </button>
      </div>
      {#if from && to && from > to}<p class="lab-notice" role="alert">
          Choose an end date on or after the start date.
        </p>{/if}
      <div class="lab-panel-head">
        <h3>Sessions · {visible.length}</h3>
      </div>
      {#if review.length}
        <div class="lab-bulk-bar">
          <label class="lab-check">
            <input
              type="checkbox"
              checked={review.length === checked.length}
              onchange={(e) => (selected = e.currentTarget.checked ? review.map((s) => s.id) : [])}
            />
            Select all pending ({review.length})
          </label>
          {#if checked.length}
            <div class="actions">
              <button type="button" class="primary" onclick={() => attend(checked, 'Present')}>
                Mark Present ({checked.length})
              </button>
              <button type="button" onclick={() => attend(checked, 'Absent')}>
                Mark Absent ({checked.length})
              </button>
            </div>
          {/if}
        </div>
      {/if}
      {#each visible as s (s.id)}
        <div class="lab-session-row">
          <div class="lab-session-main">
            {#if pending(s)}
              <input
                type="checkbox"
                aria-label={'Select ' + s.course + ' ' + s.group + ' ' + s.date}
                value={s.id}
                bind:group={selected}
              />
            {/if}
            {@render info(s)}
          </div>
          <div class="lab-session-actions">
            <span
              class={['lab-badge', `lab-badge-${stateOf(s).toLowerCase().replace(/\s+/g, '-')}`]}
            >
              {stateOf(s)}
            </span>
            {#if s.paid}
              <span class="lab-badge lab-badge-paid">Paid</span>
            {:else}
              {#if !s.coveredBy}
                <select
                  aria-label={'Attendance for ' + s.course + ' ' + s.group + ' ' + s.date}
                  value={s.status}
                  onchange={(e) => {
                    const value = e.currentTarget.value as Session['status']
                    e.currentTarget.value = s.status
                    attend([s], value)
                  }}
                >
                  <option value="Pending">{ended(s, now) ? 'Pending' : 'Upcoming'}</option>
                  {#if ended(s, now)}<option>Present</option><option>Absent</option>{/if}
                  <option>Cancelled</option>
                </select>
                {#if payable(s)}<span class="lab-badge lab-badge-unpaid">Unpaid</span>{/if}
              {/if}
              {#if !s.coveredBy && s.status === 'Pending'}
                <button type="button" onclick={() => open('edit', undefined, s)}>
                  Edit session
                </button>
              {/if}
              {#if !s.covering && s.status === 'Pending'}
                <button type="button" onclick={() => open('substitute', undefined, s)}>
                  {s.coveredBy ? 'Edit substitute' : 'Assign substitute'}
                </button>
              {/if}
            {/if}
          </div>
        </div>
      {:else}<p>No sessions match these filters.</p>{/each}
    </section>
  {:else}<Payments />{/if}
</div>
<dialog bind:this={editor} aria-labelledby="lab-title" class="task-dialog">
  <h2 id="lab-title">{heading}</h2>
  <form
    class="task-stack"
    onsubmit={(e) => {
      e.preventDefault()
      save()
    }}
  >
    {#if substituting}
      {@render info(substituting)}
      <label>
        Substitute name<input
          required={!substituting.coveredBy}
          pattern=".*\S.*"
          bind:value={name}
        />
      </label>
      <p>
        This changes one session only. You won’t earn a fee for a session taught by someone else.
        {#if substituting.coveredBy}Clear the name to remove the substitute.{/if}
      </p>
    {:else if draft}
      {const item = $derived(draft)}
      <label>Course<input required pattern=".*\S.*" bind:value={item.course} /></label>
      <div class="task-grid">
        <label>Class<input required pattern=".*\S.*" bind:value={item.group} /></label>
        <label>Lab<input required pattern=".*\S.*" bind:value={item.room} /></label>
        {#if 'weekday' in item}
          <label>From<input type="date" required bind:value={item.from} /></label>
          <label>To<input type="date" required min={item.from} bind:value={item.to} /></label>
          <label>
            Weekday<select bind:value={item.weekday}>
              {#each days as day, index}<option value={index}>{day}</option>{/each}
            </select>
          </label>
        {:else}
          <label>Date<input type="date" required bind:value={item.date} /></label>
          {#if !item.ruleId}<label>
              Covering for<input required pattern=".*\S.*" bind:value={item.covering} />
            </label>{/if}
        {/if}
        <label>Start<input type="time" required bind:value={item.start} /></label>
        <label>End<input type="time" required bind:value={item.end} /></label>
      </div>
      {#if 'weekday' in item}<p>
          Sessions repeat weekly through the end date. Confirmed sessions are kept when you edit the
          schedule.
        </p>{/if}
    {/if}
    {#if problem}<div role="alert" class="lab-notice">{problem}</div>{/if}
    <div class="actions">
      <button type="button" onclick={() => editor.close()}>Cancel</button><button class="primary">
        Save
      </button>
    </div>
  </form>
</dialog>
<dialog bind:this={conflict} aria-labelledby="conflict-title" class="task-dialog">
  <h2 id="conflict-title">Schedule conflict</h2>
  <p class="lab-notice">{warning}</p>
  <form class="actions" method="dialog">
    <button>Go Back</button><button
      type="button"
      class="primary"
      onclick={() => {
        conflict.close()
        confirmConflict()
      }}
    >
      Save Anyway
    </button>
  </form>
</dialog>
