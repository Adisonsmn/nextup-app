import assert from 'node:assert/strict'
import test from 'node:test'
import { createTask, setStatus } from '../src/tasks.ts'
import {
  convertIdea,
  createGoal,
  createIdea,
  createProject,
  goalProgress,
  projectProgress,
  purgeWorkspace,
  removeItem,
  restoreItem,
  trashItem,
  type Workspace,
} from '../src/projects.ts'

function fixture() {
  const goal = createGoal('Graduation')
  const project = createProject('Thesis')
  project.goalId = goal.id
  const child = createTask('Draft')
  child.projectId = project.id
  child.steps = [
    { id: '1', title: 'Outline', done: true },
    { id: '2', title: 'Write', done: false },
  ]
  const direct = createTask('Enroll')
  direct.goalId = goal.id
  setStatus(direct, 'Completed')
  const db: Workspace = {
    tasks: [child, direct],
    projects: [project],
    goals: [goal],
    ideas: [],
  }
  return { db, goal, project, child, direct }
}

test('automatic goals average direct members once and exclude inactive members', () => {
  const { db, goal, project, child, direct } = fixture()
  child.goalId = goal.id
  assert.equal(projectProgress(db, project), 50)
  assert.equal(goalProgress(db, goal), 75)
  setStatus(child, 'Cancelled')
  assert.equal(goalProgress(db, goal), 50)
  project.status = 'Cancelled'
  assert.equal(goalProgress(db, goal), 100)
  trashItem(db, direct)
  assert.equal(goalProgress(db, goal), 0)
})

test('manual and numeric goals stay within bounds', () => {
  const { db, goal } = fixture()
  goal.mode = 'Manual'
  goal.value = 35
  assert.equal(goalProgress(db, goal), 35)
  goal.mode = 'Numeric'
  goal.target = 50
  assert.equal(goalProgress(db, goal), 70)
  goal.target = 20
  assert.equal(goalProgress(db, goal), 100)
  goal.target = 0
  assert.equal(goalProgress(db, goal), 0)
})

test('project deletion only groups active children and preserves earlier trash', () => {
  const { db, goal, project, child, direct } = fixture()
  direct.projectId = project.id
  delete direct.goalId
  trashItem(db, direct, 1)
  trashItem(db, project, 2)
  assert.equal(child.trashGroup, project.id)
  assert.equal(goalProgress(db, goal), 0)
  assert.equal(restoreItem(db, project, 3), '')
  assert.equal(goalProgress(db, goal), 50)
  assert.equal(direct.deletedAt, 1)
  trashItem(db, project, 4)
  removeItem(db, project)
  assert.deepEqual(db.tasks, [direct])
  assert.equal(direct.projectId, undefined)
})

test('goal restore preserves reassignment and restores uncontested links', () => {
  const { db, goal, project, child, direct } = fixture()
  trashItem(db, goal)
  assert.equal(project.goalId, undefined)
  assert.equal(direct.goalId, undefined)
  assert.equal(child.projectId, project.id)
  direct.projectId = project.id
  assert.ok(restoreItem(db, goal))
  assert.equal(project.goalId, goal.id)
  assert.equal(direct.goalId, undefined)
  assert.equal(direct.projectId, project.id)
})

test('expiry removes a whole project after exactly 30 days', () => {
  const { db, project, direct } = fixture()
  trashItem(db, project, 0)
  const limit = 30 * 86400000
  assert.equal(purgeWorkspace(db, limit - 1), false)
  assert.ok(restoreItem(db, project, limit))
  assert.equal(purgeWorkspace(db, limit), true)
  assert.deepEqual(db.tasks, [direct])
  assert.deepEqual(db.projects, [])
})

test('conversion moves metadata and references once to either destination', () => {
  for (const type of ['project', 'task'] as const) {
    const { db } = fixture()
    const idea = createIdea(' Proposal ')
    idea.categoryId = 'lab'
    idea.description = 'Outline'
    idea.resources = [{ id: 'x', title: 'Notes', target: 'D:/大学/Notes 1' }]
    db.ideas.push(idea)
    const item = convertIdea(db, idea, type)
    assert.equal(item.title, 'Proposal')
    assert.equal(item.description, 'Outline')
    assert.equal(item.categoryId, 'lab')
    assert.deepEqual(item.resources, idea.resources)
    assert.equal(db.ideas.length, 0)
    assert.throws(() => convertIdea(db, idea, type))
    assert.equal(db.tasks.length + db.projects.length, 4)
  }
})
