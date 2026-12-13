'use strict';

const root = document.querySelector('#app');
const editor = document.querySelector('#editor');
const form = document.querySelector('#editor-form');
const notice = document.querySelector('#notice');
const isFloating = new URLSearchParams(location.search).get('mode') === 'floating';
const storageKey = 'linggan-workspace-v1';
const depthLabels = ['项目', '子目标', '执行项'];
const recordLabels = { project: '项目', goal: '子目标', step: '执行项', idea: '灵感' };
let state;
let section = 'projects';
let selectedId = 'portfolio';
let reviewDate = localDay();
let editing;
let noticeTimer;
let floatingPinned = true;
let date = localDay();
const collapsedGoals = new Set();

function localDay() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(value => String(value).padStart(2, '0')).join('-');
}

function dateLabel() {
  const current = new Date(`${date}T12:00:00`);
  return current.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });
}

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const icon = name => `<i class="icon-${name}" aria-hidden="true"></i>`;
const goalDone = goal => goal.steps.length ? goal.steps.every(step => step.done) : goal.done;
const planIds = () => state.plans[date] || [];
const idsFor = (project, goal, step) => ({ project: project?.id, goal: goal?.id, id: step?.id || goal?.id || project?.id });
const tally = project => ({ completed: project.goals.filter(goalDone).length, total: project.goals.length });

function actionAttrs(action, detail = {}) {
  const attrs = Object.entries(detail).filter(([, value]) => value !== undefined);
  const data = attrs.map(([name, value]) => `data-${name}="${escape(value)}"`).join(' ');
  return `data-action="${action}" data-key="${escape(JSON.stringify([action, ...attrs]))}" ${data}`;
}

function iconButton({ symbol, label, action, detail, disabled, pressed, className = '' }) {
  return `<button type="button" class="icon-button ${className}" aria-label="${escape(label)}" title="${escape(label)}" ${pressed === undefined ? '' : `aria-pressed="${pressed}"`} ${actionAttrs(action, detail)} ${disabled ? 'disabled' : ''}>${icon(symbol)}</button>`;
}

function checkBox(label, checked, action, detail, mixed = false) {
  return `<input type="checkbox" class="check" aria-label="${escape(label)}" ${checked ? 'checked' : ''} ${mixed ? 'data-mixed="true"' : ''} ${actionAttrs(action, detail)}>`;
}

function projectIcon(project, size = '') {
  return `<span class="project-icon ${project.color} ${size}">${icon('folder')}</span>`;
}

function renderSidebar() {
  return `<aside class="sidebar">
    <div class="brand"><span class="brand-mark">${icon('layers')}</span><strong>灵感 List</strong></div>
    <nav aria-label="工作区" class="view-nav">
      <button class="nav-row ${section === 'projects' ? 'active' : ''}" ${actionAttrs('projects')} ${section === 'projects' ? 'aria-current="page"' : ''}>${icon('layout-list')}<span>项目</span></button>
      <button class="nav-row ${section === 'ideas' ? 'active' : ''}" ${actionAttrs('ideas')} ${section === 'ideas' ? 'aria-current="page"' : ''}>${icon('lightbulb')}<span>灵感</span><span class="nav-count">${state.ideas.length}</span></button>
      <button class="nav-row ${section === 'review' ? 'active' : ''}" ${actionAttrs('review')} ${section === 'review' ? 'aria-current="page"' : ''}>${icon('history')}<span>回顾</span></button>
      <button class="nav-row ${section === 'completed' ? 'active' : ''}" ${actionAttrs('completed')} ${section === 'completed' ? 'aria-current="page"' : ''}>${icon('check-check')}<span>已完成</span><span class="nav-count">${taskGroups.archivedProjectCount(state.projects)}</span></button>
    </nav>
    <div class="sidebar-head"><span>所有项目</span>${iconButton({ symbol: 'plus', label: '新建项目', action: 'edit', detail: { kind: 'project' } })}</div>
    <nav aria-label="所有项目" class="project-nav" data-scroll="projects">
      ${taskGroups.activeProjects(state.projects).map(project => `<button class="project-link ${section === 'projects' && selectedId === project.id ? 'active' : ''}" ${actionAttrs('select', { id: project.id })} ${section === 'projects' && selectedId === project.id ? 'aria-current="true"' : ''}>${projectIcon(project, 'small')}<span>${escape(project.title)}</span>${planIds().includes(project.id) ? '<span class="today-dot" aria-label="已加入今日"></span>' : ''}</button>`).join('')}
    </nav>
    <div class="sidebar-footer"><span class="local-indicator"><span></span>本地工作区</span>
      <details class="backup-menu"><summary class="icon-button" aria-label="备份" title="备份">${icon('ellipsis')}</summary>
        <div class="backup-options"><button ${actionAttrs('export')}>${icon('download')}导出 JSON 备份</button><button ${actionAttrs('import')}>${icon('upload')}恢复 JSON 备份</button></div>
      </details>
    </div>
  </aside>`;
}

function renderStep(project, goal, step) {
  const detail = idsFor(project, goal, step);
  return `<div class="step-row">${checkBox(step.title, step.done, 'step-toggle', detail)}
    <span class="task-label ${step.done ? 'completed' : ''}">${escape(step.title)}</span>
    ${iconButton({ symbol: 'pencil', label: `编辑${step.title}`, action: 'edit', detail: { ...detail, kind: 'step' }, className: 'hover-tool' })}
  </div>`;
}

function renderGoal(project, goal, options = {}) {
  const detail = idsFor(project, goal);
  const archived = options.archived === true;
  const open = !collapsedGoals.has(`${project.id}/${goal.id}`);
  const done = archived || goalDone(goal);
  const { active: activeSteps, completed: completedSteps } = taskGroups.partitionSteps(goal);
  const visibleSteps = options.showAllSteps ? goal.steps : archived ? completedSteps : activeSteps;
  const checked = completedSteps.length;
  return `<section class="goal">
    <div class="goal-row">
      ${visibleSteps.length ? `<button class="icon-button disclose" aria-expanded="${open}" aria-label="${open ? '收起' : '展开'}${escape(goal.title)}" ${actionAttrs('goal-expand', detail)}>${icon(open ? 'chevron-down' : 'chevron-right')}</button>` : '<span class="disclose-spacer"></span>'}
      ${checkBox(goal.title, done, 'goal-toggle', detail, checked > 0 && !done)}
      <span class="task-label ${done ? 'completed' : ''}">${escape(goal.title)}</span>
      ${goal.steps.length ? `<span class="task-count">${checked}/${goal.steps.length}</span>` : ''}
      ${iconButton({ symbol: 'plus', label: `为${goal.title}添加执行项`, action: 'edit', detail: { project: project.id, goal: goal.id, kind: 'step' }, className: 'hover-tool' })}
      ${iconButton({ symbol: 'pencil', label: `编辑${goal.title}`, action: 'edit', detail: { ...detail, kind: 'goal' }, className: 'hover-tool' })}
    </div>
    ${open && visibleSteps.length ? `<div class="step-list ${archived ? 'archived-steps' : ''}">${visibleSteps.map(step => renderStep(project, goal, step)).join('')}</div>` : ''}
    ${!archived && !options.showAllSteps && completedSteps.length ? `<details class="completed-steps"><summary>已完成执行项 · ${completedSteps.length}</summary><div class="step-list">${completedSteps.map(step => renderStep(project, goal, step)).join('')}</div></details>` : ''}
  </section>`;
}

function renderProject(project) {
  if (!project) return `<div class="empty full-empty">${icon('folder')}<h1>项目</h1><button class="button primary" ${actionAttrs('edit', { kind: 'project' })}>${icon('plus')}新建项目</button></div>`;
  const { completed, total } = tally(project);
  const { active: activeGoals, completed: completedGoals } = taskGroups.partitionGoals(project);
  const inPlan = planIds().includes(project.id);
  const percent = total ? Math.round(completed / total * 100) : 0;
  return `<header class="project-header">
    <div class="project-title-row">${projectIcon(project, 'large')}
      <div class="project-actions"><button class="button secondary archive-project-button" ${actionAttrs('project-archive', { id: project.id })}>${icon('archive')}归档项目</button>
      <button class="button danger delete-project-button" ${actionAttrs('project-delete', { id: project.id })}>删除项目</button>
      <button class="button ${inPlan ? 'selected' : 'primary'}" aria-pressed="${inPlan}" title="${inPlan ? '从今日计划移出' : '加入今日计划'}" ${actionAttrs('today-toggle', { id: project.id })}>${icon(inPlan ? 'check' : 'plus')}${inPlan ? '已加入今日' : '加入今日'}</button></div>
    </div>
    <div class="heading-line"><h1>${escape(project.title)}</h1>${iconButton({ symbol: 'pencil', label: '编辑项目', action: 'edit', detail: { id: project.id, kind: 'project' } })}</div>
    ${project.note ? `<p class="project-note">${escape(project.note)}</p>` : ''}
    <div class="progress-area"><div class="progress-label"><span>项目进度</span><strong>${percent}%</strong></div>
    <progress aria-label="项目进度" max="100" value="${percent}"></progress>
    <p>已完成 ${completed} / ${total} 个子目标</p></div>
  </header>
  <div class="section-heading"><h2>子目标</h2><button class="button quiet" ${actionAttrs('edit', { project: project.id, kind: 'goal' })}>${icon('plus')}添加子目标</button></div>
  ${activeGoals.length ? `<div class="goals">${activeGoals.map(goal => renderGoal(project, goal)).join('')}</div>` : project.goals.length ? '<p class="all-goals-done">所有子目标均已完成。</p>' : '<p class="empty-inline">暂无子目标</p>'}
  ${completedGoals.length ? `<details class="completed-goals"><summary>${icon('check-check')}已完成 <span>${completedGoals.length}</span></summary><div class="goals completed-goal-list">${completedGoals.map(goal => renderGoal(project, goal, { archived: true })).join('')}</div></details>` : ''}`;
}

function renderIdeas() {
  return `<header class="ideas-header"><div class="heading-line"><h1>灵感</h1><button class="button primary" ${actionAttrs('edit', { kind: 'idea' })}>${icon('plus')}记录灵感</button></div></header>
    ${state.ideas.length ? `<div class="ideas-list">${state.ideas.map(idea => `<article class="idea">
      <span class="project-icon amber">${icon('lightbulb')}</span><div><h2>${escape(idea.title)}</h2>${idea.note ? `<p>${escape(idea.note)}</p>` : ''}</div>
      ${iconButton({ symbol: 'pencil', label: `编辑${idea.title}`, action: 'edit', detail: { kind: 'idea', id: idea.id } })}
    </article>`).join('')}</div>` : '<p class="empty-inline">暂无灵感</p>'}`;
}

function renderCompletedProject(item) {
  const { project, goals } = item;
  const itemCount = goals.reduce((count, goal) => count + 1 + goal.steps.length, 0);
  return `<article class="completed-project">
    <div class="archived-project-bar"><details>
      <summary class="completed-project-head">${projectIcon(project)}<div><h2>${escape(project.title)}</h2><p>${goals.length} 个子目标 · ${itemCount} 项任务</p></div></summary>
      <div class="completed-project-items">
        ${project.note ? `<p class="archived-project-note">${escape(project.note)}</p>` : ''}
        ${goals.length ? `<div class="goals">${goals.map(goal => renderGoal(project, goal, { showAllSteps: true })).join('')}</div>` : '<p class="empty-inline">该项目没有子目标。</p>'}
      </div>
    </details><div class="archived-project-actions"><button class="button danger delete-archived-button" ${actionAttrs('project-delete', { id: project.id })}>删除项目</button><button class="button secondary restore-project-button" ${actionAttrs('project-restore', { id: project.id })}>${icon('corner-up-left')}恢复</button></div></div>
  </article>`;
}

function renderCompleted() {
  const items = taskGroups.collectArchived(state.projects);
  const count = taskGroups.archivedProjectCount(state.projects);
  return `<header class="completed-header"><h1>已完成</h1><p>展开大项目，查看其中的子目标和执行项。</p><span>${count} 个项目</span></header>
    ${items.length ? `<div class="completed-project-list">${items.map(renderCompletedProject).join('')}</div>` : `<div class="empty completed-empty">${icon('check-check')}<p>还没有归档的项目。</p><span>在项目页面点击「归档项目」后，会收在这里。</span></div>`}`;
}

function reviewStatus(done) {
  return `<span class="review-status ${done ? 'done' : ''}" aria-label="${done ? '已完成' : '未完成'}">${icon(done ? 'check' : 'minus')}</span>`;
}

function renderReviewProject(project, index) {
  const { completed, total } = tally(project);
  return `<article class="review-project">
    <header class="review-project-head"><span class="ordinal">${String(index + 1).padStart(2, '0')}</span>${projectIcon(project)}
      <div><h2>${escape(project.title)}</h2><p>${completed} / ${total} 个子目标完成</p></div>
    </header>
    ${project.goals.length ? `<div class="review-goals">${project.goals.map(goal => `<section class="review-goal">
      <div class="review-row">${reviewStatus(goalDone(goal))}<span class="${goalDone(goal) ? 'completed' : ''}">${escape(goal.title)}</span></div>
      ${goal.steps.length ? `<div class="review-steps">${goal.steps.map(step => `<div class="review-row">${reviewStatus(step.done)}<span class="${step.done ? 'completed' : ''}">${escape(step.title)}</span></div>`).join('')}</div>` : ''}
    </section>`).join('')}</div>` : '<p class="review-empty">当天没有子目标。</p>'}
  </article>`;
}

function renderReview() {
  const review = state.reviews[reviewDate];
  const projects = review?.projects || [];
  return `<header class="review-header">
    <div class="review-heading"><div><h1>回顾</h1><p>查看当天计划结束时的清单状态。</p></div>
      <label class="review-date-label">选择日期<input type="date" id="review-date" value="${escape(reviewDate)}" max="${localDay()}"></label>
    </div>
    ${review ? `<p class="review-summary">${projects.length} 个项目<span>·</span>${projects.reduce((sum, project) => sum + project.goals.length, 0)} 个子目标</p>` : ''}
  </header>
  ${review ? (projects.length ? `<div class="review-list">${projects.map(renderReviewProject).join('')}</div>` : `<div class="empty review-empty-state">${icon('calendar-check')}<p>这一天没有加入今日计划的项目。</p></div>`) : `<div class="empty review-empty-state">${icon('calendar-search')}<p>这一天没有可查看的回顾。</p><span>回顾从功能启用后开始记录。</span></div>`}`;
}

function renderPlanProject(project, index, total) {
  const { completed, total: goals } = tally(project);
  return `<li class="plan-project">
    <div class="plan-project-head"><span class="ordinal">${String(index + 1).padStart(2, '0')}</span>${projectIcon(project)}
      <div class="plan-name"><button class="title-button" ${actionAttrs('plan-select', { id: project.id })}>${escape(project.title)}</button><span>${completed} / ${goals} 子目标</span></div>
      ${isFloating ? '' : `<div class="stack-tools">
        ${iconButton({ symbol: 'chevron-up', label: `上移${project.title}`, action: 'move', detail: { id: project.id, offset: -1 }, disabled: index === 0 })}
        ${iconButton({ symbol: 'chevron-down', label: `下移${project.title}`, action: 'move', detail: { id: project.id, offset: 1 }, disabled: index === total - 1 })}
      </div>`}
    </div>
    ${state.depth > 1 && project.goals.length ? `<div class="plan-goals">${project.goals.map(goal => {
      const done = goalDone(goal);
      const mixed = !done && goal.steps.some(step => step.done);
      return `<div class="plan-goal"><label class="plan-check-row">${checkBox(goal.title, done, 'goal-toggle', { ...idsFor(project, goal), surface: 'plan' }, mixed)}<span class="${done ? 'completed' : ''}">${escape(goal.title)}</span></label>
        ${state.depth === 3 && goal.steps.length ? `<div class="plan-steps">${goal.steps.map(step => `<label class="plan-check-row">${checkBox(step.title, step.done, 'step-toggle', { ...idsFor(project, goal, step), surface: 'plan' })}<span class="${step.done ? 'completed' : ''}">${escape(step.title)}</span></label>`).join('')}</div>` : ''}
      </div>`;
    }).join('')}</div>` : ''}
  </li>`;
}

function renderPlan() {
  const plan = planIds().map(id => state.projects.find(project => project.id === id)).filter(Boolean);
  return `<aside class="plan ${isFloating ? 'floating-plan' : ''}" aria-labelledby="plan-title" data-scroll="plan">
    <header class="plan-header"><div class="plan-title-line"><span class="plan-symbol">${icon('calendar-days')}</span><h2 id="plan-title">今日计划</h2>
      ${isFloating ? `${iconButton({ symbol: floatingPinned ? 'pin' : 'pin-off', label: floatingPinned ? '取消置顶' : '置顶', action: 'toggle-pin', pressed: floatingPinned, className: 'pin-toggle' })}${iconButton({ symbol: 'panel-left', label: '打开主窗口', action: 'open-main' })}` : `<button class="button pin-button" ${actionAttrs('open-plan')} title="打开独立置顶窗口">${icon('pin')}置顶</button>`}
    </div><p>${dateLabel()}<span class="date-separator">·</span>${plan.length} 个项目</p></header>
    <div class="depth-control" role="group" aria-label="显示层级">${depthLabels.map((label, index) => `<button aria-pressed="${state.depth === index + 1}" ${actionAttrs('depth', { depth: index + 1 })}>${label}</button>`).join('')}</div>
    ${plan.length ? `<ol class="plan-list">${plan.map((project, index) => renderPlanProject(project, index, plan.length)).join('')}</ol>` : `<div class="empty plan-empty">${icon('calendar-plus')}<p>今日暂无项目</p>${isFloating ? `<button class="button quiet" ${actionAttrs('open-main')}>打开项目</button>` : ''}</div>`}
  </aside>`;
}

function render() {
  if (!state) return;
  const focus = document.activeElement?.dataset.key;
  const scrolls = Object.fromEntries([...root.querySelectorAll('[data-scroll]')].map(node => [node.dataset.scroll, node.scrollTop]));
  const projects = taskGroups.activeProjects(state.projects);
  const project = projects.find(item => item.id === selectedId) || projects[0];
  selectedId = project?.id;
  root.innerHTML = isFloating ? renderPlan() : `<div class="workspace">${renderSidebar()}<main class="main-content" data-scroll="main">${section === 'ideas' ? renderIdeas() : section === 'review' ? renderReview() : section === 'completed' ? renderCompleted() : renderProject(project)}</main>${renderPlan()}</div>`;
  root.setAttribute('aria-busy', 'false');
  for (const node of root.querySelectorAll('[data-scroll]')) node.scrollTop = scrolls[node.dataset.scroll] || 0;
  for (const checkbox of root.querySelectorAll('[data-mixed]')) checkbox.indeterminate = true;
  if (focus) root.querySelector(`[data-key="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
}

function showNotice(message) {
  notice.textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.textContent = ''; }, 3500);
}

function accept(next) {
  if (state && next.revision <= state.revision) return;
  state = next;
  try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { showNotice('本地副本写入失败，JSON 备份已保留。'); }
  render();
}

async function update(action) {
  try {
    accept(await window.desktop.apply({ date, ...action }));
    return true;
  } catch (error) {
    render();
    showNotice(error.message.replace(/^.*?Error: /, '') || '保存失败，请重试。');
    return false;
  }
}

function openEditor(data) {
  const { kind, id, project: projectId, goal: goalId } = data;
  const project = state.projects.find(item => item.id === (projectId || id));
  const goal = project?.goals.find(item => item.id === (goalId || id));
  const record = { project, goal, step: goal?.steps.find(item => item.id === id), idea: state.ideas.find(item => item.id === id) }[kind];
  editing = { kind, id: id || crypto.randomUUID(), projectId, goalId, isNew: !id };
  document.querySelector('#editor-title').textContent = `${id ? '编辑' : (kind === 'idea' ? '记录' : '新建')}${recordLabels[kind]}`;
  form.elements.title.value = id ? record?.title || '' : '';
  form.elements.note.value = id ? record?.note || '' : '';
  document.querySelector('#editor-note-field').hidden = !['project', 'idea'].includes(kind);
  const remove = document.querySelector('#remove-record');
  remove.hidden = !id;
  remove.textContent = id ? `删除${recordLabels[kind]}` : '删除';
  remove.dataset.confirming = 'false';
  editor.showModal();
  form.elements.title.focus();
}

function selectProject(id) {
  section = 'projects';
  selectedId = id || selectedId;
  render();
  root.querySelector('main').scrollTop = 0;
}

const mutations = { 'today-toggle': 'today.toggle', move: 'today.move', depth: 'depth.set', 'goal-toggle': 'goal.toggle', 'step-toggle': 'step.toggle' };

document.addEventListener('click', async event => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const { action, id, project, goal, offset, depth } = target.dataset;
  if (mutations[action]) {
    await update({ type: mutations[action], id, projectId: project, goalId: goal, offset: Number(offset), depth: Number(depth) });
    return;
  }
  switch (action) {
    case 'projects':
    case 'select': selectProject(id); break;
    case 'plan-select':
      if (isFloating) await window.desktop.openMain();
      else selectProject(id);
      break;
    case 'ideas': section = 'ideas'; render(); break;
    case 'review': section = 'review'; reviewDate = localDay(); render(); break;
    case 'completed': section = 'completed'; render(); break;
    case 'edit': openEditor(target.dataset); break;
    case 'cancel-edit': editor.close(); break;
    case 'remove-edit': {
      if (target.dataset.confirming !== 'true') {
        target.dataset.confirming = 'true';
        target.textContent = `再次点击确认删除${recordLabels[editing.kind]}`;
        break;
      }
      const { kind, ...ids } = editing;
      const type = kind === 'project' ? 'project.delete' : `${kind}.remove`;
      if (await update({ ...ids, type })) {
        editor.close();
        if (kind === 'project') section = 'projects';
        render();
      }
      break;
    }
    case 'project-delete':
      if (target.dataset.confirming !== 'true') {
        target.dataset.confirming = 'true';
        target.textContent = '确认删除项目';
        break;
      }
      if (await update({ type: 'project.delete', id })) {
        render();
      }
      break;
    case 'project-archive':
      if (await update({ type: 'project.archive', id })) {
        section = 'completed';
        render();
      }
      break;
    case 'project-restore':
      if (await update({ type: 'project.restore', id })) {
        section = 'projects';
        selectedId = id;
        render();
      }
      break;
    case 'goal-expand': {
      const key = `${project}/${goal}`;
      if (collapsedGoals.has(key)) collapsedGoals.delete(key);
      else collapsedGoals.add(key);
      render();
      break;
    }
    case 'open-main': await window.desktop.openMain(); break;
    case 'open-plan': await window.desktop.openPlan(); break;
    case 'toggle-pin':
      try {
        floatingPinned = await window.desktop.togglePin();
        render();
      } catch { showNotice('无法更改窗口置顶状态。'); }
      break;
    case 'export':
    case 'import': {
      target.closest('details').open = false;
      const importing = action === 'import';
      try {
        const result = await (importing ? window.desktop.importBackup() : window.desktop.exportBackup());
        if (result) showNotice(importing ? '备份已恢复。' : '备份已导出。');
      } catch { showNotice(importing ? '无法恢复，请选择有效的 JSON 备份。' : '无法导出，请尝试其他位置。'); }
      break;
    }
  }
});

document.addEventListener('change', event => {
  if (event.target.id !== 'review-date' || !event.target.value) return;
  reviewDate = event.target.value;
  render();
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  const { kind, isNew, ...ids } = editing;
  const title = form.elements.title.value.trim();
  if (!title) { form.elements.title.focus(); return; }
  const save = form.querySelector('[type="submit"]');
  save.disabled = true;
  try {
    if (await update({ ...ids, type: `${kind}.save`, title, note: form.elements.note.value })) {
      editor.close();
      if (kind === 'project' && isNew) selectProject(ids.id);
    }
  } finally { save.disabled = false; }
});

async function start() {
  try {
    let localCopy;
    try { localCopy = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Use the JSON backup. */ }
    window.desktop.subscribe(accept);
    if (isFloating) {
      window.desktop.onPinChanged(pinned => {
        floatingPinned = pinned;
        render();
      });
    }
    accept(await window.desktop.init(localCopy));
    const refreshDate = () => {
      const current = localDay();
      if (current !== date) {
        date = current;
        reviewDate = current;
        window.desktop.ensureTodayReview().then(accept);
        render();
      }
    };
    window.addEventListener('focus', refreshDate);
    setInterval(refreshDate, 15000);
  } catch {
    root.innerHTML = '<div class="empty full-empty"><h1>无法打开工作区</h1><p>请通过 start.cmd 启动应用。</p></div>';
    root.setAttribute('aria-busy', 'false');
  }
}

if (isFloating) document.body.classList.add('floating');
start();
