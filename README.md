# Memory Folio · 自动记忆

跨会话保存偏好、项目约束和参考资料。记忆是能直接阅读和编辑的 Markdown 文件，默认按工作区分开，不需要数据库。

File-based memory for DeepSeek Harness. Each workspace gets a Markdown index and individual facts. Optional ZCode directory sharing and global storage. Independent community project, not affiliated with DeepSeek, ZCode or Anthropic.

**Privacy / 隐私**：索引会进入主模型上下文。后台抽取默认开启，可能额外计费并更新或删除本地记忆。Automatic extraction sends conversation text, index, filenames and up to five existing facts to the configured model. Disable `autoExtract` to stop background extraction. Local storage does not mean offline processing.

## 快速开始

1. 下载仓库，使用 DSH「插件 → 添加插件」选择包含 `package.json` 的目录。也可启用「自定义插件索引」，在「发现」中添加下方索引源并搜索 `Memory Folio`。
2. 新建会话，说「记住：我的周报先写结论，再列行动项」。按需确认写入。
3. 在同一工作区另开会话，询问「我的周报怎样组织？」并核对目录中的 `MEMORY.md`。抽取是异步的，不保证每轮都会写入。

```text
https://raw.githubusercontent.com/shikaiwei1/dsh-memory-folio/main/index.json
```

Install from a local checkout using Plugins → Add plugin, or subscribe to the index above in Discover. Use a new session in the same workspace to verify persistence.

## 工作原理

主会话加载短索引，模型按需打开正文。成功轮后可提取 user、feedback、project、reference 四类事实。没有向量数据库、独立语义召回或自动模型合并。不要同时启用旧版和本包，以免重复抽取或争写同一目录。

Host-only 插件，无独立设置页面。先选路径，再开新会话。

## 选择存储位置

编辑本包 [cordis.patch.yml](./cordis.patch.yml) 中的 `storageMode`，一次只选一种。保存后重启 DSH 并新建会话，用系统提示里的记忆目录或 auto-memory 日志核对。配置行优先于环境变量 DSH_MEMORY_MODE。

|值|路径|范围|
|---|---|---|
|`dsh`（默认）|`<DSH_HOME>/auto-memory/projects/<key>/memory/`|保留旧版分项目记忆|
|`zcode`|`~/.zcode/cli/memories/projects/<key>/memory/`|同工作区与 ZCode 双向读写，忽略 storageDir|
|`global`|`<DSH_HOME>/auto-memory/global/memory/`|此 DSH 根目录的所有工作区共享同一库|

切换只改读写目标，不复制、合并或删除旧库。切回原值即可恢复。全局共享模式会把同一索引暴露给不同项目和模型，请勿混放敏感资料。ZCode 模式可直接改原文件，建议先备份，避免两端同时写同一个文件；锁仅在本插件实例内有效。关闭 autoExtract 不等于只读，前台仍可申请写入。

项目键使用绝对路径的 SHA-256 前 16 位与目录名；Windows 散列前转小写。非本地 ZCode 身份可设 workspaceIdentity，仅 zcode 生效；该固定值会让所有使用这套配置的项目指向同一个 project-<hash>，非必要请留空。

## 其他配置

在同一 config 下填写。`memoryModel` 可指定抽取模型，`memoryProvider` 随之覆盖供应商，不填跟随主会话。`autoDream: true` 开启保守索引维护：5 个不同的已完成会话、24 小时间隔、10 分钟扫描节流；只去重完全相同指针、补齐标准孤立事实，不让模型删除旧事实。默认关闭。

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

本地验证：Node.js 22，运行 `npm test` 和 `npm pack --dry-run`。DSH 版本约束见 `engines.dsh`。本地副本的配置变动请自行备份，升级可能替换包内配置。停用或卸载不会自动擦除磁盘记忆；共用 ZCode 时请勿直接删除共享目录。

## 参考与许可

参考 [ZCode](https://github.com/zai-org/ZCode) 和 [Claude Code Memory](https://code.claude.com/docs/en/memory) 的文件式记忆设计。独立第三方插件，MIT，见 [LICENSE](LICENSE)。
