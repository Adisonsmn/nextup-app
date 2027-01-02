export type Mode = 'Stopwatch' | 'Countdown' | 'Pomodoro'
export type Sample = [uptime: number, awake: number, idle: number]

export interface Preset {
  id: string
  name: string
  focus: number
  short: number
  long: number
  interval: number
  auto: boolean
  sound: boolean
}

export interface Timer {
  mode: Mode
  preset: Preset
  running: boolean
  phase: 'Focus' | 'Short Break' | 'Long Break'
  finished: boolean
  elapsed: number
  idlePending: number
  duration: number
  position: number
  rounds: number
  sample: Sample
  countdown: number
  continuous: number
  trackingIdle: boolean
}

const minute = 60000

export function defaults(): Preset[] {
  const common = { interval: 4, auto: false, sound: true }
  return [
    { ...common, id: 'classic', name: 'Classic', focus: 25, short: 5, long: 15 },
    { ...common, id: 'deep', name: 'Deep work', focus: 50, short: 10, long: 30 },
    { ...common, id: 'sprint', name: 'Quick sprint', focus: 15, short: 3, long: 10 },
  ]
}

function validMinutes(value: number) {
  return Number.isFinite(value * minute) && value * minute >= 1
}

export function validPreset(p: Preset) {
  return !!(
    p.id.trim() &&
    p.name.trim() &&
    [p.focus, p.short, p.long].every(validMinutes) &&
    Number.isSafeInteger(p.interval) &&
    p.interval > 0
  )
}

export function createTimer(mode: Mode, minutes: number, preset: Preset, sample: Sample): Timer {
  if (!validPreset(preset)) throw Error('Choose a valid focus preset.')
  if (mode === 'Countdown' && !validMinutes(minutes)) throw Error('Enter a positive duration.')
  const countdown = mode === 'Countdown' ? minutes * minute : 0
  return {
    mode,
    preset: { ...preset },
    running: true,
    phase: 'Focus',
    finished: false,
    elapsed: 0,
    idlePending: 0,
    duration: mode === 'Pomodoro' ? preset.focus * minute : countdown,
    position: 0,
    rounds: 0,
    sample,
    countdown,
    continuous: 0,
    trackingIdle: false,
  }
}

function begin(t: Timer, phase: Timer['phase'], duration: number) {
  t.phase = phase
  t.duration = duration
  t.position = 0
  t.continuous = 0
  t.running = true
  t.finished = false
}

function next(t: Timer) {
  if (t.phase !== 'Focus') {
    begin(t, 'Focus', t.mode === 'Pomodoro' ? t.preset.focus * minute : t.countdown)
  } else if (t.mode === 'Pomodoro' && t.rounds % t.preset.interval === 0) {
    begin(t, 'Long Break', t.preset.long * minute)
  } else {
    begin(t, 'Short Break', t.preset.short * minute)
  }
}

export function continueTimer(
  t: Timer,
  sample: Sample,
  action: 'extend' | 'restart' | 'break' | 'next',
) {
  if (!t.finished || t.idlePending) return
  t.sample = sample
  if (action === 'extend') begin(t, 'Focus', 15 * minute)
  else if (action === 'restart')
    begin(t, 'Focus', t.mode === 'Pomodoro' ? t.preset.focus * minute : t.countdown)
  else next(t)
}

function remaining(t: Timer) {
  return t.duration ? t.duration - t.position : Infinity
}

function count(t: Timer, delta: number) {
  while (delta > 0 && t.running) {
    const consumed = Math.min(delta, remaining(t))
    t.position += consumed
    t.continuous += consumed
    if (t.phase === 'Focus') t.elapsed += consumed
    delta -= consumed
    if (remaining(t) > 0) break
    if (t.phase === 'Focus') t.rounds++
    t.running = false
    t.finished = true
    if (t.mode === 'Pomodoro' && t.preset.auto) next(t)
  }
}

export function recover(t: Timer, sample: Sample) {
  t.sample = sample
  t.running = false
  t.continuous = 0
  t.trackingIdle = false
}

export function toggle(t: Timer, sample: Sample) {
  if (t.finished || t.idlePending) return
  if (t.running) count(t, Math.max(0, sample[1] - t.sample[1]))
  t.sample = sample
  t.continuous = 0
  t.running = !t.finished && !t.running
}

export function advance(t: Timer, sample: Sample, idleMinutes: number) {
  const [uptime, awake, idle] = sample
  const [lastUptime, lastAwake, lastIdle] = t.sample
  const delta = awake - lastAwake
  t.sample = sample
  // GetTickCount64 and unbiased time have different clock resolutions.
  if (delta < 0 || uptime < lastUptime || uptime - lastUptime - delta > 1000) {
    recover(t, sample)
    return
  }
  if (t.trackingIdle) {
    if (idle < lastIdle) t.trackingIdle = false
    else t.idlePending = Math.min(remaining(t), t.idlePending + delta)
    return
  }
  if (!t.running) return
  if (idleMinutes <= 0 || idle < idleMinutes * minute) {
    count(t, delta)
    return
  }
  // Rewind previously counted idle only as far as this uninterrupted phase.
  const rewind = Math.min(t.continuous, Math.max(0, idle - delta))
  t.position -= rewind
  t.continuous -= rewind
  if (t.phase === 'Focus') t.elapsed -= rewind
  count(t, Math.max(0, delta - idle))
  let pending = Math.min(idle, delta) + rewind
  if (t.phase !== 'Focus') {
    const rest = Math.min(pending, remaining(t))
    count(t, rest)
    pending -= rest
  }
  if (t.running && pending > 0) {
    t.idlePending = Math.min(remaining(t), pending)
    t.trackingIdle = true
    t.running = false
  }
}

export function resolveIdle(t: Timer, keep: boolean, sample: Sample) {
  if (!t.idlePending) return
  if (keep) {
    t.running = true
    count(t, t.idlePending)
  }
  t.idlePending = 0
  recover(t, sample)
}

export function displayTime(t: Timer) {
  const seconds = t.duration ? Math.ceil(remaining(t) / 1000) : Math.floor(t.position / 1000)
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((value) => String(value).padStart(2, '0'))
    .join(':')
}
