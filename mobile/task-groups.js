(function exposeTaskGroups(root, factory) {
  const taskGroups = factory();
  if (typeof module === 'object' && module.exports) module.exports = taskGroups;
  else root.taskGroups = taskGroups;
}(globalThis, function createTaskGroups() {
  function goalDone(goal) {
    return goal.steps.length ? goal.steps.every(step => step.done) : goal.done;
  }

  function partitionGoals(project) {
    return {
      active: project.goals.filter(goal => !goalDone(goal)),
      completed: project.goals.filter(goalDone),
    };
  }

  function partitionSteps(goal) {
    return {
      active: goal.steps.filter(step => !step.done),
      completed: goal.steps.filter(step => step.done),
    };
  }

  function activeProjects(projects) {
    return projects.filter(project => !project.archived);
  }

  function collectArchived(projects) {
    return projects.filter(project => project.archived).map(project => ({ project, goals: project.goals }));
  }

  function archivedProjectCount(projects) {
    return projects.filter(project => project.archived).length;
  }

  return { partitionGoals, partitionSteps, activeProjects, collectArchived, archivedProjectCount };
}));
