<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { onDestroy, tick } from 'svelte'
  import { persist } from './state.svelte'
  import type { Resource } from './tasks'

  let {
    owner,
    label = 'Resources',
    draft = false,
  }: { owner: { resources: Resource[] }; label?: string; draft?: boolean } = $props()

  type Kind = NonNullable<Resource['kind']>
  let kind = $state<Kind>('File')
  let busy = $state(false)
  let message = $state('')
  let address = $state('')
  let editing = $state<Resource>()
  let input = $state<HTMLInputElement>()
  let destroyed = false
  onDestroy(() => (destroyed = true))
  $effect(() => {
    void owner
    message = address = ''
    editing = undefined
    kind = 'File'
  })

  function update(type: Kind, target: string, old?: Resource) {
    const title = type === 'URL' ? new URL(target).hostname : target.split(/[\\/]/).pop() || target
    if (old) Object.assign(old, { target, title })
    else owner.resources.push({ id: crypto.randomUUID(), title, target, kind: type })
    if (!draft) persist()
    message = address = ''
    editing = undefined
  }
  function saveUrl() {
    try {
      const url = new URL(address)
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw Error()
      update('URL', url.href, editing)
    } catch {
      message = 'Enter an HTTP or HTTPS address without credentials.'
      input?.focus()
    }
  }
  async function select(type: Kind, old?: Resource) {
    message = ''
    if (type === 'URL') {
      kind = type
      editing = old
      address = old?.target ?? ''
      await tick()
      input?.focus()
      return
    }
    const original = owner
    busy = true
    try {
      const target = await invoke<string | null>('pick_resource', { kind: type })
      if (target && !destroyed && original === owner) update(type, target, old)
    } catch (error) {
      if (original === owner) message = String(error)
    } finally {
      busy = false
    }
  }
  async function open(item: Resource) {
    message = ''
    if (item.kind === 'URL' && !navigator.onLine) {
      message = 'You are offline. Reconnect to open this link.'
      return
    }
    busy = true
    const original = owner
    try {
      await invoke('open_resource', { kind: item.kind ?? 'File', target: item.target })
    } catch (error) {
      if (owner === original) message = String(error)
    } finally {
      busy = false
    }
  }
</script>

<section class="panel task-stack resource-panel" aria-label={label}>
  <h3>{label}</h3>
  {#if owner.resources.length}
    <div class="resource-list">
      {#each owner.resources as item (item.id)}
        <div class="task-row resource-row">
          <div class="resource-info">
            <div class="resource-title">
              <span class="resource-kind">{item.kind ?? 'File'}</span>
              <strong>{item.title}</strong>
            </div>
            <p class="resource-path">{item.target}</p>
          </div>
          <div class="actions resource-actions">
            <button type="button" disabled={busy} onclick={() => open(item)}>Open</button>
            <button type="button" disabled={busy} onclick={() => select(item.kind ?? 'File', item)}>
              Relink Resource
            </button>
            <button
              type="button"
              disabled={busy}
              onclick={() => {
                owner.resources = owner.resources.filter((r) => r.id !== item.id)
                if (editing === item) {
                  editing = undefined
                  address = ''
                }
                message = ''
                if (!draft) persist()
              }}
            >
              Remove Shortcut
            </button>
          </div>
        </div>
      {/each}
    </div>
  {/if}
  <div class={['actions task-fields resource-add', { 'has-items': owner.resources.length > 0 }]}>
    <select aria-label="Resource type" disabled={busy || !!editing} bind:value={kind}>
      <option>File</option>
      <option>Folder</option>
      <option>Application</option>
      <option>URL</option>
    </select>
    {#if kind === 'URL'}
      <input
        aria-label="Web address"
        placeholder="https://…"
        bind:this={input}
        bind:value={address}
        onkeydown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            saveUrl()
          }
        }}
      />
      <button type="button" disabled={busy} onclick={saveUrl}>
        {editing ? 'Save Link' : 'Add Link'}
      </button>
      {#if editing}
        <button
          type="button"
          onclick={() => {
            editing = undefined
            address = message = ''
          }}
        >
          Cancel Relink
        </button>
      {/if}
    {:else}
      <button type="button" disabled={busy} onclick={() => select(kind)}>Choose {kind}</button>
    {/if}
  </div>
  {#if message}<p role="alert">{message}</p>{/if}
</section>

<style>
  .resource-panel {
    gap: 12px;
  }
  .resource-list {
    display: grid;
    gap: 0;
  }
  .resource-row {
    align-items: flex-start;
    gap: 10px 14px;
    padding: 10px 0;
  }
  .resource-info {
    flex: 1 1 200px;
    min-width: 0;
    overflow-wrap: anywhere;
    display: grid;
    gap: 4px;
  }
  .resource-title {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .resource-kind {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: var(--radius-sm);
    font-size: 11.5px;
    font-weight: 600;
    background: var(--soft);
    color: var(--accent);
    border: 1px solid var(--ink);
  }
  .resource-title strong {
    font-size: 14.5px;
    font-weight: 600;
  }
  .resource-path {
    margin: 0;
    font-family: 'Cascadia Mono', Consolas, monospace;
    font-size: 12.5px;
    line-height: 1.4;
    color: var(--muted);
  }
  .resource-actions {
    gap: 6px;
  }
  .resource-actions button {
    padding: 6px 10px;
    font-size: 13px;
  }
  .resource-add.has-items {
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  @media (forced-colors: active) {
    .resource-kind {
      border-color: ButtonText;
    }
  }
</style>
