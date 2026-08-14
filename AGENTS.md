# 恰言工程约定

## 命令

- 安装：`pnpm install`
- 开发：`pnpm dev`
- 类型检查：`pnpm typecheck`
- 单测：`pnpm test`
- 构建：`pnpm build`

## 安全边界

- React 渲染进程只能使用 `window.qiaYan` 的显式 API；不要开启 `nodeIntegration`，不要暴露通用 IPC。
- API Key 只能由主进程通过系统凭据库读取。不得写进 `.env`、源码、数据库、导出文件、日志或错误消息。
- 聊天截图必须本地 OCR，且由用户确认文本后才能进入 AI 请求。
- 不实现自动读取第三方聊天窗口、自动发送、窗口注入或后台聊天监控。

## 架构边界

- 领域类型放在 `src/shared`，不得依赖 Electron/React；这是未来 iOS 复用契约。
- 新增业务行为优先新增应用服务和端口接口，再实现基础设施适配器。
- 渲染层不应直接依赖 OpenAI、SQLite 或系统 API。
- 任何记忆写入必须具备 `certainty`、`status` 和用户确认流程。

## 质量

- 变更后运行 `pnpm typecheck`、`pnpm test`、`pnpm build`。
- 每个新用例至少覆盖成功路径和一项边界/失败路径。
- 不要将演示适配器误用于正式发布；真实存储、OCR、密钥和 AI 实现均应可替换。
