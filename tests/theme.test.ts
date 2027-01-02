import assert from 'node:assert/strict'
import test from 'node:test'
import { get } from 'svelte/store'
import { createTheme } from '../src/theme.ts'

function view(initial: string | null, blocked = false) {
  let stored = initial
  let sync: (event: Pick<StorageEvent, 'key' | 'newValue'>) => void = () => {}
  const root = { dataset: {} as DOMStringMap }
  const theme = createTheme(
    {
      get localStorage() {
        if (blocked) throw new Error('Unavailable')
        return {
          getItem: () => stored,
          setItem(key: string, value: string) {
            assert.equal(key, 'nextup.theme')
            stored = value
          },
        }
      },
      addEventListener(_, listener) {
        sync = listener
      },
    },
    root,
  )
  return { theme, root, stored: () => stored, sync }
}

test('theme defaults to light and survives toggles and restart', () => {
  const a = view(null)
  assert.equal(get(a.theme), 'light')
  a.theme.toggle()
  assert.equal(a.root.dataset.theme, 'dark')
  const b = view(a.stored())
  assert.equal(get(b.theme), 'dark')
  b.theme.toggle()
  assert.equal(b.stored(), 'light')
})

test('widget follows other windows without writing back', () => {
  const a = view('invalid')
  assert.equal(get(a.theme), 'light')
  a.sync({ key: 'nextup.theme', newValue: 'dark' })
  a.sync({ key: 'other', newValue: 'light' })
  assert.equal(get(a.theme), 'dark')
  assert.equal(a.root.dataset.theme, 'dark')
  assert.equal(a.stored(), 'invalid')
  a.sync({ key: null, newValue: null })
  assert.equal(get(a.theme), 'light')
})

test('switch still works in memory when storage is unavailable', () => {
  const a = view(null, true)
  a.theme.toggle()
  assert.equal(get(a.theme), 'dark')
})
