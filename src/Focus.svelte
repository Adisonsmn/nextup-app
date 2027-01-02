<script lang="ts">
  import { tick, untrack } from 'svelte'
  import Play from '@lucide/svelte/icons/play'
  import Pause from '@lucide/svelte/icons/pause'
  import PanelsTopLeft from '@lucide/svelte/icons/panels-top-left'
  import { db, persist } from './state.svelte'
  import { type Mode, type Preset, defaults, validPreset, displayTime } from './focus'
  import {
    controls,
    startFocus,
    toggleFocus,
    decideIdle,
    proceed,
    showWidget,
    requestFinish,
    finishFocus,
    discardFocus,
    checkpoint,
  } from './runtime.svelte'
  import './focus.css'

  let { taskId }: { taskId?: string } = $props()
  const modes: Mode[] = ['Stopwatch', 'Countdown', 'Pomodoro']
  let active = $derived(db.focus.active)
  let timer = $derived(active?.timer)
  let tasks = $derived(
    db.tasks.filter(
      (t) => t.deletedAt === undefined && ['To Do', 'In Progress'].includes(t.status),
    ),
  )
  let selected = $state('')
  let task = $derived(tasks.find((t) => t.id === selected))
  let linked = $derived(db.tasks.find((t) => t.id === active?.taskId && t.deletedAt === undefined))
  let title = $state('')
  let categoryId = $state<string>()
  let minutes = $state(25)
  let presetId = $state('')
  let preset = $derived(
    db.focus.presets.find((p) => p.id === presetId) ?? db.focus.presets[0] ?? defaults()[0],
  )
  let draft = $state<Preset>()
  let editor: HTMLDialogElement
  let finishDialog: HTMLDialogElement
  let confirmation: HTMLDialogElement
  let question = $state('')
  let action = $state('')
  let confirmAction: () => void
  let note = $state('')
  let next = $state('')
  let complete = $state(false)
  let busy = $state(false)
  let preview = $derived(
    db.focus.mode === 'Stopwatch' ? 0 : db.focus.mode === 'Pomodoro' ? preset.focus : minutes,
  )
  $effect(() => {
    selected = taskId ?? ''
  })
  $effect(() => {
    if (controls.finish && active) {
      untrack(() => {
        if (finishDialog.open) return
        note = ''
        next = ''
        complete = false
        finishDialog.showModal()
      })
    } else finishDialog.close()
  })
  function clock(ms: number) {
    const seconds = Math.floor((ms || 0) / 1000)
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
      .map((n) => String(n).padStart(2, '0'))
      .join(':')
  }
  function ask(text: string, label: string, callback: () => void) {
    question = text
    action = label
    confirmAction = callback
    confirmation.showModal()
  }
  async function edit(create: boolean) {
    draft = create ? { ...preset, id: crypto.randomUUID(), name: '' } : $state.snapshot(preset)
    await tick()
    editor.showModal()
  }
  function savePreset() {
    if (!draft || !validPreset(draft)) return
    draft.name = draft.name.trim()
    const i = db.focus.presets.findIndex((p) => p.id === draft?.id)
    if (i < 0) db.focus.presets.push(draft)
    else db.focus.presets[i] = draft
    presetId = draft.id
    persist()
    editor.close()
  }
  async function begin() {
    if (active || busy) return
    busy = true
    try {
      await startFocus({
        mode: db.focus.mode,
        minutes,
        preset: $state.snapshot(preset),
        taskId: task?.id,
        title: task?.title || title.trim() || 'Quick Focus',
        categoryId: task ? undefined : categoryId,
      })
    } finally {
      busy = false
    }
  }
  async function save() {
    if (busy) return
    busy = true
    try {
      await finishFocus(note.trim(), next.trim(), complete)
    } finally {
      busy = false
    }
  }
  function submit() {
    const count = linked?.steps.filter((s) => !s.done).length
    if (complete && count)
      ask('Complete this task and its ' + count + ' open subtask(s)?', 'Complete All', save)
    else void save()
  }
</script>

{#snippet idle(ms: number)}
  <div class="task-stack focus-message">
    <strong>No input for {clock(ms)}</strong>
    <p>Should this time count toward your session?</p>
    <div class="actions">
      <button type="button" onclick={() => decideIdle(true)}>Keep Time</button>
      <button type="button" onclick={() => decideIdle(false)}>Exclude Idle Time</button>
    </div>
  </div>
{/snippet}

<div class="task-stack">
  {#if controls.message}<div class="focus-message" role="status">{controls.message}</div>{/if}
  <div class="focus-layout">
    <section class="panel task-stack focus-main">
      {#if timer && active}
        <div class="focus-status" role="status">
          {timer.mode} · {timer.phase} · {timer.finished
            ? 'Finished'
            : timer.running
              ? 'Running'
              : 'Paused'}
        </div>
        <h2>{active.title}</h2>
      {:else}
        <div class="segmented" role="group" aria-label="Timer mode">
          {#each modes as mode}
            <button
              type="button"
              aria-pressed={db.focus.mode === mode}
              onclick={() => {
                db.focus.mode = mode
                persist()
              }}
            >
              {mode}
            </button>
          {/each}
        </div>
      {/if}
      <div
        class="focus-clock"
        style:--fill={(timer?.duration
          ? Math.min(100, (100 * timer.position) / timer.duration)
          : 0) + '%'}
      >
        <div>
          <strong role="timer">{timer ? displayTime(timer) : clock(preview * 60000)}</strong>
          <span>{(timer?.mode ?? db.focus.mode) === 'Stopwatch' ? 'Elapsed' : 'Remaining'}</span>
        </div>
      </div>
      {#if timer}
        {#if timer.idlePending}
          {@render idle(timer.idlePending)}
        {:else}
          <div class="actions">
            {#if !timer.finished}
              <button class="primary" onclick={() => toggleFocus()}>
                {#if timer.running}<Pause size={18} /> Pause{:else}<Play size={18} /> Resume{/if}
              </button>
            {:else if timer.mode === 'Pomodoro'}
              <button class="primary" onclick={() => proceed('next')}>
                {timer.phase === 'Focus' ? 'Start Break' : 'Start Next Round'}
              </button>
            {:else if timer.phase === 'Focus'}
              <button class="primary" onclick={() => proceed('extend')}>Continue for 15 min</button>
              <button onclick={() => proceed('restart')}>Start Another Session</button>
              <button onclick={() => proceed('break')}>Take a Break</button>
            {:else}
              <button class="primary" onclick={() => proceed('restart')}>
                Start Another Session
              </button>
            {/if}
            <button onclick={() => requestFinish()}>Finish Session</button>
          </div>
        {/if}
        <button onclick={() => showWidget()}><PanelsTopLeft size={18} /> Show mini widget</button>
      {:else}
        <button form="session-setup" class="primary" disabled={busy}>
          <Play size={18} /> Start Focus
        </button>
      {/if}
    </section>

    <div class="task-stack focus-side">
      {#if timer}
        <section class="panel task-stack">
          <h3>Session details</h3>
          {#if linked}
            <a class="outline" href={'#tasks/' + linked.id}>{linked.title}</a>
            {#if linked.next}<p class="focus-hint">{linked.next}</p>{/if}
          {:else}<p class="focus-hint">
              {active?.taskId ? 'The linked task is unavailable.' : 'Quick Focus'}
            </p>{/if}
          <div class="focus-stat-block">
            <span class="eyebrow">Focused time</span>
            <strong class="focus-stat">{clock(timer.elapsed)}</strong>
            <p class="focus-hint">Pauses and breaks are excluded.</p>
          </div>
          {#if timer.mode === 'Pomodoro'}<p class="focus-hint">
              {timer.preset.name} · {timer.rounds} completed rounds
            </p>{/if}
        </section>
      {:else}
        <form
          id="session-setup"
          class="panel task-stack"
          onsubmit={(e) => {
            e.preventDefault()
            void begin()
          }}
        >
          <h3>Session setup</h3>
          <label class="focus-field">
            Task<select value={task?.id ?? ''} onchange={(e) => (selected = e.currentTarget.value)}>
              <option value="">Quick Focus · No task</option>
              {#each tasks as t (t.id)}<option value={t.id}>{t.title}</option>{/each}
            </select>
          </label>
          {#if task}
            {#if task.next}<p class="focus-hint">{task.next}</p>{/if}
          {:else}
            <label class="focus-field">
              Session name (optional)<input placeholder="Quick Focus" bind:value={title} />
            </label>
            <label class="focus-field">
              Category (optional)<select bind:value={categoryId}>
                <option value={undefined}>None</option>
                {#each db.categories.filter((c) => !c.archived) as c (c.id)}<option value={c.id}>
                    {c.name}
                  </option>{/each}
              </select>
            </label>
          {/if}
          {#if db.focus.mode === 'Countdown'}
            <label class="focus-field">
              Minutes<input required type="number" min="1" max="720" bind:value={minutes} />
            </label>
          {:else if db.focus.mode === 'Pomodoro'}
            <label class="focus-field">
              Preset<select value={preset.id} onchange={(e) => (presetId = e.currentTarget.value)}>
                {#each db.focus.presets as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
              </select>
            </label>
            <p class="focus-hint">
              {preset.focus} min focus · {preset.short} min break · {preset.long} min break every {preset.interval}
              rounds
            </p>
            <div class="actions">
              <button type="button" onclick={() => edit(false)}>Edit preset</button>
              <button type="button" onclick={() => edit(true)}>New preset</button>
            </div>
          {/if}
        </form>
      {/if}
      <section class="panel task-stack">
        <h3>Focus settings</h3>
        <label class="focus-toggle">
          <input
            type="checkbox"
            checked={db.focus.top}
            onchange={(e) => {
              db.focus.top = e.currentTarget.checked
              void checkpoint()
            }}
          /> Keep widget on top
        </label>
        <label class="focus-field">
          Idle detection (minutes)
          <input
            type="number"
            min="0"
            required
            value={db.focus.idleMinutes}
            onchange={(e) => {
              const input = e.currentTarget
              if (!input.validity.valid) {
                input.value = String(db.focus.idleMinutes)
                return
              }
              db.focus.idleMinutes = input.valueAsNumber
              persist()
            }}
          />
        </label>
        <p class="focus-hint">Set to 0 to turn off idle detection.</p>
        <div class="focus-footer-link">
          <a class="outline" href="#insights">View Insights</a>
        </div>
      </section>
    </div>
  </div>
</div>

<dialog bind:this={editor} class="task-dialog" aria-labelledby="preset-heading">
  <h2 id="preset-heading">Pomodoro preset</h2>
  {#if draft}
    {const p = $derived(draft)}
    <form
      class="task-stack"
      onsubmit={(e) => {
        e.preventDefault()
        savePreset()
      }}
    >
      <label>Name<input required pattern=".*\S.*" bind:value={p.name} /></label>
      <div class="task-grid">
        <label>
          Focus (min)<input required type="number" min="1" max="180" bind:value={p.focus} />
        </label>
        <label>
          Short break (min)<input required type="number" min="1" max="180" bind:value={p.short} />
        </label>
        <label>
          Long break (min)<input required type="number" min="1" max="180" bind:value={p.long} />
        </label>
        <label>
          Rounds per long break<input required type="number" min="1" bind:value={p.interval} />
        </label>
      </div>
      <label class="focus-toggle">
        <input type="checkbox" bind:checked={p.auto} /> Auto-start next phase
      </label>
      <label class="focus-toggle">
        <input type="checkbox" bind:checked={p.sound} /> Notification sound
      </label>
      <div class="actions">
        {#if db.focus.presets.length > 1 && db.focus.presets.some((item) => item.id === p.id)}
          <button
            type="button"
            onclick={() =>
              ask('Delete this preset?', 'Delete preset', () => {
                db.focus.presets = db.focus.presets.filter((item) => item.id !== p.id)
                presetId = ''
                persist()
                editor.close()
              })}
          >
            Delete preset
          </button>
        {/if}
        <button type="button" onclick={() => editor.close()}>Cancel</button><button class="primary">
          Save preset
        </button>
      </div>
    </form>
  {/if}
</dialog>

<dialog
  class="task-dialog"
  bind:this={finishDialog}
  aria-labelledby="finish-title"
  oncancel={() => (controls.finish = false)}
>
  <h2 id="finish-title">Finish Session</h2>
  {#if active && timer}
    <h3>{active.title} · {clock(timer.elapsed)}</h3>
    {#if timer.idlePending}
      {@render idle(timer.idlePending)}
    {:else}
      <form
        class="task-stack"
        onsubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {#if linked}
          <label>
            Progress Note (optional)<textarea
              placeholder={linked?.note || 'Optional progress note'}
              bind:value={note}></textarea>
          </label>
          <label>
            Next Action (optional)<input
              placeholder={linked?.next || 'Optional next step'}
              bind:value={next}
            />
          </label>
          {#if linked.status !== 'Completed' && linked.status !== 'Cancelled'}
            <label class="focus-toggle">
              <input type="checkbox" bind:checked={complete} /> Mark task complete
            </label>
          {/if}
        {/if}
        <div class="actions">
          <button
            type="button"
            disabled={busy}
            onclick={() =>
              ask(
                'Discard this session without recording any focus time?',
                'Discard',
                discardFocus,
              )}
          >
            Discard session
          </button>
          <button type="button" onclick={() => (controls.finish = false)}>Cancel</button>
          <button class="primary" disabled={busy}>Save Session</button>
        </div>
      </form>
    {/if}
  {/if}
</dialog>
<dialog class="task-dialog" bind:this={confirmation} aria-labelledby="focus-question">
  <h3 id="focus-question">{question}</h3>
  <form method="dialog" class="actions">
    <button>Cancel</button>
    <button
      class="primary"
      type="button"
      onclick={() => {
        confirmation.close()
        confirmAction()
      }}
    >
      {action}
    </button>
  </form>
</dialog>
