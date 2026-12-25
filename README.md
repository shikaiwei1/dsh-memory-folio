# Memory Folio · 自动记忆

### 新会话，旧默契。

让 DeepSeek Harness 记住你的偏好、项目约定和踩过的坑。**可配置与其他 Agent 共用记忆库（目前适配 ZCode）。**

成功完成一轮对话后，Folio 会在后台尝试提炼值得长期保留的内容，写成可读、可改的 Markdown 事实；下次在同一工作区开新会话，短索引自动载入，细节由模型按需读取。

**一个插件，三种记忆位置，详情页直接切换：**

| `storageMode` | 记忆放在哪 | 适用场景 |
|---|---|---|
| `dsh`（默认） | DSH 独立的工作区记忆 | 只想在 DSH 里按项目记忆 |
| `zcode` | ZCode 原生工作区记忆目录 | 当前适配的 Agent：与 ZCode 共用当前工作区记忆库 |
| `global` | DSH 全局共享记忆 | 在所有项目复用偏好和经验 |

纯 Markdown，无数据库、向量库或额外常驻服务。后台抽取可关闭，也可单独指定抽取模型。

## 为什么是 Memory Folio？

- **可配置的跨 Agent 共用记忆。** 当前适配 ZCode 的原生工作区记忆目录：可选 `storageMode: zcode`，沿用 ZCode 的工作区目录算法与字段格式，让 DSH 和 ZCode 读写同一个工作区的 `MEMORY.md` 与事实文件。截至 2026-12-25，在本轮 1,803 条公开插件索引样本中未发现第二款直接这样共用的插件。
- **一个插件，三种记忆位置。** 默认按工作区隔离；可改为与其他 Agent 共用记忆库（当前是 ZCode），或切到 `global` 跨工作区共享。切换只换读写位置，不搬动旧库。
- **记忆就是一页页 Markdown。** 不需要数据库、向量库或额外服务。事实可直接阅读和修改；抽取只更新它读过且之后未被改动的旧事实。
- **自动抽取交给你定。** 默认在成功轮后后台尝试提炼；可用 `autoExtract: false` 停掉，或使用独立模型。

> 跨 Agent 共用目前仅适配 ZCode，其他 Agent 尚无适配器。ZCode 共用按开源源码对齐；使用前请备份，并避免两端同时写同一库。

## 隐私与成本

**索引会进入主模型上下文。** 后台抽取默认开启，可能额外计费并更新或删除本地记忆。Automatic extraction sends conversation text, index, filenames and up to five existing facts to the configured model. Disable `autoExtract` to stop background extraction. Local storage does not mean offline processing.

自动抽取在成功轮后异步运行，不保证每轮写入；没有实质用户文字、取消、直接写入或无变化时可能跳过。详见下方[其他配置](#其他配置)。这是独立社区项目，与 DeepSeek、ZCode 或 Anthropic 无隶属关系。

## 快速开始

1. 在 DSH「插件 → 添加插件」输入 `dsh-memory-folio` 安装并启用。若使用源码目录，请先在该目录运行 `npm ci --ignore-scripts`。也可启用「自定义插件索引」，在「发现」中添加下方索引源并搜索 `Memory Folio`。
2. 新建会话，说「记住：我的周报先写结论，再列行动项」。按需确认写入。
3. 在同一工作区另开会话，询问「我的周报怎样组织？」并核对目录中的 `MEMORY.md`。抽取是异步的，不保证每轮都会写入。

```text
https://raw.githubusercontent.com/shikaiwei1/dsh-memory-folio/main/index.json
```

Install from a local checkout using Plugins → Add plugin, or subscribe to the index above in Discover. Use a new session in the same workspace to verify persistence.

## 工作原理

主会话加载短索引，模型按需打开正文。成功轮后可提取 user、feedback、project、reference 四类事实。索引在会话创建、每个完成轮后及抽取后刷新；不轮询文件。没有向量数据库、独立语义召回或自动模型合并。不要同时启用旧版和本包，以免重复抽取或争写同一目录。

启用后进入 **插件 → 已安装 → Memory Folio → 记忆设置**。可选择记忆位置、调整自动抽取和索引整理、指定抽取模型与供应商，或管理前台写权限。点击 **保存设置** 才会写入 DSH 配置，不需要编辑插件文件。离开页面会丢弃未保存的修改。

## 选择存储位置

保存后请新建会话核对记忆目录。已有助手保留原目录和写权限，避免把旧对话写到新库。自动抽取、模型和整理设置用于后续任务，不中断已经开始的请求。升级前若手改过包内配置，请先备份并在升级后核对。

|值|路径|范围|
|---|---|---|
|`dsh`（默认）|`<DSH_HOME>/auto-memory/projects/<key>/memory/`|保留旧版分项目记忆|
|`zcode`|`~/.zcode/cli/memories/projects/<key>/memory/`|当前适配的 Agent；同工作区与 ZCode 双向读写，忽略 storageDir|
|`global`|`<DSH_HOME>/auto-memory/global/memory/`|此 DSH 根目录的所有工作区共享同一库|

切换只改读写目标，不复制、合并或删除旧库。切回原值即可恢复。全局共享模式会把同一索引暴露给不同项目和模型，请勿混放敏感资料。ZCode 模式直接修改 ZCode 原有目录，建议先备份，避免两端同时写同一个文件；锁仅在本插件实例内有效。关闭 autoExtract 不等于只读，前台仍可申请写入。

项目键使用绝对路径的 SHA-256 前 16 位与目录名；Windows 散列前转小写。非本地 ZCode 身份可设 `workspaceIdentity`，仅 zcode 生效；该固定值会让所有使用这套配置的项目指向同一个 project-<hash>，非必要请留空。

## 其他配置

详情页的 `memoryModel` 可指定抽取模型，`memoryProvider` 随之覆盖供应商，不填跟随主会话。`autoDream: true` 开启保守索引维护：5 个不同的已完成会话、24 小时间隔、10 分钟扫描节流；只去重完全相同指针、补齐标准孤立事实，不让模型删除旧事实。默认关闭。其余高级字段仍由 DSH 的插件行配置管理。

`agentScopes: { reviewer: local }` 仅匹配子会话 agentPreset，支持 user/project/local；用户级在 DSH 存储根或 ZCode cli 下的 agent-memory，项目级和本机级在工作区 .dsh 或 .zcode 下的 agent-memory、agent-memory-local。子代理不参与主库抽取。请自行确保 local 不被提交。

| 字段 | 默认 | 说明 |
|---|---|---|
| `enabled` | `true` | 整个插件开关；false 时不注册 prompt、不抽取 |
| `autoExtract` | `true` | 每轮后是否后台抽取；关掉后只保留「模型自己用文件工具记」 |
| `grantWritableRoot` | `false` | 给主 session 注册 memory 目录的 sandbox writable root |
| `maxIndexLines` | `200` | 加载/注入 MEMORY.md 的最大行数（1–2000） |
| `maxIndexChars` | `25000` | 最大字符数（200–200000） |
| `maxTranscriptChars` | `16000` | 给抽取模型的 transcript 上限（截尾） |
| `minUserChars` | `0` | 默认至少 3 个空格分词或含中文且至少 8 字符，正数改用总字符门槛 |
| `extractionMaxTokens` | `1400` | 抽取模型输出上限 |
| `extractionTimeoutMs` | `120000` | 抽取超时 |
| `maxFactChars` | `4000` | 单条事实正文上限 |
| `storageDir` | `<DSH_HOME>/auto-memory` | 换一个记忆根目录（绝对路径） |

抽取在成功轮后异步运行，可能产生独立模型费用。会发送本轮用户/助手文字、索引、文件名及最多 5 个相关旧事实全文给抽取模型。发现直接写入、无实质用户文字、取消或无变化可能不保存。查看 memory-folio 日志中的 saved、skipped、failed。前台默认不额外授予目录写权限，后台插件仍直接写入。

## 开发与卸载

本地验证：Node.js 22，运行 `npm ci --ignore-scripts`、`npm test` 和 `npm pack --dry-run`。DSH 版本约束见 `engines.dsh`。停用或卸载不会自动擦除磁盘记忆；与 ZCode 或其它 Agent 共用时请勿直接删除共享目录。

## 参考与许可

参考 [ZCode](https://github.com/zai-org/ZCode) 和 [Claude Code Memory](https://code.claude.com/docs/en/memory) 的文件式记忆设计。独立第三方插件，MIT，见 [LICENSE](LICENSE)。
