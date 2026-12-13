'use strict';

const root = document.querySelector('#app');
const editor = document.querySelector('#editor');
const form = document.querySelector('#editor-form');
const notice = document.querySelector('#notice');
const backupFile = document.querySelector('#backup-file');
const storageKey = 'linggan-mobile-workspace-v1';
const navItems = [
  ['today', 'calendar-days', '今日'],
  ['projects', 'folder-kanban', '项目'],
  ['ideas', 'lightbulb', '灵感'],
  ['review', 'history', '回顾'],
  ['archive', 'archive', '归档'],
];
const layerNames = ['项目', '子目标', '执行项'];
const labelFor = { project: '项目', goal: '子目标', step: '执行项', idea: '灵感' };
let state;
let view = 'today';
let selectedProjectId;
let todayDepth = 2;
let reviewDate = localDay();
let editing;
let noticeTimer;
let backupMenuOpen = false;
let pendingDeleteId;
const expanded = new Set();

function localDay() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(value => String(value).padStart(2, '0')).join('-');
}

function dateLabel(value = localDay()) {
  return new Date(`${value}T12:00:00`).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });
}

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const icon = name => `<i class="icon-${name}" aria-hidden="true"></i>`;
const done = workspaceCore.goalDone;
const todayIds = () => workspaceCore.todayIds(state, localDay());
const activeProjects = () => taskGroups.activeProjects(state.projects);

function saveLocal() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    return true;
  } catch {
    showNotice('设备空间不足，暂时无法保存。请先导出 JSON 备份。');
    return false;
  }
}

function showNotice(message) {
  notice.textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.textContent = ''; }, 3200);
}

function apply(action) {
  try {
    const next = workspaceCore.applyAction(state, { date: localDay(), ...action }, localDay());
    if (next === state) return false;
    state = next;
    saveLocal();
    render();
    return true;
  } catch (error) {
    showNotice(error.message || '没有保存成功，请重试。');
    return false;
  }
}

function button(action, label, symbol, attributes = '') {
  return `<button type="button" class="icon-button" aria-label="${esc(label)}" title="${esc(label)}" data-action="${action}" ${attributes}>${icon(symbol)}</button>`;
}

function checkbox(action, ids, title, checked, mixed = false) {
  const attrs = Object.entries(ids).filter(([, value]) => value !== undefined).map(([key, value]) => `data-${key}="${esc(value)}"`).join(' ');
  return `<input class="check" type="checkbox" aria-label="${esc(title)}" data-action="${action}" ${checked ? 'checked' : ''} ${mixed ? 'data-mixed="true"' : ''} ${attrs}>`;
}

function projectBadge(project) {
  return `<span class="project-badge ${esc(project.color)}">${icon('folder')}</span>`;
}

function completedSteps(goal) {
  return goal.steps.filter(step => step.done);
}

function progress(project) {
  const total = project.goals.length;
  const complete = project.goals.filter(done).length;
  return { complete, total, percent: total ? Math.round(complete / total * 100) : 0 };
}

function renderHeader(title, subtitle = '', right = '') {
  return `<header class="topbar"><div class="topbar-copy"><h1>${title}</h1>${subtitle ? `<p>${subtitle}</p>` : ''}</div>${right}</header>`;
}

function renderBottomNav() {
  return `<nav class="bottom-nav" aria-label="主要导航">${navItems.map(([key, symbol, label]) => `<button class="tab ${view === key ? 'active' : ''}" data-view="${key}" ${view === key ? 'aria-current="page"' : ''}>${icon(symbol)}<span>${label}</span>${key === 'archive' && taskGroups.archivedProjectCount(state.projects) ? `<b>${taskGroups.archivedProjectCount(state.projects)}</b>` : ''}</button>`).join('')}</nav>`;
}

function renderProjectRow(project, { planIndex, showMove = false, compact = false } = {}) {
  const { complete, total, percent } = progress(project);
  const goals = project.goals;
  const isExpanded = expanded.has(`project/${project.id}`);
  const actions = showMove ? `<div class="reorder"><button class="icon-button" aria-label="上移${esc(project.title)}" data-action="move" data-id="${esc(project.id)}" data-offset="-1" ${planIndex === 0 ? 'disabled' : ''}>${icon('chevron-up')}</button><button class="icon-button" aria-label="下移${esc(project.title)}" data-action="move" data-id="${esc(project.id)}" data-offset="1" ${planIndex === todayIds().length - 1 ? 'disabled' : ''}>${icon('chevron-down')}</button></div>` : '';
  return `<article class="project-card ${compact ? 'compact' : ''}">
    <div class="project-card-head">
      <button class="project-open" data-action="project-open" data-id="${esc(project.id)}" aria-label="打开${esc(project.title)}">${projectBadge(project)}<span class="project-copy"><strong>${esc(project.title)}</strong><small>${complete}/${total} 个子目标 · ${percent}%</small></span></button>
      ${actions}${compact ? '' : `<button class="icon-button disclosure" aria-label="${isExpanded ? '收起' : '展开'}${esc(project.title)}" aria-expanded="${isExpanded}" data-action="expand-project" data-id="${esc(project.id)}">${icon(isExpanded ? 'chevron-up' : 'chevron-down')}</button>`}
    </div>
    ${!compact && isExpanded ? renderProjectGoals(project, { depth: todayDepth, surface: 'today' }) : ''}
  </article>`;
}

function renderTaskRow(project, goal, step, { action = 'step-toggle', surface = 'detail' } = {}) {
  const idAttrs = `data-id="${esc(step?.id || goal.id)}" data-project="${esc(project.id)}" data-goal="${esc(goal.id)}"`;
  const checked = step ? step.done : done(goal);
  const label = step?.title || goal.title;
  return `<div class="task-row ${checked ? 'is-done' : ''} ${surface === 'today' ? 'today-task' : ''}"><label class="task-check-label">${checkbox(action, { id: step?.id || goal.id, project: project.id, goal: goal.id }, label, checked)}<span>${esc(label)}</span></label>${surface === 'detail' ? button(step ? 'edit-step' : 'edit-goal', `编辑${label}`, 'pencil', `data-id="${esc(step?.id || goal.id)}" data-project="${esc(project.id)}" data-goal="${esc(goal.id)}"`) : ''}</div>`;
}

function renderProjectGoals(project, { depth = 3, surface = 'detail' } = {}) {
  const { active, completed } = taskGroups.partitionGoals(project);
  const visible = surface === 'archive' ? project.goals : active;
  const renderGoal = goal => {
    const goalIsDone = done(goal);
    const goalOpen = expanded.has(`goal/${project.id}/${goal.id}`);
    const partial = !goalIsDone && goal.steps.some(step => step.done);
    const steps = goal.steps;
    const activeSteps = surface === 'archive' ? steps : steps.filter(step => !step.done);
    const hiddenCompleted = surface === 'detail' ? completedSteps(goal) : [];
    const showSteps = depth >= 3 && goalOpen;
    return `<section class="goal-row-wrap">
      <div class="goal-line">
        ${steps.length && depth >= 3 && surface !== 'archive' ? button('expand-goal', `${goalOpen ? '收起' : '展开'}${goal.title}`, goalOpen ? 'chevron-down' : 'chevron-right', `data-id="${esc(goal.id)}" data-project="${esc(project.id)}"`) : '<span class="goal-indent"></span>'}
        ${surface === 'archive' ? `<span class="archive-state ${goalIsDone ? 'done' : ''}">${icon(goalIsDone ? 'check' : 'circle')}</span>` : checkbox('goal-toggle', { id: goal.id, project: project.id, goal: goal.id }, goal.title, goalIsDone, partial)}
        <span class="goal-title ${goalIsDone ? 'is-done' : ''}">${esc(goal.title)}</span>
        ${steps.length ? `<small class="step-progress">${steps.filter(step => step.done).length}/${steps.length}</small>` : ''}
        ${surface === 'detail' ? button('add-step', `添加执行项到${goal.title}`, 'plus', `data-id="${esc(goal.id)}" data-project="${esc(project.id)}"`) : ''}
        ${surface === 'detail' ? button('edit-goal', `编辑${goal.title}`, 'pencil', `data-id="${esc(goal.id)}" data-project="${esc(project.id)}"`) : ''}
      </div>
      ${showSteps ? `<div class="step-list">${activeSteps.map(step => renderTaskRow(project, goal, step, { surface })).join('')}${hiddenCompleted.length ? `<details class="mobile-completed-steps"><summary>已完成执行项 · ${hiddenCompleted.length}</summary>${hiddenCompleted.map(step => renderTaskRow(project, goal, step, { surface })).join('')}</details>` : ''}</div>` : ''}
      ${surface === 'archive' && steps.length ? `<div class="step-list archived-steps">${steps.map(step => `<div class="task-row archived-task ${step.done ? 'is-done' : ''}"><span class="archive-state ${step.done ? 'done' : ''}">${icon(step.done ? 'check' : 'circle')}</span><span>${esc(step.title)}</span></div>`).join('')}</div>` : ''}
    </section>`;
  };
  return `<div class="goal-list">${visible.map(renderGoal).join('')}</div>${surface === 'detail' && completed.length ? `<details class="completed-goal-group"><summary>已完成子目标 · ${completed.length}</summary>${completed.map(goal => `<div class="goal-line archived-goal"><span class="archive-state done">${icon('check')}</span><span class="goal-title is-done">${esc(goal.title)}</span></div>`).join('')}</details>` : ''}`;
}

function renderToday() {
  const ids = todayIds();
  const projects = ids.map(id => state.projects.find(item => item.id === id)).filter(project => project && !project.archived);
  const depthControl = `<div class="depth-control" role="group" aria-label="计划显示层级">${layerNames.map((name, index) => `<button data-action="today-depth" data-depth="${index + 1}" aria-pressed="${todayDepth === index + 1}">${name}</button>`).join('')}</div>`;
  return `${renderHeader('今日', dateLabel(), `<button class="icon-button" data-action="quick-idea" aria-label="记录灵感">${icon('plus')}</button>`)}
    ${depthControl}
    <div class="today-list">${projects.length ? projects.map((project, index) => renderProjectRow(project, { planIndex: index, showMove: true })).join('') : `<div class="empty-state">${icon('calendar-plus')}<h2>今天还没有安排</h2><p>从项目中挑出今天要推进的任务。</p><button class="button primary" data-view="projects">选择项目</button></div>`}</div>
    <div class="view-footer"><button class="button quiet" data-view="projects">${icon('plus')}添加项目到今天</button></div>`;
}

function renderProjects() {
  if (selectedProjectId) {
    const project = state.projects.find(item => item.id === selectedProjectId);
    if (project && !project.archived) return renderProjectDetail(project);
    selectedProjectId = undefined;
  }
  const projects = activeProjects();
  return `${renderHeader('项目', `${projects.length} 个进行中的项目`, `<button class="icon-button accent-icon" data-action="new-project" aria-label="新建项目">${icon('plus')}</button>`)}
    <div class="project-list">${projects.length ? projects.map(project => renderProjectRow(project, { compact: true })).join('') : `<div class="empty-state">${icon('folder-plus')}<h2>还没有项目</h2><button class="button primary" data-action="new-project">新建项目</button></div>`}</div>
    <div class="view-footer"><button class="button quiet" data-action="import-backup">${icon('download')}从电脑版导入 JSON</button></div>`;
}

function renderProjectDetail(project) {
  const { complete, total, percent } = progress(project);
  const inToday = todayIds().includes(project.id);
  return `<header class="detail-header">
    <div class="detail-backline"><button class="text-button" data-action="project-back">${icon('chevron-left')}项目</button><div class="detail-project-actions"><button class="text-button delete-project-text" data-action="delete-project" data-id="${esc(project.id)}">删除项目</button><button class="text-button archive-action" data-action="archive-project" data-id="${esc(project.id)}">${icon('archive')}归档</button></div></div>
    <div class="detail-title">${projectBadge(project)}<h1>${esc(project.title)}</h1>${button('edit-project', '编辑项目', 'pencil', `data-id="${esc(project.id)}"`)}</div>
    ${project.note ? `<p class="detail-note">${esc(project.note)}</p>` : ''}
    <div class="detail-progress"><div><span>完成 ${complete}/${total} 个子目标</span><strong>${percent}%</strong></div><progress max="100" value="${percent}" aria-label="项目进度"></progress></div>
    <div class="detail-actions"><button class="button ${inToday ? 'selected' : 'primary'}" data-action="today-toggle" data-id="${esc(project.id)}">${icon(inToday ? 'check' : 'plus')}${inToday ? '已加入今日' : '加入今日'}</button><button class="button secondary" data-action="new-goal" data-id="${esc(project.id)}">${icon('plus')}添加子目标</button></div>
  </header>
  <div class="section-label"><h2>子目标</h2></div>
  ${project.goals.length ? renderProjectGoals(project, { depth: 3, surface: 'detail' }) : `<div class="empty-inline">添加第一个子目标，开始拆解项目。</div>`}`;
}

function renderIdeas() {
  return `${renderHeader('灵感', '先记下来，之后再整理', `<button class="icon-button accent-icon" data-action="new-idea" aria-label="记录灵感">${icon('plus')}</button>`)}
    <div class="idea-list">${state.ideas.length ? state.ideas.map(idea => `<article class="idea-item"><span class="project-badge amber">${icon('lightbulb')}</span><div class="idea-copy"><h2>${esc(idea.title)}</h2>${idea.note ? `<p>${esc(idea.note)}</p>` : ''}</div><button class="icon-button" aria-label="编辑${esc(idea.title)}" data-action="edit-idea" data-id="${esc(idea.id)}">${icon('pencil')}</button></article>`).join('') : `<div class="empty-state">${icon('lightbulb')}<h2>还没有灵感</h2><button class="button primary" data-action="new-idea">记下一条</button></div>`}</div>
    <div class="quick-idea"><button class="button secondary" data-action="new-idea">${icon('plus')}快速记录一条灵感</button></div>`;
}

function renderReview() {
  const review = state.reviews[reviewDate];
  const projects = review?.projects || [];
  return `${renderHeader('回顾', '查看那一天计划结束时的状态')}
    <label class="date-picker">选择日期<input type="date" id="review-date" value="${esc(reviewDate)}" max="${localDay()}"></label>
    ${review ? `<div class="review-summary">${projects.length} 个项目 · ${projects.reduce((total, project) => total + project.goals.length, 0)} 个子目标</div>${projects.length ? projects.map(project => `<article class="review-card"><header>${projectBadge(project)}<div><h2>${esc(project.title)}</h2><p>${project.goals.filter(done).length}/${project.goals.length} 个子目标完成</p></div></header>${project.goals.map(goal => `<div class="review-goal"><span class="archive-state ${done(goal) ? 'done' : ''}">${icon(done(goal) ? 'check' : 'circle')}</span><div><span class="${done(goal) ? 'is-done' : ''}">${esc(goal.title)}</span>${goal.steps.length ? `<div class="review-steps">${goal.steps.map(step => `<div class="review-step"><span class="archive-state ${step.done ? 'done' : ''}">${icon(step.done ? 'check' : 'circle')}</span><span class="${step.done ? 'is-done' : ''}">${esc(step.title)}</span></div>`).join('')}</div>` : ''}</div></div>`).join('')}</article>`).join('') : `<div class="empty-state">${icon('calendar-check')}<p>这一天没有安排项目。</p></div>`}` : `<div class="empty-state">${icon('calendar-search')}<h2>没有这一天的回顾</h2><p>回顾从启用功能后开始记录。</p></div>`}`;
}

function renderArchive() {
  const archived = taskGroups.collectArchived(state.projects);
  return `${renderHeader('归档', `${archived.length} 个已归档项目`)}
    ${archived.length ? `<div class="archive-list">${archived.map(({ project, goals }) => {
      const id = `archive/${project.id}`;
      const isOpen = expanded.has(id);
      const taskCount = goals.reduce((count, goal) => count + 1 + goal.steps.length, 0);
      return `<article class="archive-card"><button class="archive-project-head" data-action="toggle-archive" data-id="${esc(project.id)}" aria-expanded="${isOpen}">${projectBadge(project)}<span class="project-copy"><strong>${esc(project.title)}</strong><small>${goals.length} 个子目标 · ${taskCount} 项任务</small></span>${icon(isOpen ? 'chevron-up' : 'chevron-down')}</button>
        ${isOpen ? `<div class="archive-project-body">${project.note ? `<p class="detail-note">${esc(project.note)}</p>` : ''}${goals.length ? renderProjectGoals(project, { depth: 3, surface: 'archive' }) : `<p class="empty-inline">该项目没有子目标。</p>`}<div class="archive-actions"><button class="button secondary" data-action="restore-project" data-id="${esc(project.id)}">${icon('corner-up-left')}恢复项目</button><button class="button danger" data-action="delete-project" data-id="${esc(project.id)}">删除项目</button></div></div>` : ''}
      </article>`;
    }).join('')}</div>` : `<div class="empty-state">${icon('archive')}<h2>还没有归档的项目</h2><p>项目详情中可以手动归档项目。</p></div>`}`;
}

function render() {
  if (!state) return;
  let content;
  if (view === 'today') content = renderToday();
  else if (view === 'projects') content = renderProjects();
  else if (view === 'ideas') content = renderIdeas();
  else if (view === 'review') content = renderReview();
  else content = renderArchive();
  root.innerHTML = `<div class="app-shell"><main class="screen" id="screen">${content}</main>${backupMenuOpen ? `<div class="backup-popover"><p>数据保存在这台设备</p><button data-action="export-backup">${icon('upload')}导出 JSON 备份</button><button data-action="import-backup">${icon('download')}导入电脑版备份</button><p class="install-hint">iPhone 安装：在 Safari 点「分享」→「添加到主屏幕」</p></div>` : ''}${renderBottomNav()}<button class="backup-fab" data-action="backup-menu" aria-label="数据备份">${icon(backupMenuOpen ? 'x' : 'ellipsis')}</button></div>`;
  root.setAttribute('aria-busy', 'false');
  for (const element of root.querySelectorAll('[data-mixed]')) element.indeterminate = true;
}

function openEditor({ kind, id, projectId, goalId } = {}) {
  editing = { kind, id: id || crypto.randomUUID(), projectId, goalId, isNew: !id };
  const project = state.projects.find(item => item.id === (projectId || id));
  const goal = project?.goals.find(item => item.id === (goalId || id));
  const record = { project, goal, step: goal?.steps.find(item => item.id === id), idea: state.ideas.find(item => item.id === id) }[kind];
  document.querySelector('#editor-title').textContent = `${id ? '编辑' : (kind === 'idea' ? '记下' : '新建')}${labelFor[kind]}`;
  form.elements.title.value = record?.title || '';
  form.elements.note.value = record?.note || '';
  form.elements.kind.value = kind;
  form.elements.id.value = editing.id;
  form.elements.projectId.value = projectId || '';
  form.elements.goalId.value = goalId || '';
  document.querySelector('#editor-note-field').hidden = !['project', 'idea'].includes(kind);
  editor.showModal();
  form.elements.title.focus();
}

function exportBackup() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `linggan-list-${localDay()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showNotice('JSON 备份已导出。');
}

async function importBackup(file) {
  try {
    const incoming = workspaceCore.validateState(JSON.parse(await file.text()));
    if (!window.confirm('从这份备份替换本机工作区？')) return;
    state = incoming;
    if (!state.reviews[localDay()]) workspaceCore.ensureReview(state, localDay());
    state.revision++;
    saveLocal();
    selectedProjectId = undefined;
    view = 'today';
    render();
    showNotice('JSON 备份已导入。');
  } catch {
    showNotice('无法导入。请选择有效的灵感 List JSON 备份。');
  } finally {
    backupFile.value = '';
  }
}

function deleteProject(id, target) {
  if (target.dataset.confirming !== 'true') {
    target.dataset.confirming = 'true';
    target.textContent = '确认删除项目';
    return;
  }
  if (apply({ type: 'project.delete', id })) showNotice('项目已删除。');
}

document.addEventListener('click', async event => {
  const target = event.target.closest('[data-action], [data-view]');
  if (!target) return;
  if (target.dataset.view) {
    view = target.dataset.view;
    selectedProjectId = undefined;
    if (view === 'review') reviewDate = localDay();
    render();
    document.querySelector('#screen').scrollTop = 0;
    return;
  }

  const { action, id, project, goal, depth, offset } = target.dataset;
  const ids = { id, projectId: project, goalId: goal };
  switch (action) {
    case 'today-depth': todayDepth = Number(depth); render(); break;
    case 'today-toggle': apply({ type: 'today.toggle', id }); break;
    case 'goal-toggle': apply({ type: 'goal.toggle', id, projectId: project, goalId: goal }); break;
    case 'step-toggle': apply({ type: 'step.toggle', id, projectId: project, goalId: goal }); break;
    case 'move': apply({ type: 'today.move', id, offset: Number(offset) }); break;
    case 'expand-project': {
      const key = `project/${id}`;
      if (expanded.has(key)) expanded.delete(key);
      else expanded.add(key);
      render();
      break;
    }
    case 'project-open': selectedProjectId = id; view = 'projects'; render(); break;
    case 'project-back': selectedProjectId = undefined; render(); break;
    case 'expand-goal': {
      const key = `goal/${project}/${id}`;
      if (expanded.has(key)) expanded.delete(key);
      else expanded.add(key);
      render();
      break;
    }
    case 'new-project': openEditor({ kind: 'project' }); break;
    case 'new-goal': openEditor({ kind: 'goal', projectId: id }); break;
    case 'add-step': openEditor({ kind: 'step', projectId: project, goalId: id }); break;
    case 'new-idea':
    case 'quick-idea': openEditor({ kind: 'idea' }); break;
    case 'edit-idea': openEditor({ kind: 'idea', id }); break;
    case 'edit-project': openEditor({ kind: 'project', id }); break;
    case 'edit-goal': openEditor({ kind: 'goal', id, projectId: project }); break;
    case 'edit-step': openEditor({ kind: 'step', id, projectId: project, goalId: goal }); break;
    case 'archive-project':
      if (apply({ type: 'project.archive', id })) {
        selectedProjectId = undefined;
        view = 'archive';
        render();
        showNotice('项目已归档。');
      }
      break;
    case 'toggle-archive': {
      const key = `archive/${id}`;
      if (expanded.has(key)) expanded.delete(key);
      else expanded.add(key);
      render();
      break;
    }
    case 'restore-project':
      if (apply({ type: 'project.restore', id })) showNotice('项目已恢复到项目列表。');
      break;
    case 'delete-project': deleteProject(id, target); break;
    case 'backup-menu':
      backupMenuOpen = !backupMenuOpen;
      render();
      break;
    case 'export-backup':
      backupMenuOpen = false;
      render();
      exportBackup();
      break;
    case 'import-backup':
      backupMenuOpen = false;
      render();
      backupFile.click();
      break;
    case 'close-editor': editor.close(); break;
  }
});

document.addEventListener('change', event => {
  if (event.target.id === 'review-date' && event.target.value) {
    reviewDate = event.target.value;
    render();
  }
});

form.addEventListener('submit', event => {
  event.preventDefault();
  const { kind, id, projectId, goalId, isNew } = editing;
  const title = form.elements.title.value.trim();
  if (!title) return;
  const type = `${kind}.save`;
  const saved = apply({ type, id, projectId, goalId, title, note: form.elements.note.value });
  if (saved) {
    editor.close();
    if (kind === 'project' && isNew) selectedProjectId = id;
    if (kind === 'project' && isNew) view = 'projects';
    render();
  }
});

backupFile.addEventListener('change', event => {
  const file = event.target.files?.[0];
  if (file) importBackup(file);
});

async function start() {
  try {
    const saved = localStorage.getItem(storageKey);
    state = workspaceCore.validateState(saved ? JSON.parse(saved) : workspaceCore.createDemo());
    if (!state.reviews[localDay()]) {
      workspaceCore.ensureReview(state, localDay());
      state.revision++;
    }
    saveLocal();
    render();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      await navigator.serviceWorker.register('./service-worker.js');
    }
    setInterval(() => {
      if (localDay() !== lastDay) {
        lastDay = localDay();
        reviewDate = localDay();
        if (!state.reviews[lastDay]) {
          workspaceCore.ensureReview(state, lastDay);
          state.revision++;
          saveLocal();
        }
        render();
      }
    }, 15000);
  } catch {
    root.innerHTML = `<div class="startup-error"><h1>无法打开灵感 List</h1><p>刷新页面后重试。如果问题仍在，请从设置中恢复 JSON 备份。</p></div>`;
    root.setAttribute('aria-busy', 'false');
  }
}

let lastDay = localDay();
start();
