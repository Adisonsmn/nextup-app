import assert from 'node:assert/strict'
import test from 'node:test'
import { createGoal, createProject, type Workspace } from '../src/projects.ts'
import { createTask, statuses, type Task } from '../src/tasks.ts'
import { rank } from '../src/rank.ts'

const now = new Date(2027, 0, 1, 0, 1)

test('a long step still bounds the session when the task itself has no estimate', () => {
  const task = createTask('Report')
  task.steps = [{ id: 'draft', done: false, title: 'Draft', minutes: 90 }]
  task.next = 'Draft'
  const db = workspace(task)
  const [matched] = rank(db, { minutes: 15 }, now)
  assert.equal(matched.partial, true)
  assert.equal(matched.minutes, 15)
  assert.equal(matched.stepId, 'draft')
  task.next = 'Start writing'
  const [other] = rank(db, { minutes: 15 }, now)
  assert.equal(other.partial, true)
  assert.equal(other.minutes, 15)
  assert.equal(other.action, 'Start writing')
  assert.equal(other.stepId, undefined)
})

function workspace(...tasks: Task[]): Workspace {
  return { tasks, projects: [], goals: [], ideas: [] }
}

test('empty, paused, closed, trashed and blocked ancestors yield no candidates', () => {
  const db = workspace()
  assert.deepEqual(rank(db, {}, now), [])
  for (const status of statuses) {
    if (status !== 'To Do' && status !== 'In Progress')
      db.tasks.push({ ...createTask(status), status, followUp: '2026-12-31' })
  }
  db.tasks.push({ ...createTask('Trash'), deletedAt: 0 })
  const goal = createGoal('Study')
  goal.status = 'On Hold'
  const project = createProject('Exam')
  project.goalId = goal.id
  db.goals.push(goal)
  db.projects.push(project)
  db.tasks.push({ ...createTask('Read'), projectId: project.id })
  assert.deepEqual(rank(db, {}, now), [])
  goal.status = 'In Progress'
  project.status = 'Cancelled'
  assert.deepEqual(rank(db, {}, now), [])
})

test('neutral unknowns, priority and deterministic top three with two reasons', () => {
  const t = createTask('Write')
  const db = workspace(t)
  const [first] = rank(db, {}, now)
  assert.equal(first.score, 50)
  assert.equal(first.partial, false)
  assert.equal(first.minutes, undefined)
  assert.equal(first.reasons.length, 2)
  db.tasks.push(createTask('A'), createTask('B'), { ...createTask('C'), priority: 'High' })
  const before = structuredClone(db)
  const list = rank(db, {}, now)
  assert.equal(list.length, 3)
  assert.equal(list[0].task.title, 'C')
  assert.equal(list[0].score, 60)
  assert.deepEqual(db, before)
})

test('score ties use local deadline then oldest creation date', () => {
  const db = workspace(createTask('A'), createTask('B'), createTask('C'))
  const [a, b, c] = db.tasks
  a.due = '2027-01-01'
  b.due = c.due = '2026-12-31'
  b.created = '2026-12-30T01:00:00Z'
  c.created = '2026-12-29T01:00:00Z'
  const list = rank(db, {}, now)
  assert.deepEqual(
    list.map((item) => item.task.title),
    ['C', 'B', 'A'],
  )
  assert.match(list[0].reasons.join(' '), /overdue/i)
  assert.match(list[2].reasons.join(' '), /today/i)
})

test('time and energy changes reorder alternatives using a fitting open step', () => {
  const long = createTask('Report')
  long.minutes = 120
  long.energy = 'High'
  long.steps = [
    { id: 'done', title: 'Plan', done: true, minutes: 5 },
    { id: 'a', title: 'Read', done: false, minutes: 45 },
    { id: 'b', title: 'Draft', done: false, minutes: 30 },
  ]
  const short = createTask('Email')
  short.minutes = 15
  short.energy = 'Low'
  const db = workspace(short, long)
  assert.equal(rank(db, { minutes: 15, energy: 'High' }, now)[0].task, short)
  const [fit] = rank(db, { minutes: 30, energy: 'High' }, now)
  assert.equal(fit.stepId, 'b')
  assert.equal(fit.action, 'Draft')
  assert.equal(fit.minutes, 30)
  assert.equal(fit.partial, false)
  assert.equal(rank(db, { minutes: 30, energy: 'Low' }, now)[0].task, short)
  long.next = 'Outline the report'
  const [partial] = rank(workspace(long), { minutes: 10 }, now)
  assert.equal(partial.partial, true)
  assert.equal(partial.minutes, 10)
  assert.equal(partial.action, long.next)
})

test('project and inherited category preferences respect overrides and latest activity', () => {
  const p = createProject('Exam')
  p.categoryId = 'study'
  const a = createTask('A')
  a.projectId = p.id
  const b = createTask('B')
  b.categoryId = 'other'
  const db = workspace(b, a)
  db.projects.push(p)
  assert.equal(rank(db, { categoryId: 'study', projectId: p.id }, now)[0].task, a)
  a.categoryId = 'other'
  assert.equal(rank(db, { categoryId: 'study' }, now)[0].score, 45)
  b.lastWorked = '2026-12-01T12:00:00Z'
  assert.equal(rank(db, {}, now)[0].task, b)
})
