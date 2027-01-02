import test from 'node:test'
import assert from 'node:assert/strict'
import { createTask } from '../src/tasks.ts'
import { snapshotSession, finishTask } from '../src/session.ts'

test('focus keeps original project and category after reassignment and requires explicit completion', () => {
  const task = createTask('Draft')
  task.projectId = 'p'
  task.steps.push({ title: 'Outline', id: '1', done: false })
  const session = snapshotSession(
    {
      tasks: [task],
      projects: [{ id: 'p', title: 'Study', categoryId: 'c' }],
      categories: [{ id: 'c', name: 'Lab' }],
    },
    'Stopwatch',
    '',
    task.id,
  )
  task.projectId = undefined
  finishTask(task, 'note', 'next', false)
  assert.equal(session.category, 'Lab')
  assert.equal(session.project, 'Study')
  assert.equal(task.note, 'note')
  assert.equal(task.steps[0].done, false)
  finishTask(task, '', '', true)
  assert.equal(task.steps[0].done, true)
  assert.equal(task.status, 'Completed')
})
