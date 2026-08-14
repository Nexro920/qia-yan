# 恰言 V0.0.1 架构说明

## 目标

让 Windows 个人版能快速验证“关系档案驱动的恋爱聊天建议”，同时不把业务规则、数据格式或 AI 逻辑绑定到 Electron。未来 iOS 可复用领域契约和用例，而不是复制桌面端代码。

## 运行时边界

```text
React Renderer
    │  仅通过 window.qiaYan 调用；无 Node.js、文件或密钥权限
    ▼
Preload / contextBridge
    │  白名单 IPC：profiles:list、profiles:create、replies:generate
    ▼
Electron Main
    ├─ Application services（用例、输入校验）
    ├─ Domain ports（存储、AI 的稳定接口）
    └─ Infrastructure adapters（SQLite、OpenAI、本地 OCR、凭据库）
```

## 模块责任

| 层 | 目录 | 责任 | 禁止事项 |
| --- | --- | --- | --- |
| Shared | `src/shared` | 领域类型、IPC 契约、未来 JSON 导出格式 | 不依赖 Electron 或 React |
| Application | `src/main/application` | 组合档案、记忆、输入与 AI，执行用例 | 不直接访问 IPC/UI |
| Domain ports | `src/main/domain` | 定义 `ProfileRepository`、`ReplyAssistant` 接口 | 不依赖具体数据库或 OpenAI |
| Infrastructure | `src/main/infrastructure` | 第三方 API、SQLite、本地 OCR、凭据库适配器 | 不包含 UI 决策 |
| IPC | `src/main/ipc` + `src/preload` | 输入/输出白名单与序列化边界 | 不暴露通用 `ipcRenderer` |
| Renderer | `src/renderer` | React 页面与交互状态 | 不读取 API Key、文件系统或数据库 |

## 当前实现状态

正式 Windows 本地实现已经接入，不再在应用运行时使用演示适配器：

1. `SqliteProfileRepository implements ProfileRepository`
   - 本地 SQLite 包含 `relationship_profiles`、`profile_memories`、`generation_records`；AI 非密钥设置位于 `app_settings`。
   - 档案、记忆和记录均使用 UUID 与时间戳；删除档案会在同一事务中删除关联记忆和回复记录。
   - 回复记录在仓储初始化时清理 90 天前的数据。
2. `WindowsCredentialStore`
   - API Key 只存 Windows Credential Manager；主进程按需读取。
   - 不保存在 SQLite、日志或渲染进程；渲染层仅能得知是否已配置。
3. `WindowsLocalScreenshotOcr`
   - 使用 Windows 内置 `Windows.Media.Ocr` 识别 PNG、JPG、JPEG、BMP；优先使用用户语言，随后尝试简体中文及系统已有 OCR 语言。
   - 图片可由文件选择器或 Windows 区域截图提供。区域截图只从剪贴板读取新生成的图片，短暂写入系统临时目录供 Windows OCR 使用，并在 `finally` 中删除。
   - 文本必须在工作台确认/编辑后才调用生成用例；原图不上传也不进入 SQLite。
4. `OpenAIResponsesAssistant`
   - 使用 OpenAI Responses API 真实生成，主进程以 30 秒超时和一次重试请求；请求设置 `store: false`。
   - 输出必须严格符合 JSON schema：恰好 3 条建议、最多 5 条记忆候选。格式异常或建议差异不足不会写入记忆；生成成功时记录写入失败也不会丢弃生成结果。
5. `OpenAiSdkConnectivity`
   - “测试连接”使用所选模型的 `models.retrieve` 校验 Key 和模型访问权限，不创建生成请求。
   - 检测设置 15 秒超时与一次重试；设置页可直接检测未保存的 Key。
6. `GlobalShortcutService`
   - 默认注册 Windows `Ctrl+Alt+A`；设置保存在 SQLite 的非密钥 `app_settings`，可启用、停用和修改。
   - 主进程是唯一能注册系统快捷键和读取剪贴板的层。触发后仅读取当前 `text/plain` 内容，显示并聚焦工作台，再通过白名单事件交给渲染层确认；不会读取窗口内容或剪贴板历史。
   - 新快捷键无法注册（例如被占用）时会恢复旧快捷键，并把清晰错误状态返回设置页；空或非文本剪贴板也只向工作台显示错误，不会发起 AI 请求。
7. 首页（Renderer）
   - 仅消费既有的关系档案列表，在渲染层展示最多 6 个最近更新的档案；不新增系统、数据库或 AI 权限。
   - 首次使用引导不会自动写入示例数据，只有用户点击后才通过既有白名单档案 API 创建对象。

`InMemoryProfileRepository` 与 `DemoReplyAssistant` 仅保留给离线服务测试，不会在桌面应用启动时装配。

## 数据与 iOS 演进

- `src/shared/contracts.ts` 是 Windows 与未来 iOS 的共同语言。新增字段必须兼容旧导出文件，数据导出需加 `schemaVersion`。
- iOS 首版只需实现：本地关系档案 → 粘贴文本 → 同一生成用例协议 → 复制结果。
- 不同步 API Key；跨设备同步、拾光同步都必须是用户显式开启的独立适配器。
- 原始聊天、截图和模型输出不是默认同步对象。仅同步用户确认的结构化资料。

## OpenAI 集成原则

- 使用 Responses API，且只从 Electron 主进程请求。
- 发送最小必要上下文：当前档案、已确认记忆、本次用户输入和用户选择的风格/目标。
- 返回严格校验为 3 条建议和最多 5 条待确认记忆；模型输出不是可信事实。
- 默认表达为“日常自然，带一点幽默”，同时保留一条低压力保守建议。

## 已知范围与后续实现

当前桌面端已实现全局快捷键与剪贴板文本确认。尚未实现 JSON 导入导出/清理、常用表达收藏、最终复制版本记录、独立开场白页面与 iOS 客户端。后续能力必须通过新的显式 IPC 契约和应用服务接入，不能让渲染层获得系统或数据库的通用权限。

## 验证要求

任何提交至少通过：

```powershell
pnpm typecheck
pnpm test
pnpm build
```

当前测试覆盖配置保存/密钥校验、生成输入与高风险拦截、OCR 空结果与超时映射、全局快捷键的成功注册与冲突回退、当前剪贴板的纯文本/空文本/非文本处理，以及 SQLite 中跨档案记忆/记录隔离与删除级联。后续应补充 IPC 截图流程、真实 Responses API 的网络契约 mock、渲染层确认行为和数据导入导出的测试。
