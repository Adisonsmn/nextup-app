import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createTask,
  startWorking,
  setStatus,
  taskProgress,
  expired,
  needsAttention,
  localDate,
  trashTask,
  restoreTask,
} from '../src/tasks.ts'

test('quick add requires only a nonblank title and leaves unknowns unset', () => {
  assert.throws(() => createTask('  '))
  const task = createTask('  Review ')
  assert.equal(task.title, 'Review')
  assert.equal(task.status, 'To Do')
  assert.notEqual(task.id, createTask(task.title).id)
  assert.deepEqual([task.minutes, task.due, task.energy], [undefined, undefined, undefined])
  startWorking(task)
  assert.equal(task.status, 'In Progress')
  assert.ok(task.lastWorked)
})
test('cancel preserves partial progress, Complete All closes all, reopen keeps steps', () => {
  const task = createTask('Report')
  task.steps = [
    { id: '1', title: 'Research', done: true },
    { id: '2', title: 'Write', done: false },
  ]
  const before = structuredClone(task)
  assert.equal(setStatus(task, 'Completed'), false)
  assert.deepEqual(task, before)
  assert.equal(taskProgress(task), 50)
  assert.equal(setStatus(task, 'Completed', true), true)
  assert.ok(task.completedAt)
  assert.equal(taskProgress(task), 100)
  setStatus(task, 'In Progress')
  assert.equal(task.completedAt, undefined)
  assert.ok(task.steps.every((s) => s.done))
})
test('waiting and on hold are due locally, resume, cancellation and completion clear reminders', () => {
  const today = localDate(new Date(2026, 0, 2, 0, 1))
  assert.equal(today, '2026-01-02')
  for (const status of ['Waiting', 'On Hold'] as const) {
    for (const target of ['In Progress', 'Cancelled', 'Completed'] as const) {
      const task = createTask('Report')
      setStatus(task, status)
      task.followUp = today
      assert.equal(needsAttention(task, '2026-01-01'), false)
      assert.equal(needsAttention(task, today), true)
      startWorking(task)
      assert.equal(task.status, status)
      setStatus(task, target)
      assert.equal(task.followUp, undefined)
      assert.equal(needsAttention(task, today), false)
    }
  }
})
test('trash keeps the group recoverable until 30 full days', () => {
  const task = createTask('Report')
  task.steps.push({ id: '1', title: 'Edit', done: true })
  const before = structuredClone(task)
  const day = 86400000
  trashTask(task, 0)
  assert.equal(expired(task, 29 * day), false)
  assert.equal(expired(task, 30 * day - 1), false)
  assert.equal(expired(task, 30 * day), true)
  assert.equal(restoreTask(task, 29 * day), true)
  assert.deepEqual(task, before)
  trashTask(task, 0)
  assert.equal(restoreTask(task, 30 * day), false)
})

test('pending Complete All keeps a waiting task unchanged', () => {
  const task = createTask('Needs approval')
  task.steps.push({ id: 'a', done: false, title: 'Verify' })
  setStatus(task, 'Waiting')
  task.followUp = '2026-12-31'
  const before = structuredClone(task)
  assert.equal(setStatus(task, 'Completed'), false)
  assert.deepEqual(task, before)
})
