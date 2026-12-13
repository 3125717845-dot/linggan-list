const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

let workspace;
try { workspace = require('../workspace.cjs'); } catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  workspace = {};
}

test('选入今日、重排、移出和切换日期各自保留正确的顺序', () => {
  assert.equal(typeof workspace.applyAction, 'function', '需要实现工作区操作');
  const date = '2026-11-21';
  const next = '2026-11-22';
  let state = workspace.createDemo(date);
  const [first, second, third] = state.projects.map(project => project.id);
  const dispatch = action => { state = workspace.applyAction(state, { date, ...action }); };
  dispatch({ type: 'today.toggle', id: third });
  dispatch({ type: 'today.move', id: third, offset: -1 });
  assert.deepEqual(workspace.todayIds(state, date), [first, third, second]);
  dispatch({ type: 'today.move', id: first, offset: -1 });
  assert.deepEqual(workspace.todayIds(state, date), [first, third, second]);
  dispatch({ type: 'today.toggle', id: first });
  dispatch({ type: 'today.toggle', id: first, date: next });
  assert.deepEqual(workspace.todayIds(state, date), [third, second]);
  assert.deepEqual(workspace.todayIds(state, next), [first]);
});

test('执行项勾选更新子目标进度，子目标也可以批量更新执行项', () => {
  assert.equal(typeof workspace.applyAction, 'function', '需要实现工作区操作');
  const state = workspace.createDemo('2026-11-21');
  const project = state.projects[0];
  const goal = project.goals[1];
  const ids = { projectId: project.id, goalId: goal.id };
  const all = workspace.applyAction(state, { ...ids, type: 'goal.toggle' });
  assert.equal(workspace.goalDone(all.projects[0].goals[1]), true);
  const partial = workspace.applyAction(all, { ...ids, type: 'step.toggle', id: goal.steps[0].id });
  assert.equal(workspace.goalDone(partial.projects[0].goals[1]), false);
  assert.equal(workspace.goalDone(all.projects[0].goals[1]), true);
  assert.doesNotThrow(() => workspace.validateState(JSON.parse(JSON.stringify(partial))));
});

test('移除项目时从所有日期的安排中移出该项目', () => {
  const date = '2026-11-21';
  const next = '2026-11-22';
  let state = workspace.createDemo(date);
  const [first, second] = state.projects.map(project => project.id);
  state = workspace.applyAction(state, { type: 'today.toggle', id: first, date: next });
  state = workspace.applyAction(state, { type: 'project.remove', id: first });
  assert.deepEqual(workspace.todayIds(state, date), [second]);
  assert.deepEqual(workspace.todayIds(state, next), []);
});

test('灵感可以编辑，置顶层级可以持久化，损坏的备份会被拒绝', () => {
  assert.equal(typeof workspace.applyAction, 'function', '需要实现工作区操作');
  let state = workspace.createDemo('2026-11-21');
  state = workspace.applyAction(state, { type: 'idea.save', id: 'test', title: '   测试灵感 ', note: '灵感备注' });
  state = workspace.applyAction(state, { type: 'idea.save', id: 'test', title: '更新灵感', note: '新备注' });
  state = workspace.applyAction(state, { type: 'depth.set', depth: 3 });
  assert.equal(state.ideas.filter(idea => idea.id === 'test').length, 1);
  assert.equal(state.ideas.find(idea => idea.id === 'test').title, '更新灵感');
  assert.equal(workspace.validateState(JSON.parse(JSON.stringify(state))).depth, 3);
  assert.throws(() => workspace.validateState({ version: 1, projects: [] }), /备份/);
});

test('回顾保存当天最终清单，之后修改不会改写已结束日期', () => {
  const yesterday = '2026-11-21';
  const today = '2026-11-22';
  let state = workspace.createDemo(yesterday);
  const project = state.projects[0];
  const goal = project.goals[1];
  const step = goal.steps[0];

  state = workspace.applyAction(state, { type: 'step.toggle', projectId: project.id, goalId: goal.id, id: step.id, date: yesterday }, yesterday);
  const savedYesterday = structuredClone(state.reviews[yesterday]);
  assert.equal(savedYesterday.projects[0].id, project.id);
  assert.equal(savedYesterday.projects[0].goals[1].steps[0].done, false);

  state = workspace.applyAction(state, { type: 'today.toggle', id: project.id, date: today }, today);
  state = workspace.applyAction(state, { type: 'step.toggle', projectId: project.id, goalId: goal.id, id: step.id, date: today }, today);
  assert.deepEqual(state.reviews[yesterday], savedYesterday);
  assert.equal(state.reviews[today].projects[0].goals[1].steps[0].done, true);
  assert.doesNotThrow(() => workspace.validateState(JSON.parse(JSON.stringify(state))));
});

test('旧备份可读，初始化回顾只会创建当前日期快照', () => {
  const state = workspace.createDemo('2026-11-21');
  const legacyState = structuredClone(state);
  delete legacyState.reviews;
  workspace.validateState(legacyState);
  assert.deepEqual(legacyState.reviews, {});

  const initialized = workspace.ensureReview(legacyState, '2026-11-22');
  assert.equal(initialized['2026-11-22'].projects.length, 0);
  assert.equal(initialized['2026-11-21'], undefined);
});

test('手动归档项目会移出计划并保留历史回顾，恢复后回到当前项目', () => {
  const priorDay = '2026-11-20';
  const today = '2026-11-21';
  const tomorrow = '2026-11-22';
  let state = workspace.createDemo(priorDay);
  const project = state.projects[0];
  state = workspace.applyAction(state, { type: 'today.toggle', id: 'film', date: today }, today);
  state = workspace.applyAction(state, { type: 'today.toggle', id: project.id, date: today }, today);
  state = workspace.applyAction(state, { type: 'today.toggle', id: project.id, date: tomorrow }, today);
  const historicalReview = structuredClone(state.reviews[priorDay]);

  state = workspace.applyAction(state, { type: 'project.archive', id: project.id, date: today }, today);
  assert.equal(state.projects[0].archived, true);
  assert.deepEqual(workspace.todayIds(state, today), ['film']);
  assert.deepEqual(workspace.todayIds(state, tomorrow), []);
  assert.deepEqual(state.reviews[priorDay], historicalReview);

  state = workspace.applyAction(state, { type: 'project.restore', id: project.id, date: today }, today);
  assert.equal(state.projects[0].archived, false);
  assert.deepEqual(workspace.todayIds(state, today), ['film']);
  assert.deepEqual(workspace.todayIds(state, tomorrow), []);
});

test('旧项目数据迁移为未归档状态', () => {
  const state = workspace.createDemo('2026-11-21');
  for (const project of state.projects) delete project.archived;
  workspace.validateState(state);
  assert.ok(state.projects.every(project => project.archived === false));
});

test('永久删除项目会清理计划引用并保留已经结束日期的回顾快照', () => {
  const priorDay = '2026-11-20';
  const today = '2026-11-21';
  let state = workspace.createDemo(priorDay);
  const project = state.projects[0];
  const previousReview = structuredClone(state.reviews[priorDay]);
  state = workspace.applyAction(state, { type: 'today.toggle', id: project.id, date: today }, today);

  state = workspace.applyAction(state, { type: 'project.delete', id: project.id, date: today }, today);

  assert.equal(state.projects.some(item => item.id === project.id), false);
  assert.deepEqual(workspace.todayIds(state, today), []);
  assert.deepEqual(workspace.todayIds(state, priorDay), ['film']);
  assert.deepEqual(state.reviews[priorDay], previousReview);
  assert.doesNotThrow(() => workspace.validateState(JSON.parse(JSON.stringify(state))));
});

test('共享工作区核心可在浏览器环境挂载并沿用现有数据规则', () => {
  const browser = { structuredClone };
  vm.runInNewContext(fs.readFileSync(require.resolve('../mobile/workspace-core.js'), 'utf8'), browser);
  assert.equal(typeof browser.workspaceCore.createDemo, 'function');
  const state = browser.workspaceCore.createDemo('2026-11-21');
  assert.deepEqual(Array.from(state.plans['2026-11-21']), ['portfolio', 'film']);
  assert.equal(state.reviews['2026-11-21'].projects[0].title, '个人作品集');
});
