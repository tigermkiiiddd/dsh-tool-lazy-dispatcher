// DSH rc.4 client factory: only uses that client's authorized, already loaded Session feed.
window.__ModuleLoader__.load({ id: 'dsh-tool-lazy-dispatcher', factory: (require) => {
  const { createElement: h, useState, useSyncExternalStore } = require('react')
  const catalog = {"defaults":["read","read_image","write","edit","str_replace_editor","glob","grep","bash","pwsh","subagent","web_search","web_fetch","skill","ask_user_question","todo_write","present","list_tools","get_tool_schema","call_tool","run_code"],"mandatory":["list_tools","get_tool_schema","call_tool"],"reference":[{"name":"read","zh":"读取文件","en":"Read File","category":"file","estimate":380,"description":"读取指定路径文件内容"},{"name":"read_image","zh":"读取图片","en":"Read Image","category":"file","estimate":400,"description":"读取并在上下文渲染图片附件"},{"name":"write","zh":"写入文件","en":"Write File","category":"file","estimate":420,"description":"全量写入文件内容"},{"name":"edit","zh":"编辑文件","en":"Edit File","category":"file","estimate":450,"description":"局部替换文件指定文本块"},{"name":"str_replace_editor","zh":"精确文本替换","en":"String Replace","category":"file","estimate":410,"description":"精确匹配并替换内容"},{"name":"find_by_name","zh":"文件名搜索","en":"Find by Name","category":"search","estimate":320,"description":"按名称或模式查找文件"},{"name":"grep_search","zh":"正则/文本搜索","en":"Grep Search","category":"search","estimate":390,"description":"在工作区多文件快速搜索文本"},{"name":"glob","zh":"Glob 通配符查找","en":"Glob Search","category":"search","estimate":310,"description":"按通配符模式展开匹配路径"},{"name":"bash","zh":"Bash 命令行","en":"Bash Shell","category":"shell","estimate":520,"description":"在终端执行 Bash 脚本命令"},{"name":"pwsh","zh":"PowerShell 命令行","en":"PowerShell","category":"shell","estimate":520,"description":"在终端执行 PowerShell 命令"},{"name":"subagent","zh":"子代理派发","en":"Spawn Subagent","category":"subagent","estimate":680,"description":"派发独立会话的子代理协作执行"},{"name":"subagent_list_agents","zh":"查询活跃子代理","en":"List Subagents","category":"subagent","estimate":280,"description":"获取当前活跃的子代理状态列表"},{"name":"web_search","zh":"网页搜索","en":"Web Search","category":"web","estimate":410,"description":"调用搜索引擎检索外部互联网资讯"},{"name":"web_fetch","zh":"网页内容抓取","en":"Web Fetch","category":"web","estimate":460,"description":"抓取并解析网页为纯文本或 Markdown"},{"name":"skill","zh":"专业技能调用","en":"Run Skill","category":"skill","estimate":490,"description":"激活并调用内置或外部专业技能"},{"name":"ask_user_question","zh":"询问用户选择","en":"Ask Question","category":"plan","estimate":360,"description":"向用户提出单选/多选确认选项"},{"name":"todo_write","zh":"任务清单管理","en":"Update Todos","category":"plan","estimate":780,"description":"更新多步骤任务清单与执行进度"},{"name":"list_tools","zh":"检索与列出可用工具","en":"List / Search Tools","category":"meta","estimate":190,"description":"按关键词模糊检索或列出所有已折叠的专业工具"},{"name":"get_tool_schema","zh":"查询工具完整 Schema","en":"Get Tool Schema","category":"meta","estimate":180,"description":"按需查询被折叠工具的完整参数和用法"},{"name":"call_tool","zh":"万能折叠工具代理","en":"Call Tool (Proxy)","category":"meta","estimate":210,"description":"代理执行任何被折叠的工具"},{"name":"workflow","zh":"复杂工作流编排","en":"Workflow Engine","category":"domain","estimate":4800,"description":"多阶段 DAG 异步子任务调度与流程引擎"},{"name":"tool_team","zh":"多智能体团队协作","en":"Agent Team","category":"domain","estimate":6200,"description":"多角色代理协同、会话中继与角色分配"},{"name":"tool_jobs","zh":"后台长作业管理","en":"Background Jobs","category":"domain","estimate":1800,"description":"启动、监控与终止异步常驻后台进程"},{"name":"tool_schedule","zh":"定时与周期调度","en":"Scheduler","category":"domain","estimate":1900,"description":"配置 Cron 表达式或倒计时定时触发器"},{"name":"tool_lsp","zh":"语言服务器 (LSP)","en":"LSP Diagnostics","category":"domain","estimate":3100,"description":"代码定义跳转、类型检查与语义重构"},{"name":"tool_session_query","zh":"历史会话向量查询","en":"Session Query","category":"domain","estimate":1500,"description":"多轮对话历史记忆与相似度检索"},{"name":"tool_goal","zh":"自主长任务目标追踪","en":"Goal Tracking","category":"domain","estimate":2200,"description":"长时间全自主执行直到达成目标"},{"name":"tool_plugin_manager","zh":"插件安装与包管理","en":"Plugin Manager","category":"domain","estimate":1800,"description":"安装、配置、卸载 Cordis 插件与运行时包"},{"name":"tool_plugin_market","zh":"插件市场检索","en":"Plugin Market","category":"domain","estimate":1600,"description":"检索与发现社区插件库"},{"name":"grep","zh":"grep","en":"grep","category":"domain","estimate":null,"description":""},{"name":"present","zh":"present","en":"present","category":"domain","estimate":null,"description":""},{"name":"run_code","zh":"run_code","en":"run_code","category":"domain","estimate":null,"description":""}],"directoryHeader":["## Specialized & Domain Tools (Progressive Disclosure)","To optimize KV Cache and context tokens, full parameter schemas for specialized domain tools are folded.","- To search/discover tools: call `list_tools({ query: \"<keyword>\" })` (returns complete descriptions and parameter schemas for matching tools in one call).","- To view all tool categories or directory: call `list_tools({ action: \"list\" })`.","- To inspect complete parameter specifications: call `get_tool_schema({ name: \"<tool_name>\" })`.","- To execute any folded tool: call `call_tool({ name: \"<tool_name>\", arguments: { ... } })`.","","### Directory of Folded Tools:"]}
  const ns = 'tool-lazy-dispatcher'
  const pinnedDefaults = new Set(catalog.defaults)
  const mandatory = new Set(catalog.mandatory)
  const reference = new Map(catalog.reference.map(tool => [tool.name, tool]))
  const splitNames = value => [...new Set(String(value ?? '').split(/[\s,]+/).filter(Boolean))]
  const nameOk = value => typeof value === 'string' && /^[\w.:-]{1,256}$/.test(value)
  const estimate = value => Math.ceil(new TextEncoder().encode(value).length / 4)
  const lang = () => /^zh\b/i.test(document.documentElement.lang)
  const copy = (zh, en) => lang() ? zh : en

  const sessionPrefix = 'dsh.lazy-dashboard.v1.'
  const legacyKey = 'dsh.tool_call_stats'
  const hideLegacyKey = 'dsh.lazy-dashboard.hide-legacy'
  const cacheNote = () => copy(
    '保存后，下一次模型请求使用新设置，无需重启。正在处理的请求不受影响。工具清单变化后，当前会话可能暂时少命中部分前缀缓存，响应也可能稍慢。',
    'Saved changes apply to the next model request without a restart. Requests in progress are unaffected. A change to the tool list may temporarily reduce prefix-cache hits and slow responses in the current session.')
  function validCounts(raw) {
    const map = new Map()
    for (const item of Array.isArray(raw) ? raw : []) {
      if (!Array.isArray(item)) continue
      const [name, count] = item
      if (nameOk(name) && Number.isSafeInteger(count) && count > 0) map.set(name, count)
    }
    return map
  }
  function sessionState(key) {
    if (key) try {
      const value = JSON.parse(localStorage.getItem(key) ?? 'null')
      return { high: Number.isSafeInteger(value?.high) ? value.high : -1, counts: validCounts(value?.counts) }
    } catch {}
    return { high: -1, counts: new Map() }
  }
  function localTotals(currentKey, currentCounts) {
    const allCounts = new Map(currentCounts)
    let legacyCounts = new Map()
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (!key?.startsWith(sessionPrefix) || key === currentKey) continue
        for (const [name, count] of sessionState(key).counts) allCounts.set(name, (allCounts.get(name) ?? 0) + count)
      }
      const old = JSON.parse(localStorage.getItem(legacyKey) ?? '{}')
      if (old && typeof old === 'object' && !Array.isArray(old)) legacyCounts = validCounts(Object.entries(old))
    } catch {}
    let legacyHidden = false
    try { legacyHidden = localStorage.getItem(hideLegacyKey) === '1' } catch {}
    return { allCounts, legacyCounts, legacyHidden }
  }

  function parseLegacy(text) {
    let value
    try { value = JSON.parse(text) } catch {
      value = Object.create(null)
      for (const line of text.split(/\r?\n/)) {
        const match = /^\s*(lazyToolFolding|pinnedTools):\s*(.*?)\s*$/.exec(line)
        if (!match) continue
        const [, key, raw] = match
        if (key === 'lazyToolFolding') {
          if (/^(true|false)\s*(?:#.*)?$/.test(raw)) value[key] = raw.startsWith('true')
        } else if (raw.startsWith('"')) {
          try { value[key] = JSON.parse(raw) } catch {}
        } else if (raw.startsWith("'") && raw.endsWith("'")) {
          value[key] = raw.slice(1, -1).replace(/''/g, "'")
        } else if (!raw.startsWith('[') && !raw.startsWith('{')) {
          value[key] = raw.replace(/\s+#.*$/, '')
        }
      }
    }
    if (value?.config && typeof value.config === 'object') value = value.config
    const result = {}
    if (typeof value?.lazyToolFolding === 'boolean') result.folding = value.lazyToolFolding
    if (typeof value?.pinnedTools === 'string') {
      const names = splitNames(value.pinnedTools)
      if (names.every(nameOk)) { result.names = names.join(', '); result.custom = names.length > 0 }
    }
    return Object.keys(result).length > 0 ? result : undefined
  }

  function createObservation() {
    const idle = { source: false, live: false, visible: new Map(), folded: new Map(), schemaEstimates: new Map(), counts: new Map(), directoryTokens: 0 }
    let state = { ...idle, ...localTotals(undefined, idle.counts) }
    let binding, offEvent, offCurrent
    let toolSeq = -1, directorySeq = -1, high = -1, revision = -1
    let storeKey
    const listeners = new Set()
    const publish = next => { state = { ...next, ...localTotals(storeKey, next.counts) }; for (const callback of listeners) callback() }
    const save = () => {
      try { if (storeKey) localStorage.setItem(storeKey, JSON.stringify({ high, counts: [...state.counts] })) } catch {}
    }
    const update = () => {
      const frame = binding.eventSource.getSnapshot()
      if (frame.revision === revision) return
      const previous = revision
      revision = frame.revision
      const entries = previous + 1 === revision && frame.change?.kind === 'append' ? frame.change.entries : frame.entries
      const persisted = sessionState(storeKey)
      let next = persisted.high > high ? { ...state, counts: persisted.counts } : state
      let bumped = false, last = Math.max(high, persisted.high)
      for (const entry of entries) {
        if (entry.type !== 'event') continue
        const { type, seq, data } = entry.event
        if (type === 'request/header' && seq > toolSeq) {
          toolSeq = seq
          const visible = new Map()
          for (const tool of data.header?.tools ?? []) if (nameOk(tool.name)) {
            visible.set(tool.name, { description: tool.description ?? '', estimate: estimate(JSON.stringify(tool)) })
          }
          const schemaEstimates = new Map(next.schemaEstimates)
          for (const [name, row] of visible) schemaEstimates.set(name, row.estimate)
          next = { ...next, live: true, visible, schemaEstimates }
        } else if (type === 'system/message' && seq > directorySeq) {
          const source = data.message?.source
          const section = source?.sections?.find?.(item => item.name === 'tools:lazy-directory')
          if (section !== undefined || source?.reset === true) {
            directorySeq = seq
            const block = section?.state === 'active' && Number.isInteger(section.contentIndex)
              ? data.message?.content?.[section.contentIndex]
              : undefined
            const text = block?.type === 'text' && typeof block.text === 'string' ? block.text : ''
            const folded = new Map()
            for (const line of text.split('\n')) {
              const match = /^- `([\w.:-]+)\(.*\)`: (.*)$/.exec(line)
              if (match && nameOk(match[1])) folded.set(match[1], { description: match[2] })
            }
            next = { ...next, folded, directoryTokens: estimate(text) }
          }
        } else if (type === 'tool/call' && seq > last) {
          last = seq
          let name = data.name
          if (name === 'call_tool') {
            try { const target = JSON.parse(data.arguments).name; if (nameOk(target)) name = target } catch {}
          }
          if (!nameOk(name)) continue
          if (!bumped) next = { ...next, counts: new Map(next.counts) }
          bumped = true
          next.counts.set(name, (next.counts.get(name) ?? 0) + 1)
        }
      }
      const changed = next !== state
      if (changed || last !== high) {
        high = last
        state = next
        if (bumped) save()
        publish(next)
      }
    }
    function connect(current, sessions) {
      const select = () => {
        const key = current.getSnapshot()?.key
        const selected = key === undefined ? undefined : sessions.binding(key)
        if (selected === binding) return
        offEvent?.(); offEvent = undefined; binding = selected
        toolSeq = directorySeq = high = revision = -1
        storeKey = selected ? sessionPrefix + encodeURIComponent(key) : undefined
        const restored = sessionState(storeKey)
        high = restored.high
        publish({ ...idle, source: selected !== undefined, counts: restored.counts })
        if (selected) { offEvent = selected.eventSource.subscribe(update); update() }
      }
      offCurrent = current.subscribe(select)
      const offList = sessions.list?.subscribe?.(select)
      select()
      return () => { offCurrent?.(); offList?.(); offEvent?.(); binding = undefined; offEvent = undefined; storeKey = undefined; publish(idle) }
    }
    const refresh = () => {
      if (!storeKey) { publish(state); return }
      const stored = sessionState(storeKey)
      if (stored.high >= high) { high = stored.high; publish({ ...state, counts: stored.counts }) }
      else publish(state)
    }
    const watchStorage = () => {
      window.addEventListener('storage', refresh)
      return () => window.removeEventListener('storage', refresh)
    }
    function reset(scope) {
      if (scope === 'all') try {
        const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
        for (const key of keys) if (key?.startsWith(sessionPrefix) && key !== storeKey) {
          const { high } = sessionState(key)
          localStorage.setItem(key, JSON.stringify({ high, counts: [] }))
        }
      } catch {}
      state = { ...state, counts: new Map() }
      save(); publish(state)
    }
    function setLegacyHidden(hidden) {
      try {
        if (hidden) localStorage.setItem(hideLegacyKey, '1')
        else localStorage.removeItem(hideLegacyKey)
        publish(state)
      } catch {}
    }
    function importLegacyCounts(raw) {
      try {
        const value = JSON.parse(raw)
        if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
        const entries = Object.entries(value)
        const incoming = validCounts(entries)
        if (incoming.size === 0 || incoming.size !== entries.length) return false
        const merged = new Map(state.legacyCounts)
        for (const [name, count] of incoming) merged.set(name, Math.max(count, merged.get(name) ?? 0))
        localStorage.setItem(legacyKey, JSON.stringify(Object.fromEntries(merged)))
        setLegacyHidden(false)
        return true
      } catch { return false }
    }
    function clearLegacyCounts() {
      try { localStorage.removeItem(legacyKey); setLegacyHidden(false) } catch {}
    }
    return { connect, watchStorage, subscribe: callback => { listeners.add(callback); return () => listeners.delete(callback) },
      getSnapshot: () => state, reset, setLegacyHidden, importLegacyCounts, clearLegacyCounts }
  }

  function createPage(form, observation) {
    const subscribe = callback => form.subscribe(callback)
    const snapshot = () => form.getSnapshot()
    const fieldStyle = { color: 'inherit', background: 'transparent', border: '1px solid currentColor', borderRadius: 6, padding: 6 }
    const button = (label, onClick, disabled = false) => h('button', { type: 'button', style: fieldStyle, disabled, onClick }, label)
    function Editor({ accepted, close, observed, notice, setNotice, view, setView }) {
      const initial = accepted.value ?? {}
      const [folding, setFolding] = useState(initial.lazyToolFolding !== false)
      const [custom, setCustom] = useState(initial.useCustomPinnedTools === true)
      const [names, setNames] = useState(initial.customPinnedTools ?? '')
      const [pending, setPending] = useState(false)
      const { query, filter, sort, descending, statsScope } = view
      const [legacyText, setLegacyText] = useState('')
      const [legacyNote, setLegacyNote] = useState('')
      const [statsText, setStatsText] = useState('')
      const [statsNote, setStatsNote] = useState('')
      const [confirmClear, setConfirmClear] = useState(false)
      const editView = patch => setView(prior => ({ ...prior, ...patch }))
      const counts = statsScope === 'all' ? observed.allCounts
        : statsScope === 'legacy' ? (observed.legacyHidden ? new Map() : observed.legacyCounts) : observed.counts
      const extras = new Set(Array.isArray(initial.pinnedTools) ? initial.pinnedTools.map(name => name.trim()) : [])
      const entered = splitNames(names)
      const replacement = custom && entered.length !== 0 ? new Set(entered) : pinnedDefaults
      const pctNames = new Set([...replacement, ...extras, ...mandatory])
      const missingPins = observed.live ? [...new Set([...(custom ? entered : []), ...extras])]
        .filter(name => !observed.visible.has(name) && !observed.folded.has(name)) : []
      const passthrough = observed.visible.has('run_code') || (observed.live && ![...mandatory].every(name => observed.visible.has(name)))
      const enabled = folding && !passthrough
      const writable = accepted.status === 'ready' && accepted.writable && !pending
      const dirty = folding !== (initial.lazyToolFolding !== false) || custom !== (initial.useCustomPinnedTools === true) || names !== (initial.customPinnedTools ?? '')
      const toolNames = new Set([...(observed.live ? [] : reference.keys()), ...observed.visible.keys(), ...observed.folded.keys(), ...counts.keys(), ...pctNames])
      const rows = [...toolNames].map(name => {
        const item = reference.get(name)
        const wire = observed.visible.get(name)
        const folded = observed.folded.get(name)
        const known = observed.live ? wire !== undefined || folded !== undefined : item !== undefined
        return { name, label: (lang() ? item?.zh : item?.en) ?? name, category: item?.category ?? 'domain',
          description: wire?.description || folded?.description || item?.description || '',
          tokens: wire?.estimate ?? observed.schemaEstimates.get(name) ?? item?.estimate ?? null, calls: counts.get(name) ?? 0, known,
          pinned: pctNames.has(name), locked: mandatory.has(name) || extras.has(name),
          status: !known ? 'unseen' : !enabled || pctNames.has(name) ? 'pinned' : 'folded' }
      })
      const known = rows.filter(row => row.known)
      const sum = (rows) => rows.reduce((total, row) => total + (row.tokens ?? 0), 0)
      const pinnedRows = known.filter(row => row.status === 'pinned')
      const foldedRows = known.filter(row => row.status === 'folded')
      const visibleTokens = sum(pinnedRows)
      const savedTokens = sum(foldedRows)
      const unknown = known.filter(row => row.tokens === null).length
      const categoryNames = {
        file: copy('文件', 'File'), search: copy('搜索', 'Search'), shell: copy('终端', 'Shell'),
        subagent: copy('子代理', 'Subagent'), web: copy('网络', 'Web'), skill: copy('技能', 'Skill'),
        plan: copy('交互与计划', 'Interaction & planning'), domain: copy('扩展工具', 'Extensions'), meta: copy('调度', 'Dispatcher'),
      }
      const sameDirectory = observed.directoryTokens > 0 && foldedRows.length === observed.folded.size
        && foldedRows.every(row => observed.folded.has(row.name))
      const estimatedDirectory = foldedRows.length === 0 ? 0 : sameDirectory ? observed.directoryTokens : estimate(
        [...catalog.directoryHeader, ...foldedRows.map(row => '- '+String.fromCharCode(96)+row.name+'(...)'+String.fromCharCode(96)+': '+row.description.slice(0,140))].join('\n'))
      const totalBefore = visibleTokens + savedTokens
      const totalAfter = visibleTokens + estimatedDirectory
      const netSavings = unknown === 0 && totalBefore > 0 ? totalBefore - totalAfter : null
      const percentage = netSavings === null ? null : Math.round(100 * netSavings / totalBefore)
      const filtered = rows.filter(row => (filter === 'all' || row.status === filter) &&
        [row.name, row.label, row.category, row.description].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
      const sortValue = row => sort === 'category' ? categoryNames[row.category] : sort === 'description' ? row.label : row[sort]
      filtered.sort((a, b) => {
        const av = sortValue(a), bv = sortValue(b)
        if (av === null) return bv === null ? a.name.localeCompare(b.name) : 1
        if (bv === null) return -1
        const comparison = typeof av === 'number' ? av - bv : String(av).localeCompare(String(bv))
        return comparison * (descending ? -1 : 1) || a.name.localeCompare(b.name)
      })
      const toggleSort = key => editView({ sort: key, descending: sort === key ? !descending : ['calls', 'tokens'].includes(key) })
      function importLegacy() {
        const value = parseLegacy(legacyText)
        if (!value) { setLegacyNote(copy('未识别到旧设置，原配置未改动。', 'No legacy settings found. Nothing was changed.')); return }
        if (value.folding !== undefined) setFolding(value.folding)
        if (value.names !== undefined) { setNames(value.names); setCustom(value.custom) }
        setLegacyNote(copy('已填入表单，保存后生效。', 'Imported into the form. Save to apply.'))
      }

      const togglePin = (name, next) => {
        const adjusted = new Set(replacement)
        if (next) adjusted.add(name); else adjusted.delete(name)
        for (const name of mandatory) adjusted.add(name)
        setNames([...adjusted].join(', ')); setCustom(true)
      }
      async function save(event) {
        event.preventDefault()
        if (!writable || !dirty) return
        setPending(true); setNotice('')
        const ops = []
        if (folding !== (initial.lazyToolFolding !== false)) ops.push({ op: 'set', path: ['lazyToolFolding'], value: folding })
        if (custom !== (initial.useCustomPinnedTools === true)) ops.push({ op: 'set', path: ['useCustomPinnedTools'], value: custom })
        if (names !== (initial.customPinnedTools ?? '')) ops.push({ op: 'set', path: ['customPinnedTools'], value: names })
        try {
          setNotice(await form.mutate(ops, accepted.revision)
            ? copy('已保存，下一次模型请求生效。', 'Saved. Applies to the next model request.')
            : copy('保存被拒绝，请检查设置后重试。', 'Save refused. Review the settings and retry.'))
        } catch { setNotice(copy('保存失败，请重试。', 'Could not save. Try again.')) }
        finally { setPending(false) }
      }
      const switchRow = (label, checked, set, disabled) => h('label', null, h('input', { type: 'checkbox', role: 'switch', checked, disabled,
        onChange: event => set(event.currentTarget.checked) }), ' ', label)
      const columns = [
        ['name', copy('工具名称', 'Tool name')], ['description', copy('功能描述', 'Description')],
        ['category', copy('分类', 'Category')], ['tokens', copy('估算 Token', 'Est. tokens')],
        ['calls', copy('调用次数', 'Calls')], ['status', copy('状态', 'Status')],
      ]
      return h('form', { onSubmit: save, style: { display: 'grid', gap: 12, padding: 16, maxWidth: 980 } },
        h('h2', null, copy('工具折叠与预算', 'Tool Folding & Budget')),
        switchRow(copy('动态折叠工具', 'Dynamic tool folding'), folding, setFolding, !writable),
        switchRow(copy('使用自定义清单', 'Use custom pinned list'), custom, setCustom, !writable),
        h('aside', { 'aria-label': copy('缓存提示', 'Cache note'), style: { borderInlineStart: '3px solid #a67c27', paddingInlineStart: 10 } }, cacheNote()),
        h('label', null, copy('工具名称', 'Tool names'), h('textarea', { value: names, rows: 3, disabled: !writable || !custom,
          onChange: event => setNames(event.currentTarget.value), style: { ...fieldStyle, display: 'block', width: '100%', boxSizing: 'border-box' } })),
        h('small', null, copy('工具名可用逗号、空格或换行分隔。YAML 追加和调度工具不能在这里移除。常驻不会改变权限。',
          'Separate tool names with commas, spaces, or newlines. YAML additions and dispatcher tools stay pinned. Pins never change permissions.')),
        missingPins.length > 0 && h('p', { role: 'status' }, copy('最近一次请求未观察到这些常驻名称（名称仍保留）：',
          'These pin names were not observed in the latest request and are retained in the list: '), missingPins.join(', ')),
        h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 8 } },
          typeof close === 'function' && button(copy('返回', 'Back'), close),
          button(copy('恢复推荐清单', 'Restore recommended pins'), () => { setCustom(false); setNames('') }, !writable || (!custom && !names)),
          h('button', { type: 'submit', style: fieldStyle, disabled: !writable || !dirty }, copy('保存', 'Save'))),
        h('output', { role: 'status' }, notice),
        h('details', null, h('summary', null, copy('导入旧版配置', 'Import legacy settings')),
          h('label', null, copy('粘贴旧设置的 lazyToolFolding、pinnedTools 两行，或 JSON。', 'Paste the legacy lazyToolFolding and pinnedTools lines, or JSON.'),
            h('textarea', { 'aria-label': copy('旧版配置', 'Legacy settings input'), style: { ...fieldStyle, display: 'block', width: '100%', boxSizing: 'border-box' }, rows: 3, value: legacyText, onChange: e => setLegacyText(e.currentTarget.value) })),
          button(copy('填入表单', 'Load into form'), importLegacy, !writable || !legacyText.trim()),
          h('output', { role: 'status' }, legacyNote)),
        h('section', { 'aria-label': copy('工具预算', 'Tool budget'), style: { borderTop: '1px solid currentColor', paddingTop: 8 } },
          h('strong', null, copy('常驻', 'Visible'), ' ', pinnedRows.length, ' · ', copy('折叠', 'Folded'), ' ', foldedRows.length,
            ' · ', copy('工具总数', 'Tool count'), ' ', known.length,
            ' · ', copy('观察到的调用', 'Observed calls'), ' ', [...counts.values()].reduce((a, b) => a + b, 0)),
          h('p', null, copy('常驻定义约', 'Visible schemas ≈'), ' ', visibleTokens.toLocaleString(),
            ' · ', copy('折叠定义约', 'Folded schemas ≈'), ' ', savedTokens.toLocaleString(), ' Token',
            unknown ? copy('（另有 ', ' (') + unknown + copy(' 项无估值）', ' without estimates)') : ''),
          h('p', null, copy('折叠前约 ', 'Before folding ≈ '), totalBefore.toLocaleString(), ' · ',
            copy('折叠后含目录约 ', 'After, incl. directory ≈ '), totalAfter.toLocaleString(), ' Token · ',
            percentage === null ? copy('估值不全，暂不计算比例', 'Incomplete estimates; no percentage')
              : copy('估算差值 ', 'Estimated reduction ') + netSavings.toLocaleString() + ' Token (' + percentage + '%)'),
          observed.directoryTokens > 0 && h('p', null, copy('最近一次已观测的折叠目录约 ', 'Latest observed directory ≈ '), observed.directoryTokens, ' Token'),
          h('small', null, passthrough
            ? copy('该会话使用 PTC 或预设未允许全部调度工具，折叠不介入。', 'This session uses PTC or does not admit all dispatcher tools; folding leaves it alone.')
            : observed.live ? copy('目录来自当前会话已收到的请求；预算按当前表单预估，不是账单。', 'Catalog from this session’s loaded requests. Budget is a draft estimate, not billing.')
              : copy('尚未读到请求，显示参考工具目录。', 'No request observed yet. Showing a reference catalog.'))),
        h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 8 } },
          h('input', { type: 'search', style: fieldStyle, 'aria-label': copy('搜索工具', 'Search tools'), placeholder: copy('搜索工具或类别', 'Search tools or categories'), value: query, onChange: e => editView({ query: e.currentTarget.value }) }),
          h('select', { style: fieldStyle, 'aria-label': copy('筛选状态', 'Filter status'), value: filter, onChange: e => editView({ filter: e.currentTarget.value }) },
            h('option', { value: 'all' }, copy('全部', 'All')), h('option', { value: 'pinned' }, copy('常驻', 'Pinned')), h('option', { value: 'folded' }, copy('折叠', 'Folded'))),
          h('select', { style: fieldStyle, 'aria-label': copy('调用统计范围', 'Call count scope'), value: statsScope, onChange: e => editView({ statsScope: e.currentTarget.value }) },
            h('option', { value: 'session' }, copy('当前会话', 'Current session')), h('option', { value: 'all' }, copy('本浏览器所有已观察会话', 'All observed sessions in this browser')),
            (observed.legacyCounts.size !== 0 || statsScope === 'legacy') && h('option', { value: 'legacy' }, copy('旧版历史统计', 'Legacy history'))),
          statsScope === 'legacy'
            ? button(observed.legacyHidden ? copy('显示旧版统计', 'Show legacy counts') : copy('隐藏旧版统计', 'Hide legacy counts'),
              () => observation.setLegacyHidden(!observed.legacyHidden), observed.legacyCounts.size === 0)
            : button(statsScope === 'all' ? copy('清空本浏览器计数', 'Clear browser counts') : copy('清空本会话计数', 'Clear session counts'),
              () => observation.reset(statsScope), counts.size === 0)),
        h('details', null, h('summary', null, copy('迁移旧版调用统计', 'Transfer legacy call counts')),
          h('label', null, copy('旧版统计 JSON', 'Legacy call counts JSON'),
            h('textarea', { value: statsText, rows: 3, onChange: e => setStatsText(e.currentTarget.value) })),
          h('small', null, copy('同一工具保留较大的计数；不叠加，不计入新版统计。', 'Keeps the higher count for each tool. Does not sum or merge into current stats.')),
          button(copy('生成备份 JSON', 'Generate backup JSON'), () => { setStatsText(JSON.stringify(Object.fromEntries(observed.legacyCounts), null, 2)); setStatsNote('') }, observed.legacyCounts.size === 0),
          button(copy('导入旧版统计', 'Import legacy counts'), () => {
            const ok = observation.importLegacyCounts(statsText)
            if (ok) editView({ statsScope: 'legacy' })
            setStatsNote(ok ? copy('已导入旧版统计。', 'Legacy counts imported.')
              : copy('导入失败，原统计未改动。', 'Import failed. Existing counts were not changed.'))
          }, !statsText.trim()),
          confirmClear
            ? h('span', null, button(copy('确认清空旧版统计', 'Confirm clear legacy counts'), () => { observation.clearLegacyCounts(); setConfirmClear(false); setStatsNote('') }),
              button(copy('取消', 'Cancel'), () => setConfirmClear(false)))
            : button(copy('清空旧版统计', 'Clear legacy counts'), () => setConfirmClear(true), observed.legacyCounts.size === 0),
          h('output', { role: 'status' }, statsNote)),
        h('div', { style: { overflowX: 'auto' } }, h('table', { style: { width: '100%', borderCollapse: 'collapse' } },
          h('thead', null, h('tr', null, columns.map(([key, label]) => h('th',
            { key, scope: 'col', 'aria-sort': sort === key ? descending ? 'descending' : 'ascending' : 'none', style: { textAlign: 'left', padding: 6 } },
            button(label + (sort === key ? descending ? ' ▼' : ' ▲' : ' ↕'), () => toggleSort(key)))), h('th', { scope: 'col' }, copy('常驻', 'Pin')))),
          h('tbody', null, filtered.map(row => h('tr', { key: row.name, style: { borderTop: '1px solid color-mix(in srgb, currentColor 20%, transparent)' } },
            h('td', { style: { padding: 6, overflowWrap: 'anywhere' } }, h('code', null, row.name)),
            h('td', { style: { padding: 6 } }, row.label !== row.name && h('strong', null, row.label), row.description && h('div', null, row.description)),
            h('td', { style: { padding: 6 } }, categoryNames[row.category]), h('td', null, row.tokens ?? '—'), h('td', null, row.calls),
            h('td', { style: { padding: 6 } }, row.status === 'pinned' ? copy('常驻', 'Pinned') : row.status === 'folded' ? copy('折叠', 'Folded') : copy('未观测到', 'Not observed')),
            h('td', null, h('input', { type: 'checkbox', 'aria-label': copy('常驻 ', 'Pin ') + row.name, checked: row.pinned,
              title: row.locked ? copy('由调度器或 YAML 保留', 'Pinned by the dispatcher or YAML') : undefined,
              disabled: !writable || row.locked, onChange: e => togglePin(row.name, e.currentTarget.checked) }))))))),
        !filtered.length && h('p', null, copy('没有匹配的工具。', 'No matching tools.')))
    }
    return function Dashboard({ close }) {
      const accepted = useSyncExternalStore(subscribe, snapshot)
      const observed = useSyncExternalStore(observation.subscribe, observation.getSnapshot)
      const [notice, setNotice] = useState('')
      const [view, setView] = useState({ query: '', filter: 'all', sort: 'calls', descending: true, statsScope: 'session' })
      const key = JSON.stringify([accepted.status, accepted.value?.lazyToolFolding, accepted.value?.useCustomPinnedTools, accepted.value?.customPinnedTools])
      return h(Editor, { key, accepted, close, observed, notice, setNotice, view, setView })
    }
  }

  function createQuickSwitch(form) {
    const subscribe = callback => form.subscribe(callback)
    const snapshot = () => form.getSnapshot()
    return function QuickSwitch() {
      const accepted = useSyncExternalStore(subscribe, snapshot)
      const [busy, setBusy] = useState(false)
      const [note, setNote] = useState('')
      async function toggle(enabled) {
        setBusy(true); setNote('')
        try {
          const ok = await form.mutate([{ op: 'set', path: ['lazyToolFolding'], value: enabled }], accepted.revision)
          setNote(ok ? copy('下一次模型请求生效。', 'Applies to the next model request.') : copy('保存被拒绝。', 'Save refused.'))
        } catch { setNote(copy('保存失败。', 'Could not save.')) }
        finally { setBusy(false) }
      }
      return h('div', { style: { display: 'grid', gap: 4, padding: '8px 0' } },
        h('label', null, h('input', { type: 'checkbox', role: 'switch', checked: accepted.value?.lazyToolFolding !== false,
          disabled: busy || accepted.status !== 'ready' || !accepted.writable, onChange: e => { void toggle(e.currentTarget.checked) } }),
          ' ', copy('动态折叠工具', 'Dynamic tool folding')),
        h('small', null, cacheNote()), h('output', { role: 'status' }, note))
    }
  }

  function apply(ctx) {
    const form = ctx.configForms.get(ns)
    const observation = createObservation()
    ctx.inject?.(['uiSession', 'sessions'], scope => {
      scope.effect(() => observation.connect(scope.uiSession.adapter.current, scope.sessions))
    })
    const page = createPage(form, observation)
    const quickSwitch = createQuickSwitch(form)
    ctx.effect(observation.watchStorage)
    ctx.effect(() => ctx.configForms.whileServed([ns], () => {
      const offPage = ctx.slots.inject('settings.section',
        () => ctx.slots.register({ name: 'settings.section', id: ns, label: () => copy('工具折叠与预算', 'Tool Folding & Budget') }, page))
      const offQuick = ctx.slots.inject('settings.general.group.display.item',
        () => ctx.slots.register({ name: 'settings.general.group.display.item', id: ns, order: 16 }, quickSwitch))
      return () => { offQuick(); offPage() }
    }))
  }
  return { apply, inject: ['slots', 'configForms'] }
} })
