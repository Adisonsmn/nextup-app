import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
test('production opens the main window from local assets only', () => {
  const config = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'))
  assert.equal(config.app.windows[0].label, 'main')
  assert.equal(config.build.frontendDist, '../dist')
  assert.match(config.app.security.csp, /default-src 'self'/)
  assert.doesNotMatch(config.app.security.csp, /unsafe-eval|https?:\/\/\*/)
})
test('runtime reads reloaded focus data, checkpoints idle and can exit from tray', () => {
  const source = readFileSync('src/runtime.svelte.ts', 'utf8')
  assert.match(source, /recover\(db.focus.active.timer/)
  assert.match(source, /t\?\.trackingIdle/)
  assert.match(readFileSync('src-tauri/capabilities/main.json', 'utf8'), /core:window:allow-close/)
})
test('timer navigation waits for drafts in open dialogs', () => {
  const source = readFileSync('src/runtime.svelte.ts', 'utf8')
  const reveal = source.split('async function reveal()')[1].split('async function publish')[0]
  assert.match(reveal, /dialog\[open\][^]*addEventListener\('close'[^]*location.hash/)
})
test('prepareClose handles #focus/<taskId> dialogs', () => {
  const source = readFileSync('src/database.ts', 'utf8')
  const close = source.split('export async function prepareClose')[1]
  assert.match(close, /location\.hash\.split\('\/'\)\[0\] === '#focus'/)
})
test('Focus.svelte syncs always-on-top changes through checkpoint', () => {
  const source = readFileSync('src/Focus.svelte', 'utf8')
  assert.match(source, /import\s*\{[^}]*\bcheckpoint\b[^}]*\}\s*from\s*'\.\/runtime\.svelte'/)
  const topInput = source.split('Keep widget on top')[0].split('<input').pop() ?? ''
  assert.match(topInput, /db\.focus\.top\s*=\s*e\.currentTarget\.checked/)
  assert.match(topInput, /void checkpoint\(\)/)
})
test('state initialization validates focus data before Object.assign', () => {
  const source = readFileSync('src/state.svelte.ts', 'utf8')
  const init = source.split('export async function initialize()')[1]
  assert.match(init, /'focus' in stored/)
  assert.match(init, /Error\('Invalid focus data\.'\)/)
  assert.match(init, /validPreset/)
  assert.match(init, /Number\.isFinite\(focus\.idleMinutes\)/)
})
test('focus UX polish: task fallback, finish placeholders, recovery message, widget and high contrast', () => {
  const focus = readFileSync('src/Focus.svelte', 'utf8')
  assert.match(
    focus,
    /<select value=\{task\?\.id \?\? ''\} onchange=\{\(e\) => \(selected = e\.currentTarget\.value\)\}>/,
  )
  const finishEffect = focus
    .split('if (controls.finish && active)')[1]
    .split('finishDialog.showModal()')[0]
  assert.match(finishEffect, /note = ''\s*next = ''/)
  assert.match(focus, /placeholder=\{linked\?\.note \|\| 'Optional progress note'\}/)
  assert.match(focus, /placeholder=\{linked\?\.next \|\| 'Optional next step'\}/)

  const runtime = readFileSync('src/runtime.svelte.ts', 'utf8')
  const initTimer = runtime.split('export async function initializeTimer()')[1]
  assert.match(initTimer, /db\.focus\.active\.timer\.finished/)
  assert.match(
    initTimer,
    /'A previous session finished before closing\. Continue or save your session\.'/,
  )

  const widget = readFileSync('src/Widget.svelte', 'utf8')
  assert.match(widget, /info\?\.active \? info\.time : '00:00:00'/)
  assert.match(widget, /div\s*\{[^}]*flex-wrap:\s*wrap/)

  const css = readFileSync('src/focus.css', 'utf8')
  const forced = css.split('@media (forced-colors: active)')[1]
  assert.match(forced, /\.focus-clock\s*\{\s*border:\s*2px solid CanvasText;/)
})
test('Phase 09 close behavior supports tray, ask, exit, and restore syncs writer revision', () => {
  const database = readFileSync('src/database.ts', 'utf8')
  assert.match(database, /export function syncVersion\(version: number\)/)
  assert.match(database, /invoke\('hide_main'\)/)
  assert.match(database, /behavior === 'tray'/)
  assert.match(database, /behavior === 'ask'/)

  const state = readFileSync('src/state.svelte.ts', 'utf8')
  assert.match(state, /normalizeSettings/)
  assert.match(state, /export function replaceWorkspace/)
  assert.match(state, /syncVersion\(revision\)/)

  const runtime = readFileSync('src/runtime.svelte.ts', 'utf8')
  assert.match(runtime, /initializeBackgroundJobs/)
  assert.match(runtime, /isBackupDue/)
  assert.match(runtime, /evaluateReminders/)
  assert.match(runtime, /canPlayFocusSound/)
  assert.match(runtime, /if \(payload === 'exit'\) await exitApplication\(checkpoint\)/)
})
test('database invalidates superseded save failures and ignores #close-dialog on exit', () => {
  const database = readFileSync('src/database.ts', 'utf8')
  assert.match(database, /let generation = 0/)

  const loadFn = database
    .split('export async function load()')[1]
    .split('export function showFailure')[0]
  assert.match(loadFn, /generation\+\+/)

  const saveFn = database
    .split('export async function save')[1]
    .split('export function syncVersion')[0]
  assert.match(saveFn, /const currentGen = generation/)
  assert.match(saveFn, /if \(currentGen === generation\) showFailure\(error\)/)

  const syncFn = database
    .split('export function syncVersion')[1]
    .split('export async function flush')[0]
  assert.match(syncFn, /generation\+\+/)

  const exitFn = database.split('export async function exitApplication')[1]
  assert.match(exitFn, /document\.querySelector\('dialog\[open\]:not\(#close-dialog\)'\)/)

  const app = readFileSync('src/App.svelte', 'utf8')
  assert.match(app, /<dialog[^>]*id="close-dialog"[^>]*bind:this=\{closeDialog\}/)
  assert.match(app, /onRestore=\{runRestore\}/)
})
test('runRestore serializes with timer/background ticks, flushes before restore, and syncs startup', () => {
  const runtime = readFileSync('src/runtime.svelte.ts', 'utf8')
  assert.match(runtime, /let restoring = false/)

  const updateFn = runtime.split('function update(')[1].split('export function startFocus')[0]
  assert.match(updateFn, /if \(restoring\) return/)

  const bgFn = runtime
    .split('export async function initializeBackgroundJobs()')[1]
    .split('export async function initializeTimer()')[0]
  assert.match(bgFn, /if \(restoring \|\| backgroundRunning\) return/)

  const initTimer = runtime.split('export async function initializeTimer()')[1]
  assert.match(initTimer, /if \(restoring \|\| !db\.focus\.active \|\| polling\) return/)

  const restoreFn = runtime
    .split('export async function runRestore(')[1]
    .split('export async function chooseCloseAction')[0]
  const checkpointIdx = restoreFn.indexOf('await checkpoint()')
  const restoringIdx = restoreFn.indexOf('restoring = true')
  const flushIdx = restoreFn.indexOf('await flush()')
  const invokeIdx = restoreFn.indexOf("'restore_backup'")
  const replaceIdx = restoreFn.indexOf('replaceWorkspace(')
  const startupIdx = restoreFn.indexOf("'set_startup_mode'")
  assert.ok(checkpointIdx >= 0)
  assert.ok(checkpointIdx < restoringIdx)
  assert.ok(restoringIdx < flushIdx)
  assert.ok(flushIdx < invokeIdx)
  assert.ok(invokeIdx < replaceIdx)
  assert.ok(replaceIdx < startupIdx)
  assert.match(restoreFn, /Could not save pending changes before restore\./)
  assert.match(restoreFn, /finally\s*\{\s*restoring = false\s*\}/)
})
test('Settings uses composite resource keys, guards relink/remove, handles dialog close and backup errors', () => {
  const settings = readFileSync('src/Settings.svelte', 'utf8')
  assert.match(
    settings,
    /function resourceKey\(item: ResourceRef\)[\s\S]*`\$\{item\.ownerType\}:\$\{item\.ownerId\}:\$\{item\.id\}`/,
  )
  assert.match(settings, /id: resourceKey\(item\)/)
  assert.match(settings, /missingSet\.has\(resourceKey\(item\)\)/)

  const refreshFn = settings
    .split('async function refreshBackups(')[1]
    .split('async function scanMissingResources(')[0]
  assert.match(refreshFn, /catch \(error\)[\s\S]*backups = \[\]/)
  assert.match(refreshFn, /return false/)
  assert.match(refreshFn, /return true/)

  const relinkFn = settings
    .split('async function relinkItem(')[1]
    .split('async function removeItemShortcut(')[0]
  assert.match(
    relinkFn,
    /if \(!applyResourceRelink\([^)]*\)\)[\s\S]*That shortcut is no longer available\./,
  )
  assert.match(relinkFn, /finally\s*\{[\s\S]*resourceBusy = false/)

  const removeFn = settings.split('async function removeItemShortcut(')[1].split('</script>')[0]
  assert.match(
    removeFn,
    /if \(!removeResourceShortcut\([^)]*\)\)[\s\S]*That shortcut is no longer available\./,
  )
  assert.match(removeFn, /finally\s*\{[\s\S]*resourceBusy = false/)

  assert.match(
    settings,
    /disabled=\{scanning \|\| resourceBusy\}[^>]*onclick=\{\(\) => void relinkItem/,
  )
  assert.match(
    settings,
    /disabled=\{scanning \|\| resourceBusy\}[^>]*onclick=\{\(\) => void removeItemShortcut/,
  )
  assert.match(
    settings,
    /<dialog[^>]*bind:this=\{restoreDialog\}[^>]*onclose=\{\(\) => \(pendingRestore = null\)\}/,
  )
  assert.match(settings, /formatTimestamp\(entry\.created_at, 'Unknown date'\)/)
})

test('custom integrated titlebar uses frameless window and respects close preferences', () => {
  const config = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'))
  assert.equal(config.app.windows[0].decorations, false)
  const cap = readFileSync('src-tauri/capabilities/main.json', 'utf8')
  for (const perm of [
    'core:window:allow-minimize',
    'core:window:allow-toggle-maximize',
    'core:window:allow-is-maximized',
    'core:window:allow-start-dragging',
  ]) {
    assert.match(cap, new RegExp(perm))
  }
  const app = readFileSync('src/App.svelte', 'utf8')
  assert.match(app, /data-tauri-drag-region/)
  assert.match(app, /async function closeWindow\(\)[^}]*getCurrentWindow\(\)[^}]*\.close\(\)/)
})
