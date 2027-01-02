import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { writer } from './writer'

let queue: ReturnType<typeof writer>
let generation = 0
export async function load(): Promise<unknown | null> {
  const [version, data] = await invoke<[number, string | null]>('read_workspace')
  generation++
  queue = writer(version, (version, data) => invoke<number>('save_workspace', { version, data }))
  return data === null ? null : JSON.parse(data)
}
export function showFailure(reason: unknown, startup = false) {
  if (document.getElementById('storage-error')) return
  const el = document.createElement('div')
  el.id = 'storage-error'
  el.setAttribute('role', 'alert')

  el.textContent =
    (startup ? 'Could not open NextUp. ' : 'Saving stopped. New changes are not saved. ') +
    String(reason)
  if (!startup && queue && !String(reason).includes('Workspace changed')) {
    const retry = document.createElement('button')
    retry.textContent = 'Retry saving'
    retry.onclick = async () => {
      retry.disabled = true
      try {
        await queue.retry()
        await flush()
        el.remove()
      } catch (error) {
        el.remove()
        showFailure(error)
      }
    }
    el.append(retry)
  }
  document.body.prepend(el)
}
export async function save(data: unknown) {
  const currentGen = generation
  try {
    await queue.push(JSON.stringify(data))
  } catch (error) {
    if (currentGen === generation) showFailure(error)
  }
}
export function syncVersion(version: number) {
  generation++
  queue = writer(version, (v, data) => invoke<number>('save_workspace', { version: v, data }))
  document.getElementById('storage-error')?.remove()
}
export async function flush() {
  if (queue) await queue.drain()
}
export async function prepareClose(
  checkpoint: () => Promise<void>,
  getCloseBehavior: () => 'tray' | 'exit' | 'ask' = () => 'exit',
  onAskClose?: () => void,
) {
  const win = getCurrentWindow()
  await win.onCloseRequested(async (event) => {
    event.preventDefault()
    const behavior = getCloseBehavior()
    if (behavior === 'tray') {
      await minimizeToTray(checkpoint)
      return
    }
    if (behavior === 'ask' && onAskClose) {
      onAskClose()
      return
    }
    await exitApplication(checkpoint)
  })
}
export async function minimizeToTray(checkpoint: () => Promise<void>) {
  await checkpoint()
  try {
    await flush()
  } catch {
    // Keep existing storage error banner visible; do not block hiding to tray.
  }
  await invoke('hide_main')
}
export async function exitApplication(checkpoint: () => Promise<void>) {
  await checkpoint()
  if (
    location.hash.split('/')[0] === '#focus' &&
    document.querySelector('dialog[open]:not(#close-dialog)') &&
    !confirm('Exit without saving this dialog?')
  )
    return
  try {
    await flush()
  } catch {
    if (!confirm('Unsaved changes will be lost. Exit anyway?')) return
  }
  await invoke('close_widget')
  await getCurrentWindow().destroy()
}
