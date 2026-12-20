# DSH Tool Lazy Dispatcher (动态工具惰性折叠与渐进式调度器)

[English](./README.md) | 简体中文

适用于 **DeepSeek Harness (DSH)** 与 **Cordis** 生态的高性能动态工具惰性折叠（Lazy Folding）与渐进式暴露（Progressive Disclosure）调度插件。

专为解决大模型上下文膨胀、工具 Schema 冗余以及本地 `llama-server` / vLLM 的 **前缀缓存（KV Cache）频繁失效** 难题而设计。

---

## 📖 诞生背景与痛点

在现代自主智能体（Agentic Coding）中，随着 MCP 服务器、工作流工具、领域插件的引入，注册的工具数量经常迅速膨胀到 **100 ~ 150+** 个。

传统方式是将所有工具的完整 JSON Schema 扁平地暴露在每轮 LLM 请求的顶层 Wire Schema 中，这带来了灾难性的性能瓶颈：

1. **上下文严重浪费**：130+ 个工具的 Schema 和长描述会强行吃掉 **3,000 ~ 8,000 tokens**，每轮多轮对话都在重复传输巨额冗余数据。
2. **本地模型 KV Cache 频繁失效**：在本地运行 `llama-server` 等推理后端时，随会话动态变化的工具描述会导致 LCP 前缀缓存被无情击穿，造成巨大的首字生成延迟（TTFT）与 GPU 算力浪费。
3. **多模态与媒体块易丢失**：一般的工具代理如果没有经过底层针对性适配，经常在透传结果时将多模态数据强转为纯文本（例如把图片换成 `[image block]`），导致视觉大模型无法查看截图和图像。

---


### 工具折叠与预算

常驻名单按工具的准确名称匹配，不自动猜别名。观察到模型请求后，不在该请求里的自定义名称会提示，但不会删除；不同会话或预设的工具可能不同。官方搜索工具在新旧版本中都叫 `grep`，不是旧 GUI 表里的 `grep_search`。

在「旧版历史统计」可以隐藏和恢复旧计数；「迁移旧版调用统计」可生成 JSON 备份、导入到别的浏览器或 Web 地址，也可明确清空旧计数。导入对同一个工具取较大值，不会累加或改动新版统计。还在用没有导出的旧版时，可先从原站点的本地存储复制 `dsh.tool_call_stats` 的 JSON。

打开 **设置 → 工具折叠与预算**，也可从 **插件 → DSH Lazy Dispatcher → 配置** 进入。「动态折叠工具」也能从通用设置快捷切换，默认开启；关掉后，模型直接收到当前 Agent 本来有权限使用的工具清单。开启时可在表里搜索、逐项设为常驻或折叠，也可手填工具全名。「恢复推荐清单」会清除自定义。按 **保存** 后下一次模型请求生效，不用重启。正在处理的请求不受影响。工具清单变化后，当前会话可能暂时少命中部分前缀缓存，响应也可能稍慢。

看板显示当前会话已收到的请求中的工具；还没收到请求时会标明是参考目录。调用次数保存在当前浏览器，可查看当前会话或本浏览器累计；`call_tool` 会记到被代理的工具，可清空相应范围。旧版累计单独显示，不跟新版叠加。表头支持按名称、描述、分类、Token、调用次数和状态双向排序。预算对比包含折叠目录开销，Token 是估算，不是模型账单或缓存命中；没有可靠估值的条目会单独标示。YAML 的 `pinnedTools` 追加项和三项调度工具，在当前 Agent 有权限时始终保留。原有权限和 PTC 路径不变。

无界面时可在插件配置里设 `lazyToolFolding`、`useCustomPinnedTools` 和 `customPinnedTools: "工具名 另一个工具名"`。同一 profile 若还保留旧版 `ui-settings` 的总开关或替换清单，会在首次启动时补到新配置的空缺处，不会覆盖已设的新值。也可以从看板「导入旧版配置」粘贴这两项后保存。原有 YAML 追加项仍兼容。


## ⚡ 核心设计与特性

本插件通过 **三层渐进式暴露协议（Progressive Tool Disclosure）** 彻底解决上述问题：

### 1. 顶层 Wire Schema 极简化（~80% 瘦身）
- 顶层默认仅常驻 DSH 官方内置核心工具：文件（`read`, `read_image`, `write`, `edit`, `str_replace_editor`）、搜索（`glob`, `grep`）、终端（`bash`, `pwsh`）、子代理（`subagent`）、网络（`web_search`, `web_fetch`）、技能（`skill`）、交互（`ask_user_question`）、规划（`todo_write`）、成果物（`present`）、元工具及 PTC 传输（`list_tools`, `get_tool_schema`, `call_tool`, `run_code`）。
- 本地扩展或 MCP 工具请通过 `pinnedTools` 配置按需常驻；其余低频与重型工具动态折叠。

### 2. 动态工具发现工具：`list_tools` (单次查询返回完整用法)
- 大模型遇到不确定的需求或不知道用什么工具时，无需靠猜，直接调用 `list_tools` 动态检索。
- 支持 `action: 'search' | 'list'`，支持关键词与意图模糊搜索（如 `query: "screenshot"`、`query: "image"`、`query: "git"`）。
- **一次查询返回完整用法**：对任何检索 `query`，单次调用即可返回每个匹配工具的完整长描述（不截断）以及紧凑的参数 JSON Schema。若匹配工具数超出 `maxFullResults`（默认 10），前 10 个展示完整用法，其余工具仅列出名称。
- **单行精简目录**：无查询词的纯浏览 `action: 'list'` 保留紧凑单行格式（约 200 字符内），避免长文本污染。

### 3. 按需拉取 Schema：`get_tool_schema` (支持单工具及批量)
- 模型发现所需工具后，可按需查询特定工具的完整参数规范与 JSON Schema，支持单个 `name` 或批量 `names: [...]` 查询。

### 4. 万能代理调用：`call_tool`（100% 多模态保真与 UI 卡片复用）
- 模型直接通过 `call_tool({ name, arguments })` 代理执行被折叠的工具。
- **媒体块零损失**：深度适配 DSH 的 `ContentBlock` 管线，底层透传 `ImageBlock` 及其附件元数据。`read_image`、浏览器截图、多媒体分析等工具生成的图片能够 **原样送达视觉模型与 Web UI**。
- **UI 卡片无缝复用**：自动代理目标工具的 `presentCall` 与 `presentResult`，复用专业 UI 卡片展示与元数据透传，兜底保障安全回退。

---

## 📊 架构对比

### 改造前（传统全量暴露模式）
```
┌────────────────────────────────────────────────────────┐
│  LLM Context Window                                    │
│  ├── System Prompt                                     │
│  └── Top-Level Wire Tool Schemas (130+ 工具完整定义)   │ ← 占用 6,000+ Tokens!
│      ├── read, write, bash, edit...                    │
│      ├── 80+ 个 MCP 工具 (长篇英文参数与复杂嵌套)       │
│      └── 40+ 个领域工具 (工作流、团队、数据库...)       │
└────────────────────────────────────────────────────────┘
每次对话重复传输，本地 KV Cache 极易颠簸失效！
```

### 改造后（渐进式暴露模式）
```
┌────────────────────────────────────────────────────────┐
│  LLM Context Window                                    │
│  ├── System Prompt (极简 Progressive Disclosure 指引)   │
│  └── Top-Level Wire Tool Schemas (仅 ~15 个核心工具)   │ ← 仅需 ~1,200 Tokens!
│      ├── 常用文件与终端 (read, write, bash, pwsh...)    │
│      ├── list_tools      ← 动态模糊搜索 120+ 个折叠工具 │
│      ├── get_tool_schema ← 按需查单个工具 Schema        │
│      └── call_tool       ← 万能代理执行 (多模态完整保留) │
└────────────────────────────────────────────────────────┘
日常交互极速响应，需要高级能力时按需三步调用：
[list_tools] ──> [get_tool_schema] ──> [call_tool]
```

---

## 📌 DSH 版本兼容性

| 插件版本 | DeepSeek Harness | 折叠方式 |
|---|---|---|
| `1.3.0` | [`0.3.0-rc.4`](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.3.0-rc.4) | 原生工具注册表视图；工具权限和审批规则照常生效 |
| `1.2.0` | `0.2.2-alpha.2` API 线 | 旧版 `tools.restrict()` 与批量执行 |
| `1.1.0` 及更早 | 早于 `0.2.2-alpha.2` 的旧 API | 旧版提示词钩子与单次执行器 |

在 0.3.0-rc.4 中，在 **host 层**安装一次即可（默认补丁就是这样加载的）。
只有当前原生注册表本来就允许三个元工具，插件才会折叠。插件不会替换 agent 或 preset 的根注册表、
扩大允许列表，或改变 PTC 的 `run_code` 路径。使用独立执行主机注册表的 agent 仍使用原注册表。
如果 host 的同一作用域已经配置执行主机注册表，请设置 `lazyToolFolding: false`，不要在该作用域挂第二个注册表。
旧版 Harness 请保留对应的旧插件；其他 0.3 构建尚未验证。

---



## 🚀 安装与启用

### 方式一：在 DSH 图形界面直接安装（最推荐）

1. 打开 DeepSeek Harness Web UI 或桌面客户端。
2. 进入 **插件管理 / 设置** 页面，点击 **「添加插件」** 按钮。
3. 在弹出的输入框中直接粘贴本项目的 GitHub 仓库地址：
   ```text
   https://github.com/tigermkiiiddd/dsh-tool-lazy-dispatcher
   ```
   *(亦可简写输入 `github:tigermkiiiddd/dsh-tool-lazy-dispatcher` 或 `tigermkiiiddd/dsh-tool-lazy-dispatcher`)*
4. 点击 **「安装」**，DSH 将自动下载代码、构建并挂载生效。

---

### 方式二：通过 DSH CLI 命令行安装

在 DSH 根目录或对应 profile 下执行：
```bash
dsh plugin --profile web add github:tigermkiiiddd/dsh-tool-lazy-dispatcher
```

---

### 方式三：手动配置与二次开发

1. 在项目或 profile 中从 GitHub 安装依赖：
```bash
pnpm add github:tigermkiiiddd/dsh-tool-lazy-dispatcher
```

2. 在 Cordis 配置补丁文件（如 `cordis.patch.yml`）中挂载插件：
```yaml
- insert:
    - id: tool-lazy-dispatcher
      name: 'dsh-tool-lazy-dispatcher'
      config:
        # 可选：配置额外常驻的高频工具名单（如截图工具）
        pinnedTools:
          - read_image
          - mcp__chrome__take_screenshot
          - mcp__sprite-pipeline__inspect_node_media

```

---

## 🛠️ API 工具参考

### 1. `list_tools`
动态搜索或列出可用工具。通过 `query` 检索时一次性返回完整用法与参数 Schema。

| 参数 | 类型 | 必填 | 说明 |
| :--- | :--- | :--- | :--- |
| `action` | `'search' \| 'list'` | 否 | 操作类型：`'search'`（关键词检索，默认）或 `'list'`（列出全部目录） |
| `query` | `string` | 否 | 意图或能力关键词（如 `"image"`、`"screenshot"`、`"database"`） |
| `category` | `string` | 否 | 可选分类过滤 |

**调用示例**：
```json
{
  "name": "list_tools",
  "arguments": {
    "action": "search",
    "query": "screenshot"
  }
}
```

### 2. `get_tool_schema`
按需查询特定工具或批量工具的完整 JSON Schema。

| 参数 | 类型 | 必填 | 说明 |
| :--- | :--- | :--- | :--- |
| `name` | `string` | 否* | 单工具查询的目标工具名 |
| `names` | `string[]` | 否* | 批量工具查询的目标工具名数组 |

*\*`name` 与 `names` 至少需提供其一。*

**调用示例**：
```json
{
  "name": "get_tool_schema",
  "arguments": {
    "names": ["mcp__chrome__take_screenshot", "read_image"]
  }
}
```

### 3. `call_tool`
万能代理执行入口。

| 参数 | 类型 | 必填 | 说明 |
| :--- | :--- | :--- | :--- |
| `name` | `string` | 是 | 目标工具全名 |
| `arguments` | `object \| string` | 否 | 传给目标工具的参数载荷（对象或 JSON 字符串均支持） |

**调用示例**：
```json
{
  "name": "call_tool",
  "arguments": {
    "name": "mcp__chrome__take_screenshot",
    "arguments": {
      "fullPage": true
    }
  }
}
```

---

## 🧪 测试

仓库自带一套 Vitest 用例，覆盖元工具注册、模糊检索、schema 查询、派发执行与多模态 `ImageBlock` 保真。

### 测试环境

测试在固定的 0.3.0-rc.4 源码工作区中运行，使用真实的 Cordis、Tools、AgentLoop 与原生注册表，模型用脚本替代。不需要 API Key，也不会调用模型。先用 Harness 要求的 Node 和 pnpm 版本安装其工作区依赖。

CI 用原版 rc.4 的 `dsh plugin --profile web add` 把**实际 npm 安装包**装入隔离配置，再通过 Chromium 检查旧设置、旧统计、工具表和保存重开。随后只移除测试副本的客户端导出，确认设置入口检查会报错。需要 pnpm 在 PATH 上；这不代替原生桌面整包或真实模型缓存验收。

同一浏览器测试也会从 Harness 发送会话给本地假模型，检查请求里的真实工具清单和临时工作区的实际工具结果，包括发现工具、查参数、代理调用、会话中切换开关、常驻后直调，以及刷新后计数不重复；不需要模型 API Key，也不判断真实模型会不会主动选对工具。

```sh
npm run build
npx playwright@1.61.1 install chromium
npm run test:packaged-gui
```


### 怎么跑

把脚本指向一个 DSH 检出即可：它会把本仓库的 `src/` 与 `tests/` 暂存进 DSH workspace（必须是 `packages/<group>/<pkg>/` 两级目录，DSH 的 vitest include 才匹配得到），用 DSH 自己的 Vitest 跑完再清理：

```bash
# DSH 检出放在本仓库旁边会被自动发现，也可以用 DSH_HOME 指定
node scripts/test-in-dsh.mjs

# 显式指定位置
node scripts/test-in-dsh.mjs --dsh /path/to/deepseek-harness

# 保留暂存副本，便于排查
node scripts/test-in-dsh.mjs --keep
```

CI（`.github/workflows/ci.yml`）对固定的 DSH 基线做同样的事——所以那边的失败永远反映真实运行时，而不是 npm 上滞后的副本。

---

## 📄 License

[MIT License](./LICENSE) © 2026 tigermkiiiddd
