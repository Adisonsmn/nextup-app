import test from 'node:test'
import assert from 'node:assert/strict'
import { writer } from '../src/writer.ts'
test('async writes stay ordered, drain waits for durable save', async () => {
  const seen: string[] = []
  const w = writer(7, async (version, text) => {
    await new Promise((r) => setTimeout(r, 10))
    seen.push(version + text)
    return version + 1
  })
  const first = w.push('a')
  const next = w.push('b')
  await w.drain()
  await Promise.all([first, next])
  assert.deepEqual(seen, ['7a', '8b'])
})
test('on conflict fail closed and never overwrite newer changes', async () => {
  let calls = 0
  const w = writer(0, async () => {
    calls++
    throw Error('conflict')
  })
  await assert.rejects(w.push('first'))
  await assert.rejects(w.push('second'))
  assert.equal(calls, 1)
})
test('explicit retry saves latest snapshot after transient failure', async () => {
  const seen: string[] = []
  const w = writer(2, async (v, text) => {
    seen.push(text)
    if (seen.length === 1) throw Error('busy')
    return v + 1
  })
  await assert.rejects(w.push('a'))
  await assert.rejects(w.push('b'))
  await w.retry()
  await w.drain()
  assert.deepEqual(seen, ['a', 'b'])
})
