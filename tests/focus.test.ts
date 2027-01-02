import assert from 'node:assert/strict'
import test from 'node:test'
import {
  advance,
  continueTimer,
  createTimer,
  defaults,
  displayTime,
  recover,
  resolveIdle,
  toggle,
  validPreset,
  type Sample,
} from '../src/focus.ts'

const minute = 60000
function at(time: number, idle = 0): Sample {
  return [time * minute, time * minute, idle * minute]
}
const preset = { ...defaults()[0], focus: 2, short: 1, long: 3, interval: 2, auto: false }

test('preset validation and immutable snapshot for active timers', () => {
  assert.ok(defaults().length > 1)
  assert.ok(defaults().every(validPreset))
  assert.equal(validPreset({ ...preset, interval: 1.5 }), false)
  assert.equal(validPreset({ ...preset, focus: 0 }), false)
  const selected = { ...preset }
  const t = createTimer('Pomodoro', 0, selected, at(0))
  selected.focus = 12
  assert.equal(t.preset.focus, 2)
  assert.throws(() => createTimer('Countdown', 0, preset, at(0)))
})

test('pause excludes elapsed time, repeated samples are idempotent and idle can be disabled', () => {
  const t = createTimer('Stopwatch', 0, preset, at(1))
  advance(t, at(5), 10)
  toggle(t, at(5))
  advance(t, at(10), 10)
  toggle(t, at(11))
  advance(t, at(71, 60), 0)
  advance(t, at(71, 60), 0)
  assert.equal(t.elapsed, 64 * minute)
  assert.equal(displayTime(t), '01:04:00')
  assert.equal(t.idlePending, 0)
})

test('countdown caps overtime, extension and breaks preserve only focus time', () => {
  const t = createTimer('Countdown', 5, preset, at(0))
  advance(t, at(7), 0)
  assert.equal(t.elapsed, 5 * minute)
  assert.equal(t.finished, true)
  assert.equal(t.running, false)
  assert.equal(displayTime(t), '00:00:00')
  continueTimer(t, at(8), 'extend')
  assert.equal(displayTime(t), '00:15:00')
  advance(t, at(24), 0)
  continueTimer(t, at(25), 'break')
  advance(t, at(27), 0)
  assert.equal(t.elapsed, 20 * minute)
  continueTimer(t, at(28), 'restart')
  assert.equal(displayTime(t), '00:05:00')
})

test('manual Pomodoro waits at boundaries and auto mode handles delayed ticks and long breaks', () => {
  const t = createTimer('Pomodoro', 0, preset, at(0))
  advance(t, at(4), 0)
  assert.equal(t.elapsed, 2 * minute)
  assert.equal(t.finished, true)
  continueTimer(t, at(5), 'next')
  assert.equal(t.phase, 'Short Break')
  advance(t, at(6), 0)
  assert.equal(t.elapsed, 2 * minute)
  const auto = createTimer('Pomodoro', 0, { ...preset, auto: true }, at(0))
  advance(auto, at(6), 0)
  assert.equal(auto.phase, 'Long Break')
  assert.equal(auto.elapsed, 4 * minute)
  assert.equal(auto.rounds, 2)
  assert.equal(displayTime(auto), '00:02:00')
  advance(auto, at(9), 0)
  assert.equal(auto.phase, 'Focus')
  assert.equal(auto.elapsed, 5 * minute)
})

test('idle time already counted is reversible and never exceeds remaining countdown', () => {
  for (const keep of [true, false]) {
    const t = createTimer('Countdown', 20, preset, at(0))
    advance(t, at(4), 10)
    advance(t, at(12, 8), 10)
    advance(t, at(14, 10), 10)
    advance(t, at(32, 28), 10)
    assert.equal(t.idlePending, 16 * minute)
    assert.equal(t.elapsed, 4 * minute)
    advance(t, at(35), 10)
    resolveIdle(t, keep, at(36))
    resolveIdle(t, keep, at(37))
    assert.equal(t.elapsed, (keep ? 20 : 4) * minute)
    assert.equal(t.idlePending, 0)
    assert.equal(t.finished, keep)
    assert.equal(t.running, false)
  }
})

test('idle after resume cannot remove earlier work, sleep and recovery exclude downtime', () => {
  const t = createTimer('Stopwatch', 0, preset, at(0))
  advance(t, at(5), 1)
  toggle(t, at(5))
  toggle(t, at(20))
  advance(t, at(22, 17), 1)
  assert.equal(t.idlePending, 2 * minute)
  resolveIdle(t, false, at(23))
  toggle(t, at(24))
  advance(t, [84 * minute, 24 * minute, 60 * minute], 1)
  assert.equal(t.elapsed, 5 * minute)
  assert.equal(t.running, false)
  toggle(t, at(85))
  const restored = JSON.parse(JSON.stringify(t))
  recover(restored, at(1))
  assert.equal(restored.running, false)
  assert.equal(restored.elapsed, 5 * minute)
  toggle(restored, at(2))
  advance(restored, at(3), 10)
  assert.equal(restored.elapsed, 6 * minute)
})

test('Pomodoro auto mode resolves idle crossing from break into focus without double-counting', () => {
  const auto = createTimer('Pomodoro', 0, { ...preset, auto: true }, at(0))
  advance(auto, at(2), 2)
  assert.equal(auto.phase, 'Short Break')
  assert.equal(auto.elapsed, 2 * minute)

  advance(auto, at(2.5), 2)
  assert.equal(auto.phase, 'Short Break')
  assert.equal(auto.position, 0.5 * minute)

  advance(auto, at(4.5, 2.5), 2)
  assert.equal(auto.phase, 'Focus')
  assert.equal(auto.position, 0)
  assert.equal(auto.elapsed, 2 * minute)
  assert.equal(auto.idlePending, 1.5 * minute)
  assert.equal(auto.trackingIdle, true)
  assert.equal(auto.running, false)

  resolveIdle(auto, true, at(5))
  resolveIdle(auto, true, at(6))
  assert.equal(auto.phase, 'Focus')
  assert.equal(auto.idlePending, 0)
  assert.equal(auto.trackingIdle, false)
  assert.equal(auto.running, false)
  assert.equal(auto.position, 1.5 * minute)
  assert.equal(auto.elapsed, 3.5 * minute)
})
