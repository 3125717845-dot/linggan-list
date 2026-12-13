(function exposeWorkspace(root, factory) {
  const workspace = factory();
  if (typeof module === 'object' && module.exports) module.exports = workspace;
  else root.workspaceCore = workspace;
}(globalThis, function createWorkspace() {
function localDay() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map(part => String(part).padStart(2, '0')).join('-');
}

function todayIds(state, date = localDay()) {
  return state.plans[date] || [];
}

function goalDone(goal) {
  return goal.steps.length ? goal.steps.every(step => step.done) : goal.done;
}

function progress(project) {
  return { done: project.goals.filter(goalDone).length, total: project.goals.length };
}

function createReview(state, date) {
  return {
    date,
    projects: todayIds(state, date)
      .map(id => state.projects.find(project => project.id === id))
      .filter(Boolean)
      .map(project => structuredClone(project)),
  };
}

function ensureReview(state, date = localDay()) {
  if (state.reviews?.[date]) return state.reviews;
  state.reviews ||= {};
  state.reviews[date] = createReview(state, date);
  return state.reviews;
}

function createDemo(date = localDay()) {
  const state = {
    version: 1, revision: 0, depth: 2,
    plans: { [date]: ['portfolio', 'film'] },
    reviews: {},
    projects: [
      { id: 'portfolio', title: '个人作品集', note: '整理数字媒体课程项目，完成作品集网站初版。', color: 'blue', archived: false, goals: [
        { id: 'direction', title: '确定视觉方向', done: true, steps: [] },
        { id: 'material', title: '整理项目素材', done: false, steps: [
          { id: 'select', title: '筛选 3 个代表性作品', done: true },
          { id: 'cover', title: '统一作品封面规格', done: false },
          { id: 'copy', title: '撰写项目介绍', done: false },
        ] },
        { id: 'home', title: '搭建首页原型', done: false, steps: [] },
        { id: 'review', title: '检查与发布', done: false, steps: [] },
      ] },
      { id: 'film', title: '短片课程作业', note: '把选题做成可拍摄的分镜，再安排拍摄与剪辑。', color: 'green', archived: false, goals: [
        { id: 'topic', title: '确定短片选题', done: true, steps: [] },
        { id: 'storyboard', title: '绘制分镜', done: false, steps: [] },
        { id: 'shoot', title: '拍摄与剪辑', done: false, steps: [] },
      ] },
      { id: 'reading', title: '每周阅读记录', note: '把读完的章节和想法整理进自己的笔记。', color: 'amber', archived: false, goals: [] },
    ],
    ideas: [
      { id: 'light', title: '一天之内的光线变化', note: '固定机位记录同一个窗户，试试用环境声串起早中晚。' },
      { id: 'map', title: '校园声音地图', note: '把校园里的声音录下来，做成一张可以点开的地图。' },
    ],
  };
  state.reviews[date] = createReview(state, date);
  return state;
}

const colors = ['blue', 'green', 'amber', 'purple', 'rose'];
const isText = value => typeof value === 'string';
const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value);

function validateState(state) {
  const invalid = () => { throw new Error('JSON 备份格式无效。'); };
  const rows = (items, validate) => {
    if (!Array.isArray(items)) invalid();
    const ids = new Set();
    for (const item of items) {
      if (!item || !isText(item.id) || !item.id || ids.has(item.id) || !isText(item.title) || !item.title.trim()) invalid();
      ids.add(item.id);
      validate(item);
    }
    return ids;
  };
  if (!state || state.version !== 1 || !Number.isSafeInteger(state.revision) || state.revision < 0 ||
      ![1, 2, 3].includes(state.depth) || !state.plans || typeof state.plans !== 'object' || Array.isArray(state.plans)) invalid();
  if (state.reviews === undefined) state.reviews = {};
  if (!state.reviews || typeof state.reviews !== 'object' || Array.isArray(state.reviews)) invalid();
  const projectIds = rows(state.projects, project => {
    if (project.archived === undefined) project.archived = false;
    if (typeof project.archived !== 'boolean' || !isText(project.note) || !colors.includes(project.color)) invalid();
    rows(project.goals, goal => {
      if (typeof goal.done !== 'boolean') invalid();
      rows(goal.steps, step => { if (typeof step.done !== 'boolean') invalid(); });
    });
  });
  rows(state.ideas, idea => { if (!isText(idea.note)) invalid(); });
  for (const [date, ids] of Object.entries(state.plans)) {
    if (!isDate(date) || !Array.isArray(ids) || new Set(ids).size !== ids.length ||
        ids.some(id => !projectIds.has(id))) invalid();
  }
  for (const [date, review] of Object.entries(state.reviews)) {
    if (!isDate(date) || !review || review.date !== date) invalid();
    rows(review.projects, project => {
      if (!isText(project.note) || !colors.includes(project.color)) invalid();
      rows(project.goals, goal => {
        if (typeof goal.done !== 'boolean') invalid();
        rows(goal.steps, step => { if (typeof step.done !== 'boolean') invalid(); });
      });
    });
  }
  return state;
}

function applyAction(previous, action, today = localDay()) {
  const state = structuredClone(previous);
  const project = state.projects.find(item => item.id === (action.projectId || action.id));
  const goal = project?.goals.find(item => item.id === (action.goalId || action.id));
  const step = goal?.steps.find(item => item.id === action.id);
  const idea = state.ideas.find(item => item.id === action.id);
  const title = isText(action.title) ? action.title.trim().slice(0, 100) : '';
  const note = isText(action.note) ? action.note.trim().slice(0, 2000) : '';
  const date = isDate(action.date) ? action.date : localDay();
  const ids = todayIds(state, date);
  const position = ids.indexOf(action.id);

  switch (action.type) {
    case 'project.save':
      if (!title) return previous;
      if (project) Object.assign(project, { title, note });
      else state.projects.push({ id: action.id, title, note, color: colors[state.projects.length % colors.length], archived: false, goals: [] });
      break;
    case 'project.delete':
    case 'project.remove':
      if (!project) return previous;
      state.projects = state.projects.filter(item => item !== project);
      for (const [day, order] of Object.entries(state.plans)) state.plans[day] = order.filter(id => id !== project.id);
      break;
    case 'project.archive':
      if (!project || project.archived) return previous;
      project.archived = true;
      for (const [day, order] of Object.entries(state.plans)) state.plans[day] = order.filter(id => id !== project.id);
      break;
    case 'project.restore':
      if (!project || !project.archived) return previous;
      project.archived = false;
      break;
    case 'goal.save':
      if (!project || !title) return previous;
      if (goal) goal.title = title;
      else project.goals.push({ id: action.id, title, done: false, steps: [] });
      break;
    case 'goal.remove':
      if (!goal) return previous;
      project.goals = project.goals.filter(item => item !== goal);
      break;
    case 'step.save':
      if (!goal || !title) return previous;
      if (step) step.title = title;
      else goal.steps.push({ id: action.id, title, done: false });
      break;
    case 'step.remove':
      if (!step) return previous;
      goal.done = goalDone(goal);
      goal.steps = goal.steps.filter(item => item !== step);
      break;
    case 'goal.toggle':
      if (!goal) return previous;
      goal.done = !goalDone(goal);
      for (const item of goal.steps) item.done = goal.done;
      break;
    case 'step.toggle':
      if (!step) return previous;
      step.done = !step.done;
      break;
    case 'today.toggle':
      if (!project || project.archived) return previous;
      state.plans[date] = position === -1 ? [...ids, project.id] : ids.filter(id => id !== project.id);
      break;
    case 'today.move': {
      const target = position + action.offset;
      if (position === -1 || ![-1, 1].includes(action.offset) || target < 0 || target >= ids.length) return previous;
      [ids[position], ids[target]] = [ids[target], ids[position]];
      break;
    }
    case 'idea.save':
      if (!title) return previous;
      if (idea) Object.assign(idea, { title, note });
      else state.ideas.unshift({ id: action.id, title, note });
      break;
    case 'idea.remove':
      if (!idea) return previous;
      state.ideas = state.ideas.filter(item => item !== idea);
      break;
    case 'depth.set':
      if (![1, 2, 3].includes(action.depth) || state.depth === action.depth) return previous;
      state.depth = action.depth;
      break;
    default:
      throw new Error('操作类型无效。');
  }
  state.revision++;
  if (date === today) state.reviews[date] = createReview(state, date);
  return validateState(state);
}

return { localDay, todayIds, goalDone, progress, createReview, ensureReview, createDemo, validateState, applyAction };
}));
