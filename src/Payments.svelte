<script lang="ts">
  import { db, persist } from './state.svelte'
  import { payable, pay, RATE } from './lab'
  import { inPeriod, selectedUnpaid } from './payments'
  let from = $state('')
  let to = $state('')
  let paid = $state(false)
  let selected = $state<string[]>([])
  let notice = $state('')
  let confirmation: HTMLDialogElement
  let rows = $derived(
    db.lab.sessions
      .filter((s) => payable(s) && s.paid === paid && inPeriod(s.date, from, to))
      .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)),
  )
  let checked = $derived(selectedUnpaid(rows, selected))
  const money = (amount: number) => 'Rp' + amount.toLocaleString('id-ID')
  function reset() {
    selected = []
    notice = ''
  }
  function settle() {
    const amount = pay(checked)
    if (amount) persist()
    reset()
    notice = money(amount) + ' marked as paid.'
    confirmation.close()
  }
</script>

<section class="panel task-stack">
  <div class="lab-panel-head">
    <div class={['lab-payment-heading', { paid }]}>
      <span class="eyebrow">{paid ? 'Paid total' : 'Unpaid balance'}</span>
      <h2 class="lab-payment-total">{money(rows.length * RATE)}</h2>
    </div>
    <div class="segmented" role="group" aria-label="Payment status">
      {#each [false, true] as tab}
        <button
          type="button"
          aria-pressed={tab === paid}
          onclick={() => {
            paid = tab
            reset()
          }}
        >
          {tab ? 'Paid' : 'Unpaid'}
        </button>
      {/each}
    </div>
  </div>
  <div class="actions lab-filters">
    <label>Teaching date from <input type="date" bind:value={from} onchange={reset} /></label>
    <label>Through <input type="date" bind:value={to} onchange={reset} /></label>
    <button
      type="button"
      onclick={() => {
        from = to = ''
        reset()
      }}
    >
      All dates
    </button>
  </div>
  {#if from && to && from > to}<p class="lab-notice" role="alert">
      End date must be on or after the start date.
    </p>{/if}
  {#if !paid}
    <div class="lab-bulk-bar">
      <div class="actions">
        <button
          type="button"
          disabled={!rows.length}
          onclick={() => (selected = checked.length === rows.length ? [] : rows.map((s) => s.id))}
        >
          {checked.length && checked.length === rows.length ? 'Clear Selection' : 'Select All'}
        </button>
        <strong class="lab-selection-total" aria-live="polite">
          {checked.length} selected · {money(checked.length * RATE)}
        </strong>
      </div>
      <button
        type="button"
        class="primary"
        disabled={!checked.length}
        onclick={() => confirmation.showModal()}
      >
        Mark as Paid
      </button>
    </div>
  {/if}
  {#if notice}<p class="lab-status" role="status">{notice}</p>{/if}
  <div class="payment-list">
    {#each rows as s (s.id)}
      <label class={['payment-row', { selected: !paid && selected.includes(s.id) }]}>
        <span class="payment-main">
          {#if !paid}<input type="checkbox" value={s.id} bind:group={selected} />{/if}
          <span class="payment-info">
            <strong>{s.course} · {s.group}</strong>
            <span class="payment-meta">
              {s.date} · {s.start}–{s.end}{#if s.covering}
                · Covering for {s.covering}{/if}
            </span>
          </span>
        </span>
        <strong class="payment-amount">{money(RATE)}</strong>
      </label>
    {:else}
      <p>No {paid ? 'paid' : 'unpaid'} sessions in this period.</p>
    {/each}
  </div>
</section>
<dialog bind:this={confirmation} class="task-dialog" aria-labelledby="payment-title">
  <h3 id="payment-title">Confirm payment of {money(checked.length * RATE)}?</h3>
  <p>Only the {checked.length} selected sessions will be marked as paid.</p>
  <div class="actions">
    <button type="button" onclick={() => confirmation.close()}>Cancel</button><button
      type="button"
      class="primary"
      disabled={!checked.length}
      onclick={settle}
    >
      Confirm Payment
    </button>
  </div>
</dialog>
