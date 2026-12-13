# 灵感 List iPhone PWA 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** 为 iPhone 提供可添加到主屏幕的轻量 PWA，支持今日计划、项目层级、灵感、回顾、归档和电脑版 JSON 导入导出。

**Architecture:** 在 `mobile/` 建立独立原生 Web 界面，通过共享的 `workspace-core.js` 重用桌面端数据规则。PWA 将状态保存于当前设备的 LocalStorage，支持 JSON 文件迁移。静态 Web App manifest 与 Service Worker 提供安装和离线外壳。

**Tech Stack:** 原生 HTML、CSS、JavaScript、Web App Manifest、Service Worker、Node.js 测试。

## Global Constraints

- 手机端无需安装运行时依赖，使用 Safari 打开 HTTPS 部署链接并添加到主屏幕。
- 手机和电脑暂不自动同步，使用桌面端导出的 JSON 备份迁移数据。
- 不修改桌面端的项目、归档、回顾或 JSON 格式语义。
- iPhone 页面适配安全区、触屏和单手导航，避免依赖 hover 或桌面浮窗。

---

### Task 1: 共享工作区数据规则

**Files:**
- Create: `workspace-core.js`
- Modify: `workspace.cjs`
- Test: `tests/workspace.test.cjs`

**Interfaces:**
- `workspace-core.js` 在 Node.js 环境导出既有 workspace API，在浏览器环境挂载 `window.workspaceCore`。
- `workspace.cjs` 保持现有 Node 调用兼容并转发至共享模块。

- [ ] 将当前 workspace 实现以 UMD 包装放入 `workspace-core.js`，保持 `localDay`、`todayIds`、`goalDone`、`progress`、`createReview`、`ensureReview`、`createDemo`、`validateState`、`applyAction` 接口不变。
- [ ] 将 `workspace.cjs` 改为导出共享模块。
- [ ] 运行 `npm.cmd test`，确认既有桌面行为测试仍通过。

### Task 2: PWA 应用外壳与设备本地存储

**Files:**
- Create: `mobile/index.html`
- Create: `mobile/styles.css`
- Create: `mobile/app.js`
- Create: `mobile/manifest.webmanifest`
- Create: `mobile/service-worker.js`

**Interfaces:**
- `mobile/app.js` 使用 `window.workspaceCore` 与 `window.taskGroups`，存储键为 `linggan-mobile-workspace-v1`。
- 导航视图为 `today`、`projects`、`ideas`、`review`、`archive)。

- [ ] 建立简体中文 PWA 文档，设置 viewport safe-area、manifest、apple touch icon、共享数据脚本和 task group 脚本。
- [ ] 建立底部五项触屏导航和独立滚动内容区，默认展示今日。
- [ ] 初始化时读取 LocalStorage，首次使用从 `createDemo()` 建立示例工作区。
- [ ] 所有修改经 `applyAction()` 后写回 LocalStorage，监听午夜日期更新。
- [ ] 创建 manifest，使用现有 512px 应用图标和 standalone 显示模式。

### Task 3: 今日、项目、归档及任务操作

**Files:**
- Modify: `mobile/app.js`
- Modify: `mobile/styles.css`

- [ ] 今日视图展示当天项目并提供上移、下移、移出今日、层级切换和任务勾选。
- [ ] 项目视图展示未归档项目，支持打开详情、新增项目、新增子目标与执行项。
- [ ] 项目详情使用逐层展开的紧凑列表，完成子目标进入完成区。
- [ ] 项目可手动归档，归档视图按项目展开全部子目标与执行项，提供恢复和二步删除。
- [ ] 所有按钮具备至少 44px 触控区域及 accessible label。

### Task 4: 灵感、回顾及 JSON 迁移

**Files:**
- Modify: `mobile/app.js`
- Modify: `mobile/index.html`
- Modify: `mobile/styles.css`

- [ ] 灵感视图支持新建和编辑标题、备注。
- [ ] 回顾视图使用原生日期选择器展示对应日期快照。
- [ ] 支持导入经过 `validateState()` 校验的桌面 JSON 备份，确认后替换本机工作区。
- [ ] 支持导出 JSON 并用 Blob 下载。
- [ ] 导入错误时显示可理解的信息，取消导入不改动当前数据。

### Task 5: 离线外壳与实机尺寸验收

**Files:**
- Modify: `mobile/service-worker.js`
- Modify: `.gitignore`

- [ ] Service Worker 预缓存 PWA 外壳、脚本、样式、manifest 和图标，未缓存的网络访问使用网络优先策略。
- [ ] 运行所有 Node 测试和语法检查。
- [ ] 使用 Playwright 在 390×844 视口检查导航、层级、滚动、回顾、归档以及 JSON 导入导出。
- [ ] 在项目内说明用户打开 HTTPS 链接后通过 Safari“分享 → 添加到主屏幕”安装。
- [ ] 明确部署和跨设备云同步仍需后续配置托管及云端存储。

