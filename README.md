# 灵感 List

灵感 List 是一个轻量的 Windows 桌面任务管理工具。它以项目为中心组织工作，支持项目、子目标和执行项三级层级，并提供今日计划、置顶小窗口、灵感收集、回顾、归档和数据备份功能。

## 功能

- 按项目管理任务，支持项目 → 子目标 → 执行项三级结构
- 从多个项目中选择今天要处理的项目并排序
- 置顶计划小窗口，方便在其他应用上方查看今日安排
- 记录还没有形成具体项目的灵感
- 按日期回顾某一天最后保存的计划列表
- 手动归档已完成的大项目，归档后从当前项目列表移除
- 删除项目，历史回顾快照仍然保留
- JSON 数据导入和导出
- Windows 桌面快捷方式和 NSIS 安装包

## 开发运行

需要安装 Node.js 20 或更高版本。

```powershell
npm install
npm start
```

运行测试：

```powershell
npm test
```

构建 Windows 安装包：

```powershell
npm run dist:win
```

安装包会输出到 `release/` 目录。

## 数据存储

桌面版数据保存在当前 Windows 用户的 Electron 数据目录中，主要文件是：

```text
%APPDATA%\灵感 List\workspace.json
```

项目源码和 GitHub 仓库不会包含你的个人任务数据。使用应用内的 JSON 导入和导出功能可以进行备份或迁移。

## 手机版预览

`mobile/` 目录包含手机版 PWA 雏形。它可以部署到支持 HTTPS 的静态网站后，通过 iPhone Safari 添加到主屏幕。当前手机版和桌面版之间通过 JSON 文件交换数据，暂未接入云端实时同步。

本地预览：

```powershell
node mobile/serve.cjs
```

然后打开 `http://127.0.0.1:4173`。

## 发布说明

Windows 安装包通过 GitHub Releases 发布。首次运行未签名的安装包时，Windows 可能显示“未知发布者”提示。
