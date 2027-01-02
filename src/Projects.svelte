<script module lang="ts">
  let projectFilter = $state('')
  let ideaFilter = $state('')
</script>

<script lang="ts">
  import { tick } from 'svelte'
  import Plus from '@lucide/svelte/icons/plus'
  import { db, persist } from './state.svelte'
  import { statuses, levels, taskProgress } from './tasks'
  import {
    createProject,
    createIdea,
    createGoal,
    convertIdea,
    projectProgress,
    goalProgress,
    trashItem,
    type Project,
    type Idea,
    type Goal,
  } from './projects'
  import Resources from './Resources.svelte'
  import './projects.css'
  type Item = Project | Idea | Goal
  let { page, itemId }: { page: string; itemId?: string } = $props()
  let label = $derived(page === 'goals' ? 'Goal' : page === 'projects' ? 'Project' : 'Idea')
  let groups = $derived(db.projects.filter((p) => p.deletedAt === undefined))
  let goals = $derived(db.goals.filter((g) => g.deletedAt === undefined))
  let items: Item[] = $derived(
    page === 'goals'
      ? goals
      : page === 'projects'
        ? groups
        : db.ideas.filter((i) => i.deletedAt === undefined),
  )
  let current = $derived(items.find((i) => i.id === itemId))
  let tasks = $derived(
    db.tasks.filter(
      (t) =>
        t.deletedAt === undefined &&
        (page === 'projects' ? t.projectId === itemId : !t.projectId && t.goalId === itemId),
    ),
  )
  let children = $derived(groups.filter((p) => p.goalId === itemId))
  let category = $derived(page === 'projects' ? projectFilter : ideaFilter)
  let results = $derived(items.filter((i) => !category || 'mode' in i || i.categoryId === category))
  let editor: HTMLDialogElement
  let confirmation: HTMLDialogElement
  let draft = $state<Item>()
  let editing = $state(false)
  let prompt = $state('')
  let action = $state('')
  let run: () => void
  function ask(message: string, button: string, callback: () => void) {
    prompt = message
    action = button
    run = callback
    confirmation.showModal()
  }
  function record(project: Project, event: string) {
    project.history.unshift(new Date().toLocaleString('en-US') + ' · ' + event)
  }
  async function edit(item?: Item) {
    editing = !!item
    draft = item
      ? $state.snapshot(item)
      : page === 'projects'
        ? createProject('New project')
        : page === 'goals'
          ? createGoal('New goal')
          : createIdea('New idea')
    if (!item) draft.title = ''
    await tick()
    editor.showModal()
  }
  function save() {
    if (!draft?.title.trim()) return
    const item = draft
    item.title = item.title.trim()
    if ('milestones' in item) {
      for (const m of item.milestones) m.title = m.title.trim()
      record(item, editing ? 'Updated project' : 'Created project')
    }
    if (editing) {
      const original = items.find((i) => i.id === item.id)
      if (!original) return
      Object.assign(original, item)
    } else if ('mode' in item) db.goals.unshift(item)
    else if ('milestones' in item) db.projects.unshift(item)
    else db.ideas.unshift(item)
    persist()
    editor.close()
    location.hash = page + '/' + item.id
  }
  function remove(item: Item) {
    const details =
      'milestones' in item
        ? 'This includes ' +
          tasks.length +
          ' tasks, ' +
          tasks.reduce((n, t) => n + t.steps.length, 0) +
          ' subtasks and ' +
          item.milestones.length +
          ' milestones.'
        : 'mode' in item
          ? 'Only this goal will move. ' +
            children.length +
            ' projects and ' +
            tasks.length +
            ' direct tasks will stay active.'
          : 'Its shortcuts will stay with the idea.'
    ask('Move “' + item.title + '” to Trash for 30 days? ' + details, 'Move to Trash', () => {
      trashItem(db, item)
      persist()
      location.hash = page
    })
  }
  function convert(idea: Idea, to: 'task' | 'project') {
    ask(
      'Replace this idea with a ' + to + ' and keep its details and shortcuts?',
      'Convert',
      () => {
        const created = convertIdea(db, idea, to)
        persist()
        location.hash = to + 's/' + created.id
      },
    )
  }
</script>

{#snippet progress(percent: number)}
  <div class="workspace-progress">
    <progress aria-label="Progress" max="100" value={percent}></progress>
    <strong>{Math.round(percent)}%</strong>
  </div>
{/snippet}
{#snippet summary(item: Item)}
  <div class="task-meta">
    {#if 'status' in item}
      <span>{item.status}</span>
      {#if item.due}<span>Due {item.due}</span>{/if}
    {/if}
    {#if 'mode' in item}
      <span>{item.mode}</span>
      {#if item.mode === 'Numeric'}<span>{item.value} / {item.target} {item.unit}</span>{/if}
    {:else}
      {const group = $derived(db.categories.find((c) => c.id === item.categoryId))}
      {#if group}<span><b style:color={group.color}>{group.icon}</b> {group.name}</span>{/if}
      {#if 'priority' in item}<span>{item.priority} priority</span>{:else}<span>Idea</span>{/if}
    {/if}
  </div>
  <h3>{item.title}</h3>
  {#if item.description}<p class="task-text">{item.description}</p>{/if}
  {#if 'mode' in item}{@render progress(goalProgress(db, item))}
  {:else if 'milestones' in item}{@render progress(projectProgress(db, item))}{/if}
{/snippet}

<div class="task-stack">
  {#if !itemId}
    <div class="actions workspace-toolbar">
      {#if page !== 'goals'}
        <select
          aria-label="Filter by category"
          value={category}
          onchange={(e) => {
            if (page === 'projects') projectFilter = e.currentTarget.value
            else ideaFilter = e.currentTarget.value
          }}
        >
          <option value="">All categories</option>
          {#each db.categories as c (c.id)}<option value={c.id}>
              {c.name}{c.archived ? ' (archived)' : ''}
            </option>{/each}
        </select>
      {:else}
        <span class="eyebrow">{goals.length} goals</span>
      {/if}
      <button class="primary" onclick={() => edit()}><Plus size={18} /> New {label}</button>
    </div>
    <div class="workspace-grid">
      {#each results as item (item.id)}
        <a class="panel workspace-card" href={'#' + page + '/' + item.id}>
          {@render summary(item)}
        </a>
      {:else}
        <section class="panel task-stack workspace-empty">
          {#if items.length}
            <p>No matches. Try another category.</p>
          {:else}
            <h3>
              {page === 'projects'
                ? 'Bring related tasks together'
                : page === 'ideas'
                  ? 'Keep an idea for later'
                  : 'Set a goal to track your progress'}
            </h3>
            <p>
              {page === 'projects'
                ? 'Link tasks, plan milestones and keep shared shortcuts here.'
                : page === 'ideas'
                  ? 'Turn it into a task or project when you’re ready.'
                  : 'Choose linked work, a numeric target or a manual percentage.'}
            </p>
          {/if}
        </section>
      {/each}
    </div>
  {:else}
    <div><a class="outline" href={'#' + page}>← Back to {page}</a></div>
    {#if current}
      {const item = $derived(current)}
      <div class="split-layout">
        <div class="task-stack">
          <section class="panel task-stack workspace-detail-summary">
            {@render summary(item)}
            {#if 'milestones' in item}
              {const parent = $derived(goals.find((g) => g.id === item.goalId))}
              {#if parent}
                <a href={'#goals/' + parent.id} class="outline workspace-goal-link">
                  Goal · {parent.title}
                </a>
              {/if}
              {#if item.next}
                <div class="workspace-callout">
                  <span class="eyebrow">Next action</span>
                  <h3>{item.next}</h3>
                </div>
              {/if}
              {#if item.note}<p class="task-text">{item.note}</p>{/if}
            {/if}
            <div class="actions">
              <button class="primary" onclick={() => edit(item)}>Edit {label}</button>
              {#if !('status' in item)}
                <button onclick={() => convert(item, 'task')}>Convert to Task</button>
                <button onclick={() => convert(item, 'project')}>Convert to Project</button>
              {/if}
              <button onclick={() => remove(item)}>Move to Trash</button>
            </div>
          </section>

          {#if 'mode' in item}
            <section class="panel task-stack">
              <h3>Projects · {children.length}</h3>
              <div class="workspace-linked-list">
                {#each children as p (p.id)}
                  <a href={'#projects/' + p.id} class="task-row workspace-linked-row">
                    <strong>{p.title}</strong>
                    <span class="workspace-linked-meta">
                      {p.status} · {Math.round(projectProgress(db, p))}%
                    </span>
                  </a>
                {:else}
                  <p>Select this goal when editing a project to link it here.</p>
                {/each}
              </div>
            </section>
          {/if}

          {#if 'milestones' in item}
            <section class="panel task-stack">
              <h3>Tasks · {tasks.length}</h3>
              <div class="workspace-linked-list">
                {#each tasks as task (task.id)}
                  <a class="task-row workspace-linked-row" href={'#tasks/' + task.id}>
                    <strong>{task.title}</strong>
                    <span class="workspace-linked-meta">
                      {task.status} · {Math.round(taskProgress(task))}%
                    </span>
                  </a>
                {:else}
                  <p>
                    Select this {label.toLowerCase()} when adding or editing a task to link it here.
                  </p>
                {/each}
              </div>
            </section>

            <section class="panel task-stack">
              <div class="actions workspace-toolbar">
                <h3>
                  Milestones · {item.milestones.filter((m) => m.done).length} of {item.milestones
                    .length}
                </h3>
                <button onclick={() => edit(item)}>Manage Milestones</button>
              </div>
              <div class="milestone-list">
                {#each item.milestones as m (m.id)}
                  <label class="milestone">
                    <input
                      type="checkbox"
                      checked={m.done}
                      onchange={(e) => {
                        m.done = e.currentTarget.checked
                        record(item, (m.done ? 'Completed ' : 'Reopened ') + m.title)
                        persist()
                      }}
                    />
                    <strong>{m.title}</strong>
                    {#if m.due}<span class="milestone-due">Due {m.due}</span>{/if}
                  </label>
                {:else}
                  <p>No milestones yet.</p>
                {/each}
              </div>
            </section>
          {/if}
        </div>

        <aside class="task-stack">
          {#if 'mode' in item}
            <section class="panel task-stack">
              <h3>Direct tasks · {tasks.length}</h3>
              <div class="workspace-linked-list">
                {#each tasks as task (task.id)}
                  <a class="task-row workspace-linked-row" href={'#tasks/' + task.id}>
                    <strong>{task.title}</strong>
                    <span class="workspace-linked-meta">
                      {task.status} · {Math.round(taskProgress(task))}%
                    </span>
                  </a>
                {:else}
                  <p>
                    Select this {label.toLowerCase()} when adding or editing a task to link it here.
                  </p>
                {/each}
              </div>
            </section>
          {/if}
          {#if 'resources' in item}<Resources owner={item} />{/if}
          {#if 'milestones' in item}
            <details class="panel task-stack history-panel">
              <summary>Activity history</summary>
              <div class="history-list">
                {#each item.history as entry}
                  <div class="history-row">{entry}</div>
                {:else}
                  <p>No activity recorded yet.</p>
                {/each}
              </div>
            </details>
          {/if}
        </aside>
      </div>
    {:else}
      <p>Item unavailable. Check Trash for deleted items.</p>
    {/if}
  {/if}
</div>

<dialog class="task-dialog" bind:this={editor} aria-labelledby="workspace-editor">
  <h2 id="workspace-editor">{editing ? 'Edit' : 'New'} {label}</h2>
  {#if draft}
    {const item = $derived(draft)}
    <form
      class="task-stack"
      onsubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <label>Title<input required pattern=".*\S.*" bind:value={item.title} /></label>
      <label>Description<textarea bind:value={item.description}></textarea></label>
      {#if 'status' in item}
        <div class="task-grid">
          <label>
            Status<select bind:value={item.status}>
              {#each statuses as status}<option>{status}</option>{/each}
            </select>
          </label>
          <label>Deadline<input type="date" bind:value={item.due} /></label>
        </div>
      {/if}
      {#if 'mode' in item}
        <label>
          Progress method<select bind:value={item.mode}>
            <option>Automatic</option><option>Numeric</option><option>Manual</option>
          </select>
        </label>
        {#if item.mode === 'Numeric'}
          <div class="task-grid">
            <label>
              Current value<input
                required
                type="number"
                min="0"
                step="any"
                bind:value={item.value}
              />
            </label>
            <label>
              Target<input
                required
                type="number"
                min="5e-324"
                step="any"
                bind:value={item.target}
              />
            </label>
          </div>
          <label>Unit<input placeholder="e.g. pages" bind:value={item.unit} /></label>
        {:else if item.mode === 'Manual'}
          <label>
            Progress (%)<input
              required
              type="number"
              min="0"
              max="100"
              step="any"
              bind:value={item.value}
            />
          </label>
        {:else}<p>
            Progress is the average of linked projects and direct tasks. Cancelled and deleted work
            is excluded.
          </p>{/if}
      {:else}
        <label>
          Category<select bind:value={item.categoryId}>
            <option value={undefined}>None</option>
            {#each db.categories.filter((c) => !c.archived || c.id === item.categoryId) as c (c.id)}<option
                value={c.id}
              >
                {c.name}
              </option>{/each}
          </select>
        </label>
      {/if}
      {#if 'milestones' in item}
        <div class="task-grid">
          <label>
            Goal<select bind:value={item.goalId}>
              <option value={undefined}>None</option>{#each goals as goal (goal.id)}<option
                  value={goal.id}
                >
                  {goal.title}
                </option>{/each}
            </select>
          </label>
          <label>
            Priority<select bind:value={item.priority}>
              {#each levels as level}<option>{level}</option>{/each}
            </select>
          </label>
        </div>
        <label>Next action<input bind:value={item.next} /></label>
        <label>Notes<textarea bind:value={item.note}></textarea></label>
        <h3>Milestones</h3>
        {#each item.milestones as m (m.id)}
          <div class="task-grid">
            <label>Milestone<input required pattern=".*\S.*" bind:value={m.title} /></label>
            <label>Deadline<input type="date" bind:value={m.due} /></label>
            <button
              type="button"
              onclick={() => (item.milestones = item.milestones.filter((s) => s.id !== m.id))}
            >
              Remove Milestone
            </button>
          </div>
        {/each}
        <button
          type="button"
          onclick={() => item.milestones.push({ id: crypto.randomUUID(), title: '', done: false })}
        >
          Add Milestone
        </button>
      {/if}
      <div class="actions">
        <button type="button" onclick={() => editor.close()}>Cancel</button><button class="primary">
          {editing ? 'Save Changes' : 'Create ' + label}
        </button>
      </div>
    </form>
  {/if}
</dialog>
<dialog bind:this={confirmation} class="task-dialog" aria-labelledby="workspace-confirm">
  <h3 id="workspace-confirm">{prompt}</h3>
  <form method="dialog" class="actions">
    <button>Cancel</button><button
      class="primary"
      type="button"
      onclick={() => {
        confirmation.close()
        run()
      }}
    >
      {action}
    </button>
  </form>
</dialog>
