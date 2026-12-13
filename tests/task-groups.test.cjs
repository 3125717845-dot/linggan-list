const assert = require('node:assert/strict');
const test = require('node:test');

let taskGroups;
try { taskGroups = require('../mobile/task-groups.js'); } catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  taskGroups = {};
}

test('项目详情把已完成子目标分组，部分完成的执行项仍留在原子目标下', () => {
  assert.equal(typeof taskGroups.partitionGoals, 'function', '需要实现完成任务分组');
  assert.equal(typeof taskGroups.partitionSteps, 'function', '需要实现执行项分组');
  const active = { id: 'active', done: false, steps: [
    { id: 'open', done: false },
    { id: 'closed', done: true },
  ] };
  const complete = { id: 'complete', done: false, steps: [{ id: 'last', done: true }] };
  const project = { goals: [active, complete] };

  const groups = taskGroups.partitionGoals(project);
  assert.deepEqual(groups.active, [active]);
  assert.deepEqual(groups.completed, [complete]);
  assert.deepEqual(taskGroups.partitionSteps(active), {
    active: [{ id: 'open', done: false }],
    completed: [{ id: 'closed', done: true }],
  });
  assert.equal(complete.done, false);
  assert.deepEqual(complete.steps, [{ id: 'last', done: true }]);
});

test('已完成计数只计算手动归档的大项目并按大项目整理子目标', () => {
  assert.equal(typeof taskGroups.collectArchived, 'function', '需要实现已归档大项目清单');
  assert.equal(typeof taskGroups.activeProjects, 'function', '需要筛出当前项目');
  assert.equal(typeof taskGroups.archivedProjectCount, 'function', '需要按大项目计算已完成数量');
  const projects = [
    { id: 'one', title: '项目一', archived: true, goals: [
      { id: 'active', title: '进行中', done: false, steps: [
        { id: 'done-step', title: '已完成执行项', done: true },
        { id: 'todo-step', title: '未完成执行项', done: false },
      ] },
      { id: 'done', title: '已完成子目标', done: true, steps: [] },
    ] },
    { id: 'two', title: '项目二', archived: false, goals: [{ id: 'todo', title: '未完成子目标', done: false, steps: [] }] },
  ];
  const result = taskGroups.collectArchived(projects);
  assert.deepEqual(result.map(item => item.project.title), ['项目一']);
  assert.deepEqual(result[0].goals.map(goal => goal.title), ['进行中', '已完成子目标']);
  assert.equal(taskGroups.archivedProjectCount(projects), 1);
  assert.deepEqual(taskGroups.activeProjects(projects).map(project => project.title), ['项目二']);
});
