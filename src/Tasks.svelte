<script lang="ts">
  import { onMount, tick } from 'svelte'
  import Check from '@lucide/svelte/icons/check'
  import Play from '@lucide/svelte/icons/play'
  import Trash2 from '@lucide/svelte/icons/trash-2'
  import { db, persist, purgeExpired } from './state.svelte'
  import {
    createTask,
    localDate,
    levels,
    statuses,
    setStatus,
    taskProgress,
    startWorking,
    paused,
    needsAttention,
    assignParent,
    effectiveCategory,
    type Task,
    type Status,
  } from './tasks'
  import './tasks.css'
  import Resources from './Resources.svelte'
  import { trashItem, restoreItem, removeItem } from './projects'

  let { page, taskId, stepId }: { page: string; taskId?: string; stepId?: string } = $props()
  let today = $state(localDate())
  let filter = $state('Active')
  let category = $state('')
  let query = $state('')
  let current = $derived(db.tasks.find((t) => t.id === taskId && t.deletedAt === undefined))
  let active = $derived(db.tasks.filter((t) => t.deletedAt === undefined))
  let attention = $derived(active.filter((t) => needsAttention(t, today)))
  let projects = $derived(db.projects.filter((p) => p.deletedAt === undefined))
  let goals = $derived(db.goals.filter((g) => g.deletedAt === undefined))
  let trash = $derived(
    [...db.tasks.filter((t) => !t.trashGroup), ...db.projects, ...db.goals, ...db.ideas].filter(
      (t) => t.deletedAt !== undefined,
    ),
  )
  let notice = $state('')
  let results = $derived(
    active.filter(
      (t) =>
        (filter === 'All' ||
          (filter === 'Active'
            ? !['Completed', 'Cancelled'].includes(t.status)
            : t.status === filter)) &&
        (!category || effectiveCategory(t, projects) === category) &&
        t.title.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  )
  let editor: HTMLDialogElement
  let confirmation: HTMLDialogElement
  let reminder: HTMLDialogElement
  let categories: HTMLDialogElement
  let draft = $state<Task>()
  let editing = $state(false)
  let expanded = $state(false)
  let titleInput = $state<HTMLInputElement>()
  let custom = $state(false)
  const estimates = [15, 30, 45, 60, 120]
  let prompt = $state('')
  let action = $state('')
  let apply: () => void
  let reminderTask = $state<Task>()
  let reminderDate = $state('')
  let stepTitle = $state('')
  let stepMinutes = $state<number>()
  let categoryName = $state('')
  onMount(() => {
    const interval = setInterval(() => {
      today = localDate()
      purgeExpired()
    }, 30000)
    return () => clearInterval(interval)
  })
  $effect(() => {
    if (taskId) {
      stepTitle = ''
      stepMinutes = undefined
    }
  })
  export function quickAdd() {
    openEditor()
  }
  async function openEditor(task?: Task, pending?: 'Waiting' | 'On Hold') {
    editing = !!task
    expanded = editing
    draft = task ? $state.snapshot(task) : { ...createTask('New task'), title: '' }
    if (pending) setStatus(draft, pending)
    custom = !!draft.minutes && !estimates.includes(draft.minutes)
    await tick()
    editor.showModal()
    titleInput?.focus()
  }
  function saveTask() {
    if (!draft?.title.trim()) return
    draft.title = draft.title.trim()
    draft.due ||= undefined
    draft.followUp ||= undefined
    if (editing) {
      const task = active.find((t) => t.id === draft?.id)
      if (!task) return
      Object.assign(task, draft)
    } else {
      db.tasks.unshift(draft)
      filter = 'Active'
      category = ''
      query = ''
      location.hash = 'tasks/' + draft.id
    }
    persist()
    editor.close()
  }
  function ask(message: string, label: string, callback: () => void) {
    prompt = message
    action = label
    apply = callback
    confirmation.showModal()
  }
  function changeStatus(task: Task, status: Status) {
    if (setStatus(task, status)) persist()
    else
      ask(
        'Complete this task and its ' +
          task.steps.filter((s) => !s.done).length +
          ' open subtask(s)?',
        'Complete All',
        () => {
          if (setStatus(task, 'Completed', true)) persist()
        },
      )
  }
  function stepChanged(task: Task) {
    persist()
    if (task.steps.length && task.steps.every((s) => s.done)) {
      ask('All subtasks are complete. Mark the task complete too?', 'Mark Complete', () =>
        changeStatus(task, 'Completed'),
      )
    }
  }
  function remind(task: Task) {
    reminderTask = task
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    reminderDate = localDate(tomorrow)
    reminder.showModal()
  }
  function addCategory() {
    if (!categoryName.trim()) return
    db.categories.push({
      id: crypto.randomUUID(),
      name: categoryName.trim(),
      color: '#bfb2ff',
      icon: '★',
      archived: false,
    })
    categoryName = ''
    persist()
  }
</script>

{#snippet followUp(task: Task)}
  <div class="actions">
    <button onclick={() => changeStatus(task, 'In Progress')}>Resume Task</button>
    <button onclick={() => remind(task)}>Remind Me Later</button>
    <button
      onclick={() => {
        delete task.followUp
        persist()
      }}
    >
      Keep Waiting
    </button>
  </div>
{/snippet}
{#snippet metadata(task: Task)}
  {const group = $derived(db.categories.find((c) => c.id === effectiveCategory(task, projects)))}
  <div class="task-meta">
    <span>{task.status}</span>
    {#if group}<span><b style:color={group.color}>{group.icon}</b> {group.name}</span>{/if}
    <span>{task.priority} priority</span>
    {#if task.due}<span
        class={{ late: task.due < today && !['Completed', 'Cancelled'].includes(task.status) }}
      >
        Due {task.due}
      </span>{/if}
    {#if task.minutes}<span>{task.minutes} min</span>{/if}
    {#if task.energy}<span>{task.energy} energy</span>{/if}
    {#if task.steps.length}<span>{Math.round(taskProgress(task))}% done</span>{/if}
  </div>
{/snippet}
{#snippet work(task: Task)}
  <button
    class="primary"
    onclick={() => {
      startWorking(task)
      persist()
      location.hash = 'tasks/' + task.id
    }}
  >
    <Play size={16} /> Start Working
  </button>
{/snippet}

{#if page === 'today' || (page === 'tasks' && !taskId)}
  {#if attention.length}
    <section class="panel task-stack attention-panel">
      <h3>Needs Attention</h3>
      {#each attention as task (task.id)}
        <div class="task-row">
          <a href={'#tasks/' + task.id}>
            <strong>{task.title}</strong>
            <p>{task.reason || task.status} · {task.followUp}</p>
          </a>
          {@render followUp(task)}
        </div>
      {/each}
    </section>
  {/if}
{/if}
{#if page === 'tasks' && !taskId}
  <div class="task-stack">
    <div class="tasks-toolbar task-fields">
      <input
        class="tasks-search"
        type="search"
        aria-label="Search tasks"
        placeholder="Search tasks"
        bind:value={query}
      />
      <select aria-label="Filter by status" bind:value={filter}>
        {#each ['Active', 'All', ...statuses] as item}<option>{item}</option>{/each}
      </select>
      <select aria-label="Filter by category" bind:value={category}>
        <option value="">All categories</option>
        {#each db.categories as c (c.id)}<option value={c.id}>
            {c.name}{c.archived ? ' (archived)' : ''}
          </option>{/each}
      </select>
      <button onclick={() => categories.showModal()}>Manage Categories</button>
    </div>
    <section class="panel task-stack task-list">
      <h3>{filter} · {results.length}</h3>
      {#each results as task (task.id)}
        <div class="task-row">
          <a href={'#tasks/' + task.id}>
            <strong>{task.title}</strong>
            {@render metadata(task)}
          </a>
          {#if task.status === 'To Do' || task.status === 'In Progress'}{@render work(task)}{/if}
        </div>
      {:else}
        <p>
          {db.tasks.length
            ? 'No matching tasks. Try another filter.'
            : 'Use Quick Add to create your first task.'}
        </p>
      {/each}
    </section>
  </div>
{:else if page === 'tasks'}
  <div class="task-stack">
    <div><a class="outline" href="#tasks">← Back to tasks</a></div>
    {#if current}
      {const task = $derived(current)}
      {const suggested = $derived(task.steps.find((s) => s.id === stepId && !s.done))}
      {const project = $derived(projects.find((p) => p.id === task.projectId))}
      {const goal = $derived(goals.find((g) => g.id === task.goalId))}
      {const closed = $derived(task.status === 'Completed' || task.status === 'Cancelled')}
      <div class="split-layout">
        <div class="task-stack">
          <section class="panel task-stack task-workspace-header">
            <div class="task-workspace-intro">
              {@render metadata(task)}
              <h2 class="task-workspace-title">{task.title}</h2>
              {#if project}
                <a class="task-parent-link" href={'#projects/' + project.id}>{project.title}</a>
              {:else if goal}
                <a class="task-parent-link" href={'#goals/' + goal.id}>{goal.title}</a>
              {/if}
              {#if task.description}<p class="task-text">{task.description}</p>{/if}
            </div>
            {#if suggested}
              <div class="task-callout">
                <div class="eyebrow">Suggested subtask</div>
                <h3>{suggested.title}</h3>
              </div>
            {:else if task.next}
              <div class="task-callout">
                <div class="eyebrow">Next action</div>
                <h3>{task.next}</h3>
              </div>
            {/if}
            <div class="actions">
              {#if task.status === 'Completed' || task.status === 'Cancelled'}
                <button class="primary" onclick={() => changeStatus(task, 'In Progress')}>
                  Reopen Task
                </button>
              {:else}
                {#if task.status === 'To Do'}{@render work(task)}{/if}
                {#if !paused(task)}
                  <a class="outline" href={'#focus/' + task.id}>Start Focus</a>
                {/if}
                <button onclick={() => changeStatus(task, 'Completed')}>
                  <Check size={18} /> Mark Complete
                </button>
                <select
                  aria-label="Task status"
                  value={task.status}
                  onchange={(e) => {
                    const status = e.currentTarget.value as Status
                    e.currentTarget.value = task.status
                    if (status === 'Waiting' || status === 'On Hold') openEditor(task, status)
                    else changeStatus(task, status)
                  }}
                >
                  {#each statuses as status}<option>{status}</option>{/each}
                </select>
              {/if}
              <button onclick={() => openEditor(task)}>Edit Task</button>
              <button
                onclick={() =>
                  ask(
                    'Move this task and ' + task.steps.length + ' subtask(s) to Trash for 30 days?',
                    'Move to Trash',
                    () => {
                      trashItem(db, task)
                      persist()
                      location.hash = 'tasks'
                    },
                  )}
              >
                <Trash2 size={16} /> Move to Trash
              </button>
            </div>
          </section>

          <section class="panel task-stack subtask-panel">
            <h3>Subtasks · {task.steps.filter((s) => s.done).length} of {task.steps.length}</h3>
            {#each task.steps as step (step.id)}
              <div class="task-row subtask-row">
                <div class="subtask-main">
                  {#if step === suggested}
                    <strong class="eyebrow start-badge">Start here</strong>
                  {/if}
                  <label class="subtask-label">
                    <input
                      type="checkbox"
                      disabled={closed}
                      checked={step.done}
                      onchange={(e) => {
                        step.done = e.currentTarget.checked
                        stepChanged(task)
                      }}
                    />
                    <span class={{ 'subtask-done': step.done }}>{step.title}</span>
                    {#if step.minutes}
                      <span class="subtask-minutes">{step.minutes} min</span>
                    {/if}
                  </label>
                </div>
                {#if !closed}
                  <button
                    onclick={() =>
                      ask('Remove this subtask?', 'Remove', () => {
                        task.steps = task.steps.filter((s) => s.id !== step.id)
                        stepChanged(task)
                      })}
                  >
                    Remove
                  </button>
                {/if}
              </div>
            {/each}
            {#if !closed}
              <form
                class="actions task-fields subtask-form"
                onsubmit={(e) => {
                  e.preventDefault()
                  if (!stepTitle.trim()) return
                  task.steps.push({
                    id: crypto.randomUUID(),
                    title: stepTitle.trim(),
                    minutes: stepMinutes,
                    done: false,
                  })
                  stepTitle = ''
                  stepMinutes = undefined
                  persist()
                }}
              >
                <input
                  aria-label="Subtask title"
                  placeholder="Subtask title"
                  required
                  pattern=".*\S.*"
                  bind:value={stepTitle}
                />
                <input
                  class="subtask-minutes-input"
                  aria-label="Subtask minutes"
                  placeholder="Minutes"
                  type="number"
                  min="1"
                  bind:value={stepMinutes}
                />
                <button>Add Subtask</button>
              </form>
            {/if}
          </section>
        </div>

        <aside class="task-stack task-inspector-rail">
          {#if task.lastWorked || task.note || paused(task)}
            <section class="panel task-stack task-inspector" aria-label="Task context">
              <h3>Context</h3>
              {#if task.lastWorked}
                <div class="inspector-block">
                  <span class="eyebrow">Last worked</span>
                  <p class="inspector-time">
                    {new Date(task.lastWorked).toLocaleString('en-US')}
                  </p>
                </div>
              {/if}
              {#if task.note}
                <div class="inspector-block">
                  <span class="eyebrow">Progress note</span>
                  <p class="task-text">{task.note}</p>
                </div>
              {/if}
              {#if paused(task)}
                <div class="inspector-block inspector-paused">
                  <span class="eyebrow">{task.status}</span>
                  <p>
                    {task.reason || task.status}{task.followUp
                      ? ' · Follow up ' + task.followUp
                      : ''}
                  </p>
                  {@render followUp(task)}
                </div>
              {/if}
            </section>
          {/if}
          <Resources owner={task} label="Task resources" />
          {#if project}<Resources owner={project} label={'Shared with ' + project.title} />{/if}
        </aside>
      </div>
    {:else}
      <p>Task unavailable. Check Trash for deleted tasks.</p>
    {/if}
  </div>
{:else if page === 'trash'}
  <section class="panel task-stack trash-panel">
    <div class="trash-header">
      <div>
        <h3>Deleted items · {trash.length}</h3>
        <p>Groups are kept together for 30 days. Original files are never deleted.</p>
      </div>
      {#if trash.length}
        <button
          onclick={() =>
            ask(
              'Permanently delete ' +
                trash.length +
                ' groups including ' +
                db.tasks.filter((t) => t.deletedAt !== undefined).length +
                ' tasks and ' +
                db.tasks
                  .filter((t) => t.deletedAt !== undefined)
                  .reduce((sum, t) => sum + t.steps.length, 0) +
                ' subtasks? This cannot be undone.',
              'Empty Trash',
              () => {
                for (const item of [...trash]) removeItem(db, item)
                persist()
              },
            )}
        >
          Empty Trash
        </button>
      {/if}
    </div>
    <p role="status" class={{ 'trash-notice-empty': !notice }}>{notice}</p>
    {#each trash as task (task.id)}
      {const children = $derived(db.tasks.filter((t) => t.trashGroup === task.id))}
      {const kind = $derived(
        'steps' in task && Array.isArray(task.steps)
          ? 'Task'
          : 'milestones' in task
            ? 'Project'
            : 'mode' in task
              ? 'Goal'
              : 'Idea',
      )}
      {const summary = $derived(
        'steps' in task && Array.isArray(task.steps)
          ? 'Task · ' + task.steps.length + ' subtask(s)'
          : 'milestones' in task
            ? 'Project · ' +
              (Array.isArray(task.milestones) ? task.milestones.length : 0) +
              ' milestone(s), ' +
              children.length +
              ' task(s), ' +
              children.reduce((n, t) => n + t.steps.length, 0) +
              ' subtask(s)'
            : 'mode' in task
              ? 'Goal'
              : 'Idea',
      )}
      <div class="task-row trash-row">
        <div class="trash-info">
          <div class="trash-title-line">
            <span class="trash-type">{kind}</span>
            <strong>{task.title}</strong>
          </div>
          <p class="trash-meta">
            {summary} · Expires {new Date(task.deletedAt! + 30 * 86400000).toLocaleString('en-US')}
          </p>
        </div>
        <div class="actions">
          <button
            onclick={() => {
              notice = restoreItem(db, task)
              purgeExpired()
              persist()
            }}
          >
            Restore
          </button>
          <button
            onclick={() =>
              ask(
                'Permanently delete ' + task.title + ' (' + summary + ')? This cannot be undone.',
                'Delete Permanently',
                () => {
                  removeItem(db, task)
                  persist()
                },
              )}
          >
            Delete Permanently
          </button>
        </div>
      </div>
    {:else}
      <p>No deleted items.</p>
    {/each}
  </section>
{/if}

<dialog bind:this={editor} class="task-dialog" aria-labelledby="quick-title">
  <h2 id="quick-title">{editing ? 'Edit Task' : 'Quick Add'}</h2>
  {#if draft}
    {const task = $derived(draft)}
    <form
      class="task-stack"
      onsubmit={(e) => {
        e.preventDefault()
        saveTask()
      }}
    >
      <label>
        Task title<input
          bind:this={titleInput}
          required
          pattern=".*\S.*"
          placeholder="What needs doing?"
          bind:value={task.title}
        />
      </label>
      <div class="task-grid">
        <label>Deadline<input type="date" bind:value={task.due} /></label>
        <label>
          Priority<select bind:value={task.priority}>
            {#each levels as level}<option>{level}</option>{/each}
          </select>
        </label>
        <label>
          Estimated duration<select
            value={custom ? 'custom' : (task.minutes ?? '')}
            onchange={(e) => {
              const value = e.currentTarget.value
              custom = value === 'custom'
              task.minutes = Number(value) || undefined
            }}
          >
            <option value="">Unknown</option>
            {#each estimates as minutes}<option value={minutes}>{minutes} min</option>{/each}
            <option value="custom">Custom</option>
          </select>
        </label>
        {#if custom}<label>
            Minutes<input type="number" min="1" required bind:value={task.minutes} />
          </label>{/if}
        <label>
          Energy required<select bind:value={task.energy}>
            <option value={undefined}>Unknown</option>
            {#each levels as level}<option>{level}</option>{/each}
          </select>
        </label>
        <label>
          Parent<select
            value={task.projectId
              ? 'project:' + task.projectId
              : task.goalId
                ? 'goal:' + task.goalId
                : ''}
            onchange={(e) => assignParent(task, e.currentTarget.value)}
          >
            <option value="">Standalone task</option>
            {#each projects as p}<option value={'project:' + p.id}>
                Project · {p.title}
              </option>{/each}
            {#each goals as g}<option value={'goal:' + g.id}>Goal · {g.title}</option>{/each}
          </select>
        </label>
        <label>
          Category<select bind:value={task.categoryId}>
            <option value={undefined}>{task.projectId ? 'Use project category' : 'None'}</option>
            {#each db.categories.filter((c) => !c.archived || task.categoryId === c.id) as c (c.id)}
              <option value={c.id}>{c.name}</option>
            {/each}
          </select>
        </label>
        {#if paused(task)}
          <label>Follow-up date<input type="date" bind:value={task.followUp} /></label>
          <label>Reason<input bind:value={task.reason} /></label>
        {/if}
      </div>
      <details bind:open={expanded}>
        <summary>More details</summary>
        <div class="task-stack">
          <label>Description<textarea bind:value={task.description}></textarea></label>
          <label>Next action<input bind:value={task.next} /></label>
          <label>Progress note<textarea bind:value={task.note}></textarea></label>
          <Resources owner={task} draft={true} label="Task resources" />
          {#if task.status !== 'Completed' && task.status !== 'Cancelled'}
            {#each task.steps as step (step.id)}
              <div class="task-grid">
                <label>Subtask<input required pattern=".*\S.*" bind:value={step.title} /></label>
                <label>Minutes<input type="number" min="1" bind:value={step.minutes} /></label>
              </div>
            {/each}
            <div>
              <button
                type="button"
                onclick={() => task.steps.push({ id: crypto.randomUUID(), title: '', done: false })}
              >
                Add Subtask
              </button>
            </div>
          {/if}
        </div>
      </details>
      <div class="actions">
        <button type="button" onclick={() => editor.close()}>Cancel</button>
        <button class="primary">{editing ? 'Save Changes' : 'Add Task'}</button>
      </div>
    </form>
  {/if}
</dialog>

<dialog bind:this={categories} class="task-dialog" aria-labelledby="categories-title">
  <h2 id="categories-title">Manage Categories</h2>
  {#each db.categories as c (c.id)}
    <div class="task-row task-fields">
      <input
        aria-label="Category color"
        type="color"
        value={c.color}
        onchange={(e) => {
          c.color = e.currentTarget.value
          persist()
        }}
      />
      <input
        aria-label="Category icon"
        maxlength="8"
        value={c.icon}
        onchange={(e) => {
          c.icon = e.currentTarget.value.trim() || '★'
          e.currentTarget.value = c.icon
          persist()
        }}
      />
      <input
        aria-label="Category name"
        value={c.name}
        onchange={(e) => {
          c.name = e.currentTarget.value.trim() || c.name
          e.currentTarget.value = c.name
          persist()
        }}
      />
      <button
        onclick={() => {
          c.archived = !c.archived
          persist()
        }}
      >
        {c.archived ? 'Unarchive' : 'Archive'}
      </button>
    </div>
  {/each}
  <form
    class="actions task-fields"
    onsubmit={(e) => {
      e.preventDefault()
      addCategory()
    }}
  >
    <input
      required
      pattern=".*\S.*"
      placeholder="New category"
      aria-label="New category"
      bind:value={categoryName}
    />
    <button>Add Category</button>
    <button type="button" class="primary" onclick={() => categories.close()}>Done</button>
  </form>
</dialog>

<dialog bind:this={confirmation} aria-labelledby="confirm-task" class="task-dialog">
  <h3 id="confirm-task">{prompt}</h3>
  <form method="dialog" class="actions">
    <button>Cancel</button><button
      type="button"
      class="primary"
      onclick={() => {
        confirmation.close()
        apply()
      }}
    >
      {action}
    </button>
  </form>
</dialog>
<dialog bind:this={reminder} class="task-dialog" aria-label="Remind Me Later">
  <form
    class="task-stack"
    onsubmit={(e) => {
      e.preventDefault()
      if (!reminderTask) return
      reminderTask.followUp = reminderDate
      persist()
      reminder.close()
    }}
  >
    <label>Remind me on<input type="date" required min={today} bind:value={reminderDate} /></label>
    <div class="actions">
      <button type="button" onclick={() => reminder.close()}>Cancel</button><button class="primary">
        Save Reminder
      </button>
    </div>
  </form>
</dialog>
