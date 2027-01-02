import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'

test('pausing edits a draft before persisting the new status', () => {
  const source = readFileSync('src/Tasks.svelte', 'utf8')
  const handler = source.split('aria-label="Task status"')[1].split('</select>')[0]
  assert.match(handler, /openEditor\(task, status\)\s*else changeStatus/)
  assert.match(source, /if \(pending\) setStatus\(draft, pending\)/)
})

test('confirmation closes before the callback can open another dialog', () => {
  const source = readFileSync('src/Tasks.svelte', 'utf8')
  const confirm = source.split('bind:this={confirmation}')[1].split('</dialog>')[0]
  assert.match(confirm, /type="button"[^]*confirmation\.close\(\)\s*apply\(\)/)
})

test('forced colors reserve the outline for keyboard focus', () => {
  const css = readFileSync('src/style.css', 'utf8')
  assert.match(css, /:focus-visible\s*\{[^}]*outline:/)
  const forced = css.split('@media (forced-colors: active)')[1]
  assert.match(forced, /\.nav\[aria-current\]\s*\{[^}]*border/)
  assert.doesNotMatch(forced, /\.nav\[aria-current\]\s*\{[^}]*outline:/)
})

for (const mode of ['light', 'dark']) {
  test(mode + ' theme text meets WCAG AA contrast', () => {
    const source = readFileSync('src/style.css', 'utf8')
    const css = source
      .split(mode === 'light' ? ':root {' : ":root[data-theme='dark'] {")[1]
      ?.split('}')[0]
    assert.ok(css, mode)
    function luminance(token: string) {
      const hex = css.match(new RegExp('--' + token + ': #([0-9a-f]{6});', 'i'))?.[1]
      assert.ok(hex, token)
      const [r, g, b] = [0, 2, 4].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    for (const surface of ['bg', 'panel', 'panel-2', 'yellow', 'green', 'lavender', 'pink']) {
      for (const text of ['ink', 'muted']) {
        const ratio = (luminance(surface) + 0.05) / (luminance(text) + 0.05)
        assert.ok(Math.max(ratio, 1 / ratio) >= 4.5, text + ' on ' + surface)
      }
    }
  })
}
