<script lang="ts">
  import { onMount } from 'svelte'
  import { invoke } from '@tauri-apps/api/core'
  import { listen } from '@tauri-apps/api/event'

  interface Snapshot {
    title: string
    time: string
    review: boolean
    status: string
    action: string
    active: boolean
  }
  let info = $state<Snapshot | null>(null)
  let problem = $state('')
  onMount(() => {
    let updated = false
    const subscription = listen<Snapshot>('timer-info', ({ payload }) => {
      updated = true
      info = payload
      problem = ''
    })
    subscription
      .then(() => invoke<Snapshot | null>('timer_snapshot'))
      .then((value) => {
        if (!updated) info = value
      })
      .catch(() => (problem = 'Cannot read the timer. Open NextUp.'))
    return () => {
      void subscription.then((stop) => stop()).catch(() => {})
    }
  })
  async function action(command: 'toggle' | 'finish' | 'open') {
    problem = ''
    try {
      await invoke('desktop_action', { action: command })
    } catch {
      problem = 'Cannot reach NextUp. Try again.'
    }
  }
</script>

<svelte:head><title>NextUp · Focus</title></svelte:head>
<section aria-label="Focus timer">
  <div>
    <strong title={info?.title}>
      {info?.active ? info.title || 'Quick Focus' : 'No active session'}
    </strong>
    {#if info?.active}<span>{info.status}</span>{/if}
  </div>
  <p role="timer">{info?.active ? info.time : '00:00:00'}</p>
  <div>
    {#if info?.active}
      <button class="primary" onclick={() => action('toggle')}>
        {info.action}
      </button>
      {#if !info.review}<button onclick={() => action('finish')}>Finish</button>{/if}
    {/if}
    <button onclick={() => action('open')}>Open NextUp</button>
  </div>
  {#if problem}<small role="alert">{problem}</small>{/if}
</section>

<style>
  section {
    display: grid;
    align-content: start;
    gap: 8px;
    padding: 10px 12px;
    text-align: center;
    background: var(--lavender);
    border: 2px solid var(--ink);
    min-height: 100dvh;
  }
  div {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: center;
    align-items: center;
  }
  strong {
    flex: 1 1 0;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-weight: 800;
  }
  span {
    flex-shrink: 0;
    color: var(--ink);
    background: var(--green);
    border: 1px solid var(--ink);
    border-radius: var(--radius-sm);
    padding: 2px 8px;
    font-size: 12px;
    font-weight: 700;
  }
  p {
    color: var(--ink);
    background: var(--panel);
    border: 2px solid var(--ink);
    border-radius: var(--radius-sm);
    box-shadow: 3px 3px 0 var(--black);
    font-variant-numeric: tabular-nums;
    font-size: 38px;
    font-weight: 800;
    line-height: 1.2;
    margin: 0 3px 3px 0;
  }
  button {
    padding: 5px 8px;
    font-size: 13px;
  }
  small {
    color: var(--coral);
    font-weight: 600;
  }
  @media (forced-colors: active) {
    section,
    p,
    span {
      border-color: CanvasText;
    }
  }
</style>
