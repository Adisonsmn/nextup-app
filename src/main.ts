import './appearance'
import { mount } from 'svelte'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { initializeTimer, initializeBackgroundJobs, checkpoint, controls } from './runtime.svelte'
import './style.css'
import App from './App.svelte'

import { db, initialize } from './state.svelte'
import { prepareClose, showFailure } from './database'

async function start() {
  if (getCurrentWindow().label === 'widget') {
    const { default: Widget } = await import('./Widget.svelte')
    mount(Widget, { target: document.querySelector('#app')! })
    return
  }
  await initialize()
  await initializeTimer()
  await initializeBackgroundJobs()
  await prepareClose(
    checkpoint,
    () => db.settings.close,
    () => {
      controls.askClose = true
    },
  )
  mount(App, { target: document.querySelector('#app')! })
}
void start().catch((error) => showFailure(error, true))
