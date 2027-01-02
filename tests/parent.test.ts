import test from 'node:test'
import assert from 'node:assert/strict'
import { createTask, assignParent, effectiveCategory } from '../src/tasks.ts'

test('task inherits project category unless overridden and cannot count twice', () => {
  const task = createTask('Report')
  const projects = [{ id: 'p', categoryId: 'study' }]
  assignParent(task, 'project:p')
  assert.equal(effectiveCategory(task, projects), 'study')
  task.categoryId = 'lab'
  assert.equal(effectiveCategory(task, projects), 'lab')
  assignParent(task, 'goal:g')
  assert.equal(task.projectId, undefined)
  assert.equal(task.goalId, 'g')
  assignParent(task, '')
  assert.equal(task.goalId, undefined)
})
