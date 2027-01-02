<script module lang="ts">
  import type { Level } from './tasks'
  let minutes = $state<number>()
  let energy = $state<Level>()
  let category = $state<string>()
  let project = $state<string>()
</script>

<script lang="ts">
  import { onMount } from 'svelte'
  import Timer from '@lucide/svelte/icons/timer'
  import Lightbulb from '@lucide/svelte/icons/lightbulb'
  import Sparkles from '@lucide/svelte/icons/sparkles'
  import Plus from '@lucide/svelte/icons/plus'
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import { db, persist } from './state.svelte'
  import { levels, localDate, startWorking, type Task } from './tasks'
  import { ended } from './lab'
  import { rank, urgent, eligible } from './rank'
  import './today.css'

  let { quickAdd }: { quickAdd: () => void } = $props()
  let now = $state(new Date())
  onMount(() => {
    const timer = setInterval(() => (now = new Date()), 15000)
    return () => clearInterval(timer)
  })
  let today = $derived(localDate(now))
  let categories = $derived(db.categories.filter((c) => !c.archived))
  let projects = $derived(
    db.projects.filter(
      (p) => p.deletedAt === undefined && p.status !== 'Cancelled' && p.status !== 'Completed',
    ),
  )
  let categoryId = $derived(categories.find((c) => c.id === category)?.id)
  let projectId = $derived(projects.find((p) => p.id === project)?.id)
  let choices = $derived(rank(db, { minutes, energy, categoryId, projectId }, now))
  let pick = $derived(choices[0])
  let openTasks = $derived(
    db.tasks.filter(
      (t) => t.deletedAt === undefined && t.status !== 'Cancelled' && t.status !== 'Completed',
    ),
  )
  let candidates = $derived(openTasks.filter((t) => eligible(db, t)))
  let idea = $derived(
    candidates.some((t) => urgent(t, now))
      ? undefined
      : db.ideas.find((i) => i.deletedAt === undefined),
  )
  let deadlines = $derived(
    openTasks.filter((t) => t.due).sort((a, b) => a.due!.localeCompare(b.due!)),
  )
  let recent = $derived(
    candidates
      .filter((t) => t.lastWorked)
      .sort((a, b) => b.lastWorked!.localeCompare(a.lastWorked!))
      .slice(0, 3),
  )
  let labs = $derived(
    db.lab.sessions
      .filter((s) => s.status === 'Pending' && !s.coveredBy && !ended(s, now))
      .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)),
  )
  let completed = $derived(
    db.tasks.filter(
      (t) =>
        t.deletedAt === undefined && t.completedAt && localDate(new Date(t.completedAt)) === today,
    ).length,
  )
  let why: HTMLDialogElement
  import { workRoute } from './navigation'
  function start(task: Task, stepId?: string) {
    startWorking(task)
    persist()
    location.hash = workRoute(task.id, stepId)
  }
  function due(date?: string) {
    if (!date) return 'No deadline'
    if (date === today) return 'Due today'
    return (date < today ? 'Overdue · ' : 'Due ') + date
  }
</script>

<div class="task-stack today-view">
  <div class="today-filters">
    <label>
      Available time<select bind:value={minutes}>
        <option value={undefined}>Any duration</option>
        {#each [15, 30, 45, 60, 120] as value}<option {value}>{value} min</option>{/each}
      </select>
    </label>
    <label>
      Energy<select bind:value={energy}>
        <option value={undefined}>Any energy</option>
        {#each levels as level}<option>{level}</option>{/each}
      </select>
    </label>
    <label>
      Activity<select
        value={categoryId ?? ''}
        onchange={(e) => (category = e.currentTarget.value || undefined)}
      >
        <option value="">Any category</option>
        {#each categories as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
      </select>
    </label>
    <label>
      Context<select
        value={projectId ?? ''}
        onchange={(e) => (project = e.currentTarget.value || undefined)}
      >
        <option value="">Any project</option>
        {#each projects as p (p.id)}<option value={p.id}>{p.title}</option>{/each}
      </select>
    </label>
  </div>

  <section class="hero today-hero">
    <svg
      viewBox="0 0 320 230"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      stroke-width="4"
      stroke-linejoin="round"
    >
      <defs>
        <pattern id="halftone" width="9" height="9" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="1.6" fill="currentColor" stroke="none" />
        </pattern>
      </defs>
      <circle cx="169" cy="120" r="103" fill="url(#halftone)" stroke="none" />
      <path d="M28 82l12-28 12 28 27 10-27 10-12 29-12-29L2 92z" fill="var(--green)" />
      <g transform="rotate(10 174 120)">
        <rect x="95" y="46" width="159" height="154" rx="9" fill="currentColor" />
        <rect x="87" y="38" width="159" height="154" rx="9" fill="white" />
        <path d="M87 73V47q0-9 9-9h141q9 0 9 9v26Z" fill="var(--pink)" />
        <path d="M119 25v26m47-26v26m47-26v26" stroke-linecap="round" stroke-width="9" />
        <path d="M116 101h98m-98 26h98m-98 26h61" stroke-linecap="round" />
      </g>
      <g transform="rotate(-12 112 150)">
        <circle cx="117" cy="156" r="56" fill="currentColor" />
        <circle cx="111" cy="149" r="56" fill="var(--yellow)" />
        <path d="M83 147l19 20 37-39" stroke-width="12" stroke-linecap="round" />
      </g>
      <path d="M260 144l10-28 10 28 29 11-29 10-10 30-10-30-28-10Z" fill="var(--green)" />
      <path d="M260 32l11-17m4 33 21-10m-15 28 20 2" stroke-linecap="round" stroke-width="6" />
    </svg>
    <div class="eyebrow"><Sparkles size={16} /> Up next</div>
    <div aria-live="polite">
      {#if pick}
        <h2><a href={'#tasks/' + pick.task.id}>{pick.task.title}</a></h2>
        <div class="today-meta">
          {#if pick.partial}<span class="today-chip">Partial session</span>{/if}
          <span>{pick.minutes ? pick.minutes + ' min' : 'No estimate'}</span>
          <span>{pick.task.priority} priority</span>
          <span class={{ 'today-overdue': !!(pick.task.due && pick.task.due < today) }}>
            {due(pick.task.due)}
          </span>
        </div>
        {#if pick.action && pick.action !== pick.task.title}
          <p class="today-next-action"><strong>{pick.action}</strong></p>
        {/if}
      {:else if db.tasks.some((t) => t.deletedAt === undefined)}
        <h2>No tasks ready to start</h2>
        <p>Review your task list or capture something new.</p>
      {:else}
        <h2>What's your first task?</h2>
        <p>Add a task to get a recommendation. A title is all you need.</p>
      {/if}
    </div>
    <div class="actions">
      {#if pick}
        <button class="primary" onclick={() => start(pick.task, pick.stepId)}>
          Start Working <ArrowRight size={18} />
        </button>
        <button onclick={() => why.showModal()}>Why this task?</button>
      {:else}
        <button class="primary" onclick={quickAdd}><Plus size={20} /> Add a task</button>
        <a class="outline" href="#tasks">View Tasks</a>
      {/if}
    </div>
  </section>

  <div class="split-layout">
    <div class="task-stack">
      {#if choices.length > 1}
        <section class="panel task-stack today-section">
          <h3>Other suggestions</h3>
          <div class="today-choices">
            {#each choices.slice(1, 3) as choice (choice.task.id)}
              <a class="today-choice-row" href={'#tasks/' + choice.task.id}>
                <div class="today-choice-body">
                  <strong>{choice.task.title}</strong>
                  {#if choice.action && choice.action !== choice.task.title}
                    <p class="today-choice-action">{choice.action}</p>
                  {/if}
                  <div class="today-choice-meta">
                    {#if choice.partial}<span class="today-chip">Partial session</span>{/if}
                    <span>{choice.minutes ? choice.minutes + ' min' : 'No estimate'}</span>
                    <span
                      class={{ 'today-overdue': !!(choice.task.due && choice.task.due < today) }}
                    >
                      {due(choice.task.due)}
                    </span>
                  </div>
                </div>
                <ArrowRight size={17} />
              </a>
            {/each}
          </div>
        </section>
      {/if}

      <section class="panel task-stack today-section">
        <h3>Continue working</h3>
        <div class="today-list">
          {#each recent as task (task.id)}
            <a class="today-list-item" href={'#tasks/' + task.id}>
              <strong>{task.title}</strong>
              <span>
                {task.next ||
                  task.note ||
                  'Last worked ' + new Date(task.lastWorked!).toLocaleString('en-US')}
              </span>
            </a>
          {:else}
            <p>Start working on a task to see it here.</p>
          {/each}
        </div>
      </section>

      <section class="panel task-stack today-section">
        <h3>Deadlines</h3>
        <div class="today-list">
          {#each deadlines.slice(0, 3) as task (task.id)}
            <a class="today-list-item today-deadline-row" href={'#tasks/' + task.id}>
              <div class="today-deadline-title">
                <strong>{task.title}</strong>
                <span>{task.status}</span>
              </div>
              <span
                class={[
                  'today-deadline-due',
                  {
                    'today-overdue': !!(task.due && task.due < today),
                    'today-due-today': task.due === today,
                  },
                ]}
              >
                {due(task.due)}
              </span>
            </a>
          {:else}
            <p>No open tasks with deadlines.</p>
          {/each}
        </div>
      </section>
    </div>

    <aside class="task-stack today-rail">
      <div class="panel today-stats" aria-label="Today summary">
        <a class="today-stat" href="#tasks">
          <span>Tasks due today</span>
          <strong>{deadlines.filter((t) => t.due === today).length}</strong>
        </a>
        <a class="today-stat" href="#tasks">
          <span>Completed today</span>
          <strong>{completed}</strong>
        </a>
        <a class="today-stat" href="#lab">
          <span>Upcoming labs today</span>
          <strong>{labs.filter((s) => s.date === today).length}</strong>
        </a>
      </div>

      <section class="panel task-stack today-session">
        <h3>Next lab session</h3>
        {#if labs[0]}
          {const lab = $derived(labs[0])}
          <div class="today-session-strip">
            <p class="today-session-time">
              {lab.date === today ? 'Today' : lab.date} · {lab.start}–{lab.end}
            </p>
            <p class="today-session-course"><strong>{lab.course} · {lab.group}</strong></p>
            <p class="today-session-room">
              {lab.room}{lab.covering ? ' · Covering for ' + lab.covering : ''}
            </p>
          </div>
        {:else}
          <p>No upcoming sessions.</p>
        {/if}
        <div>
          <a class="outline" href="#lab">View schedule <ArrowRight size={16} /></a>
        </div>
      </section>

      <div class="panel today-shortcuts">
        <a class="today-shortcut" href={idea ? '#ideas/' + idea.id : '#ideas'}>
          <Lightbulb size={18} />
          <div>
            <strong>{idea ? 'Idea to explore' : 'Ideas'}</strong>
            <span>{idea?.title || 'Keep a thought for later.'}</span>
          </div>
          <ArrowRight size={16} />
        </a>
        <a class="today-shortcut" href="#focus">
          <Timer size={18} />
          <div>
            <strong>Quick Focus</strong>
            <span>Work without a task.</span>
          </div>
          <ArrowRight size={16} />
        </a>
      </div>
    </aside>
  </div>
</div>

<dialog bind:this={why} aria-labelledby="why-title" class="task-dialog">
  <h2 id="why-title">Why this task?</h2>
  {#if pick}
    <h3>{pick.task.title}</h3>
    <ul>
      {#each pick.reasons as reason}<li>{reason}</li>{/each}
    </ul>
    <p>
      NextUp weighs deadlines, priority, time, energy, recent activity, progress and your selected
      context on this device.
    </p>
  {/if}
  <form method="dialog"><button class="primary">Done</button></form>
</dialog>
