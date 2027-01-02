<script lang="ts">
  import { onMount, tick } from 'svelte'
  import Sun from '@lucide/svelte/icons/sun'
  import Moon from '@lucide/svelte/icons/moon'
  import { theme } from './appearance'
  import CalendarDays from '@lucide/svelte/icons/calendar-days'
  import ListChecks from '@lucide/svelte/icons/list-checks'
  import Folder from '@lucide/svelte/icons/folder'
  import Target from '@lucide/svelte/icons/target'
  import Lightbulb from '@lucide/svelte/icons/lightbulb'
  import Timer from '@lucide/svelte/icons/timer'
  import ChartColumn from '@lucide/svelte/icons/chart-column'
  import FlaskConical from '@lucide/svelte/icons/flask-conical'
  import Trash2 from '@lucide/svelte/icons/trash-2'
  import Settings from '@lucide/svelte/icons/settings'
  import PanelLeft from '@lucide/svelte/icons/panel-left'
  import Plus from '@lucide/svelte/icons/plus'
  import Layers from '@lucide/svelte/icons/layers'
  import Minus from '@lucide/svelte/icons/minus'
  import Square from '@lucide/svelte/icons/square'
  import Copy from '@lucide/svelte/icons/copy'
  import X from '@lucide/svelte/icons/x'
  import { getCurrentWindow } from '@tauri-apps/api/window'
  import { displayTime } from './focus'
  import Today from './Today.svelte'
  import Focus from './Focus.svelte'
  import { pages, resolvePage, isQuickAdd, listPositions } from './navigation'
  import Tasks from './Tasks.svelte'
  import Projects from './Projects.svelte'
  import Lab from './Lab.svelte'
  import Insights from './Insights.svelte'
  import SettingsPage from './Settings.svelte'
  import { db, persist } from './state.svelte'
  import {
    controls,
    runRestore,
    dismissReminders,
    clearBackupError,
    chooseCloseAction,
  } from './runtime.svelte'

  const icons = {
    today: CalendarDays,
    tasks: ListChecks,
    projects: Folder,
    goals: Target,
    ideas: Lightbulb,
    focus: Timer,
    insights: ChartColumn,
    lab: FlaskConical,
    trash: Trash2,
    settings: Settings,
  }
  let hash = $state(location.hash)
  let current = $derived(resolvePage(hash.split('/')[0]))
  let taskId = $derived(current.id === 'tasks' ? hash.split('/')[1] : undefined)
  const scroll = listPositions()
  let compact = $state(false)
  let maximized = $state(false)
  let heading: HTMLHeadingElement
  let closeDialog: HTMLDialogElement
  let tasks: Tasks
  const format = new Intl.DateTimeFormat('en-US', { dateStyle: 'full' })
  let date = $state(format.format(new Date()))
  let activeFocus = $derived(db.focus.active)
  let pageTitle = $derived(taskId ? 'Task Workspace' : current.label)

  function syncMaximized() {
    void getCurrentWindow()
      .isMaximized()
      .then((value) => (maximized = value))
      .catch(() => {})
  }
  function dragWindow(event: MouseEvent) {
    if (event.buttons !== 1) return
    const target = event.target as HTMLElement | null
    if (target?.closest('button, a, input, select')) return
    if (event.detail === 2) {
      void toggleMaximize()
      return
    }
    void getCurrentWindow()
      .startDragging()
      .catch(() => {})
  }
  async function minimizeWindow() {
    await getCurrentWindow()
      .minimize()
      .catch(() => {})
  }
  async function toggleMaximize() {
    await getCurrentWindow()
      .toggleMaximize()
      .catch(() => {})
    syncMaximized()
  }
  async function closeWindow() {
    await getCurrentWindow()
      .close()
      .catch(() => {})
  }

  $effect(() => {
    if (controls.askClose) {
      if (!closeDialog.open) closeDialog.showModal()
    } else if (closeDialog?.open) {
      closeDialog.close()
    }
  })

  onMount(() => {
    syncMaximized()
    const timer = setInterval(() => (date = format.format(new Date())), 30000)
    const onResize = () => syncMaximized()
    window.addEventListener('resize', onResize)
    return () => {
      clearInterval(timer)
      window.removeEventListener('resize', onResize)
    }
  })
  async function navigate() {
    scroll.leave(hash, window.scrollY)
    hash = location.hash
    await tick()
    heading.focus()
    window.scrollTo(0, scroll.enter(hash))
  }
  function shortcut(event: KeyboardEvent) {
    if (isQuickAdd(event) && !document.querySelector('dialog[open]')) {
      event.preventDefault()
      tasks.quickAdd()
    }
  }
</script>

<svelte:head><title>{current.label} · NextUp</title></svelte:head>
<svelte:window onhashchange={navigate} onkeydown={shortcut} />

<div class="window-frame">
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="titlebar" data-tauri-drag-region onmousedown={dragWindow}>
    <div class="titlebar-left" data-tauri-drag-region>
      <span class="titlebar-brand" data-tauri-drag-region>
        <Layers size={16} color="var(--accent)" />
        <strong>NextUp</strong>
      </span>
      <span class="titlebar-sep" aria-hidden="true">/</span>
      <span class="titlebar-crumb" data-tauri-drag-region>{pageTitle}</span>
    </div>

    <div class="titlebar-center" data-tauri-drag-region>
      {#if activeFocus}
        <a class="titlebar-pill active" href="#focus" title="Open active focus session">
          <span class="titlebar-dot" aria-hidden="true"></span>
          <span>{activeFocus.title}</span>
          <strong>{displayTime(activeFocus.timer)}</strong>
        </a>
      {:else}
        <button
          type="button"
          class="titlebar-pill"
          title="Quick Add (Ctrl+N)"
          onclick={() => tasks.quickAdd()}
        >
          <Plus size={14} />
          <span>Quick Add</span>
          <kbd>Ctrl+N</kbd>
        </button>
      {/if}
    </div>

    <div class="titlebar-controls">
      <button
        type="button"
        class="theme-switch"
        role="switch"
        aria-label="Dark mode"
        aria-checked={$theme === 'dark'}
        title={$theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        onclick={theme.toggle}
      >
        <Sun size={15} aria-hidden="true" />
        <Moon size={15} aria-hidden="true" />
      </button>
      {#if controls.reminders.length > 0}
        <a class="titlebar-alert" href="#settings" title="View active reminders">
          {controls.reminders.length} reminder{controls.reminders.length === 1 ? '' : 's'}
        </a>
      {/if}
      <button
        type="button"
        class="titlebar-win"
        aria-label="Minimize window"
        title="Minimize"
        onclick={minimizeWindow}
      >
        <Minus size={15} />
      </button>
      <button
        type="button"
        class="titlebar-win"
        aria-label={maximized ? 'Restore window' : 'Maximize window'}
        title={maximized ? 'Restore' : 'Maximize'}
        onclick={toggleMaximize}
      >
        {#if maximized}
          <Copy size={13} />
        {:else}
          <Square size={13} />
        {/if}
      </button>
      <button
        type="button"
        class="titlebar-win close"
        aria-label="Close window"
        title="Close"
        onclick={closeWindow}
      >
        <X size={15} />
      </button>
    </div>
  </div>

  <div class={['shell', { compact }]}>
    <nav aria-label="Main">
      <div class="brand">
        <Layers size={30} color="var(--accent)" /><span>NextUp</span>
        <button
          aria-label="Toggle sidebar"
          aria-expanded={!compact}
          title="Toggle sidebar"
          onclick={() => (compact = !compact)}
        >
          <PanelLeft />
        </button>
      </div>
      {#each pages.map((page) => ({ ...page, Icon: icons[page.id] })) as page, index (page.id)}
        {#if page.group && page.group !== pages[index - 1]?.group}
          <div class="group">{page.group}</div>
        {/if}
        <a
          class={['nav', { bottom: page.id === 'trash' }]}
          href={'#' + page.id}
          aria-current={current.id === page.id ? 'page' : undefined}
          title={page.label}
          aria-label={page.label}
        >
          <page.Icon size={20} /><span>{page.label}</span>
        </a>
      {/each}
      <select
        aria-label="Page"
        value={current.id}
        onchange={(event) => (location.hash = event.currentTarget.value)}
      >
        {#each pages as page (page.id)}<option value={page.id}>{page.label}</option>{/each}
      </select>
    </nav>
    <main>
      <header>
        <div>
          <h1 tabindex="-1" bind:this={heading}>{taskId ? 'Task Workspace' : current.label}</h1>
          {#if current.id === 'today'}<p class="date">{date}</p>{/if}
        </div>
        <div class="actions">
          <a class="outline" href="#focus"><Timer size={18} /> Quick Focus</a>
          <button
            class="primary"
            aria-keyshortcuts="Control+n"
            title="Quick Add (Ctrl+N)"
            onclick={() => tasks.quickAdd()}
          >
            <Plus size={18} /> Quick Add
          </button>
        </div>
      </header>
      {#if controls.backupError}
        <div class="app-strip error" role="alert">
          <div class="app-strip-text">
            <strong>Backup issue</strong>
            <span>{controls.backupError}</span>
          </div>
          <div class="actions">
            <a class="outline" href="#settings">Open Settings</a>
            <button type="button" onclick={clearBackupError}>Dismiss</button>
          </div>
        </div>
      {/if}
      {#if controls.reminders.length > 0 && current.id !== 'settings'}
        <details class="app-strip app-reminders" aria-label="Reminder summary">
          <summary class="app-strip-head">
            <div class="app-strip-text">
              <strong>{controls.reminders.length} reminder(s)</strong>
              <span>{controls.reminders[0].title}</span>
            </div>
            <div class="actions">
              <a class="outline" href="#settings">Settings</a>
              <button
                type="button"
                onclick={(e) => {
                  e.preventDefault()
                  dismissReminders()
                }}
              >
                Dismiss
              </button>
            </div>
          </summary>
          <div class="app-reminder-list">
            {#each controls.reminders.slice(0, 6) as item (item.key)}
              <div class="app-reminder-row">
                <div>
                  <strong>{item.title}</strong>
                  <span>{item.detail}</span>
                </div>
                <a class="outline" href={item.route}>Open</a>
              </div>
            {/each}
            {#if controls.reminders.length > 6}
              <p class="app-reminder-more">
                +{controls.reminders.length - 6} more reminder(s). View all in
                <a href="#settings">Settings</a>.
              </p>
            {/if}
          </div>
        </details>
      {/if}
      {#if current.id === 'today'}
        <Today quickAdd={() => tasks.quickAdd()} />
      {:else if ['projects', 'goals', 'ideas'].includes(current.id)}
        <Projects page={current.id} itemId={hash.split('/')[1]} />
      {:else if current.id === 'lab'}
        <Lab />
      {:else if current.id === 'focus'}
        <Focus taskId={hash.split('/')[1]} />
      {:else if current.id === 'insights'}
        <Insights />
      {:else if current.id === 'settings'}
        <SettingsPage
          settings={db.settings}
          reminders={controls.reminders}
          onPersist={persist}
          onRestore={runRestore}
          onDismissReminders={dismissReminders}
          onBackupDone={clearBackupError}
        />
      {/if}
      <Tasks bind:this={tasks} page={current.id} {taskId} stepId={hash.split('/')[2]} />
    </main>
  </div>
</div>

<dialog
  id="close-dialog"
  bind:this={closeDialog}
  class="task-dialog"
  aria-labelledby="close-dialog-title"
  oncancel={(e) => {
    e.preventDefault()
    void chooseCloseAction('cancel')
  }}
>
  <div class="task-stack">
    <h2 id="close-dialog-title">Close NextUp?</h2>
    <p>
      Minimize to System Tray keeps timers, reminders, and scheduled backups running. Exit
      Application stops them until you reopen NextUp.
    </p>
    <div class="actions">
      <button type="button" onclick={() => void chooseCloseAction('cancel')}>Cancel</button>
      <button type="button" onclick={() => void chooseCloseAction('exit')}>Exit Application</button>
      <button type="button" class="primary" onclick={() => void chooseCloseAction('tray')}>
        Minimize to System Tray
      </button>
    </div>
  </div>
</dialog>
