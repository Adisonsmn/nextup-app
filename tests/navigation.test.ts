import assert from 'node:assert/strict'
import test from 'node:test'
import { pages, resolvePage, isQuickAdd, listPositions } from '../src/navigation.ts'

test('sidebar keeps the approved order and unique internal routes', () => {
  assert.deepEqual(
    pages.map((p) => p.label),
    [
      'Today',
      'Tasks',
      'Projects',
      'Goals',
      'Ideas',
      'Focus Mode',
      'Insights',
      'Lab Assistant',
      'Trash',
      'Settings',
    ],
  )
  for (const page of pages) assert.equal(resolvePage('#' + page.id), page)
})

test('startup and unknown destinations open Today', () => {
  for (const hash of ['', '#', '#unknown']) assert.equal(resolvePage(hash).id, 'today')
})

test('Ctrl+N triggers Quick Add once, excluding modified or consumed key events', () => {
  const key = {
    key: 'n',
    ctrlKey: true,
    altKey: false,
    shiftKey: false,
    metaKey: false,
    repeat: false,
    isComposing: false,
    defaultPrevented: false,
  }
  assert.ok(isQuickAdd(key))
  for (const change of [
    { key: 'k' },
    { ctrlKey: false },
    { altKey: true },
    { shiftKey: true },
    { metaKey: true },
    { repeat: true },
    { isComposing: true },
    { defaultPrevented: true },
  ]) {
    assert.equal(isQuickAdd({ ...key, ...change }), false)
  }
})

test('workspace lists remember independent scroll positions across details', () => {
  const scroll = listPositions()
  scroll.leave('#projects', 285)
  scroll.leave('#projects/one', 0)
  scroll.leave('#tasks', 75)
  assert.equal(scroll.enter('#projects'), 285)
  assert.equal(scroll.enter('#tasks'), 75)
  assert.equal(scroll.enter('#ideas/one'), 0)
})
import { workRoute } from '../src/navigation.ts'

test('starting a recommendation preserves the selected subtask', () => {
  assert.equal(workRoute('a', 'b'), 'tasks/a/b')
  assert.equal(workRoute('a'), 'tasks/a')
})
