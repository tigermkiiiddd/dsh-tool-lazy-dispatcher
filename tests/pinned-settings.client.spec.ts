// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import type { ComponentType } from 'react'
const uiRequire = createRequire(resolve(process.cwd(), 'packages/client/ui-plugin-manager/package.json'))
const React = uiRequire('react')
const { cleanup, fireEvent, render, screen, waitFor } = uiRequire('@testing-library/react') as typeof import('@testing-library/react')
const { createElement } = React
import { afterEach, expect, it, vi } from 'vitest'

afterEach(cleanup)

it('mounts the shipped settings factory, saves a replacement and switches it off without deleting the list', async () => {
  const namespace = 'tool-lazy-dispatcher'
  let accepted = { status: 'ready', writable: true, revision: 0, value: { lazyToolFolding: true, pinnedTools: ['yaml_pin'], useCustomPinnedTools: false, customPinnedTools: '' } }
  const listeners = new Set<() => void>()
  const mutate = vi.fn(async (ops: { path: string[]; value: unknown }[], revision: number) => {
    if (revision !== accepted.revision) return false
    accepted = { ...accepted, revision: revision + 1, value: { ...accepted.value, ...Object.fromEntries(ops.map(op => [op.path[0], op.value])) } }
    for (const listener of listeners) listener()
    return true
  })
  const form = {
    getSnapshot: () => accepted,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    mutate,
  }
  const sourceDir = resolve(dirname(expect.getState().testPath!), '../src')
  const source = readFileSync(resolve(sourceDir, 'client.js'), 'utf8').replace(
    '/* DASHBOARD_CATALOG */ null', () => readFileSync(resolve(sourceDir, 'dashboard-catalog.json'), 'utf8'))
  const eventListeners = new Set<() => void>()
  let revision = 0
  let entries: any[] = []
  let change: { kind: string; entries: any[] } = { kind: 'replace', entries }
  const subscribe = (listener: () => void) => { eventListeners.add(listener); return () => eventListeners.delete(listener) }
  const emit = (next: any[], kind = 'append') => {
    entries = kind === 'replace' ? next : [...entries, ...next]
    revision++
    change = { kind, entries: next }
    for (const listener of eventListeners) listener()
  }
  const entry = (seq: number, type: string, data: object) => ({ type: 'event', event: { seq, type, data } })
  localStorage.clear()
  localStorage.setItem('dsh.tool_call_stats', JSON.stringify({ legacy_tool: 5 }))
  localStorage.setItem('dsh.lazy-dashboard.v1.another-session', JSON.stringify({ high: 7, counts: [['prior_tool', 4]] }))
  let registration: any
  new Function('window', source)({
    __ModuleLoader__: { load: (row: unknown) => { registration = row } },
    addEventListener: window.addEventListener.bind(window), removeEventListener: window.removeEventListener.bind(window),
  })
  expect(registration.id).toBe('dsh-tool-lazy-dispatcher')
  const plugin = registration.factory((id: string) => {
    expect(id).toBe('react')
    return React
  })
  let Page: ComponentType | undefined
  let Quick: ComponentType | undefined
  const disposers: (() => void)[] = []
  plugin.apply({
    configForms: {
      get: (ns: string) => { expect(ns).toBe(namespace); return form },
      whileServed: (ns: string[], register: () => void) => { expect(ns).toEqual([namespace]); return register() },
    },
    effect: (run: () => void | (() => void)) => { const off = run(); if (off) disposers.push(off) },
    inject: (_services: string[], run: (scope: unknown) => void) => run({
      effect: (mount: () => void) => mount(),
      uiSession: { adapter: { current: { getSnapshot: () => ({ key: 'test-session' }), subscribe: () => () => {} } } },
      sessions: { binding: () => ({
        eventSource: { subscribe, getSnapshot: () => ({ entries, revision, change }) },
      }) },
    }),
    slots: {
      inject: (slot: string, register: () => void) => {
        expect(['settings.section', 'settings.general.group.display.item']).toContain(slot)
        register(); return () => {}
      },
      register: (options: { id: string; name: string }, component: ComponentType) => {
        expect(options.id).toBe(namespace)
        if (options.name === 'settings.section') Page = component
        else Quick = component
      },
    },
  })
  const getSwitch = () => screen.getByRole<HTMLInputElement>('switch', { name: 'Use custom pinned list' })
  const getList = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Tool names' })
  const getSave = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Save' })
  let page = render(createElement(Page!))
  const note = screen.getByRole('complementary', { name: 'Cache note' }).textContent
  expect(note).toContain('next model request without a restart')
  expect(note).toContain('Requests in progress are unaffected')
  expect(note).toContain('prefix-cache hits')
  expect(note).not.toMatch(/leave these settings|new session/i)
  expect(getSwitch().checked).toBe(false)
  expect(getList().disabled).toBe(true)
  fireEvent.click(getSwitch())
  expect(getList().disabled).toBe(false)
  fireEvent.change(getList(), { target: { value: 'tool_a, tool_b' } })
  fireEvent.click(getSave())
  await waitFor(() => expect(accepted.value.customPinnedTools).toBe('tool_a, tool_b'))
  expect(mutate.mock.calls[0][0]).toHaveLength(2)
  page.unmount()
  page = render(createElement(Page!))
  expect(getSwitch().checked).toBe(true)
  expect(getList().value).toBe('tool_a, tool_b')
  fireEvent.click(getSwitch())
  fireEvent.click(getSave())
  await waitFor(() => expect(accepted.value.useCustomPinnedTools).toBe(false))
  expect(getList().disabled).toBe(true)
  expect(getList().value).toBe('tool_a, tool_b')
  expect(mutate.mock.calls[1][0]).toEqual([{ op: 'set', path: ['useCustomPinnedTools'], value: false }])
  const fold = screen.getByRole<HTMLInputElement>('switch', { name: 'Dynamic tool folding' })
  fireEvent.click(fold)
  fireEvent.click(getSave())
  await waitFor(() => expect(accepted.value.lazyToolFolding).toBe(false))
  const journal = [
    entry(1, 'request/header', { header: { tools: ['list_tools', 'get_tool_schema', 'call_tool', 'yaml_pin'].map(name => ({ name })) } }),
    entry(2, 'system/message', { message: {
      content: [{ type: 'text', text: '- '+ String.fromCharCode(96) +'test_mcp()'+ String.fromCharCode(96) +': Test description' }],
      source: { sections: [{ name: 'tools:lazy-directory', state: 'active', contentIndex: 0 }] },
    } }),
    entry(3, 'tool/call', { name: 'call_tool', arguments: JSON.stringify({ name: 'test_mcp' }) }),
  ]
  emit(journal)
  await waitFor(() => expect(screen.getByText(/Observed calls.*1/)).toBeDefined())
  emit(journal, 'replace')
  await waitFor(() => expect(screen.getByText(/Observed calls.*1/)).toBeDefined())
  expect(screen.getByText('test_mcp').closest('tr')?.textContent).not.toContain('Not observed')
  expect(screen.getByText(/Latest observed directory/)).toBeDefined()
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Pin yaml_pin' }).disabled).toBe(true)
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Pin call_tool' }).disabled).toBe(true)
  fireEvent.click(screen.getByRole('checkbox', { name: 'Pin test_mcp' }))
  fireEvent.click(getSave())
  await waitFor(() => expect(accepted.value.customPinnedTools).toContain('test_mcp'))
  fireEvent.click(screen.getByRole('button', { name: 'Restore recommended pins' }))
  fireEvent.click(getSave())
  await waitFor(() => expect(accepted.value.customPinnedTools).toBe(''))
  fireEvent.click(screen.getByRole('button', { name: 'Clear session counts' }))
  await waitFor(() => expect(screen.getByText(/Observed calls.*0/)).toBeDefined())
  emit(journal, 'replace')
  await waitFor(() => expect(screen.getByText(/Observed calls.*0/)).toBeDefined())
  fireEvent.change(screen.getByLabelText('Call count scope'), { target: { value: 'all' } })
  await waitFor(() => expect(screen.getByText(/Observed calls.*4/)).toBeDefined())
  fireEvent.change(screen.getByLabelText('Call count scope'), { target: { value: 'legacy' } })
  await waitFor(() => expect(screen.getByText(/Observed calls.*5/)).toBeDefined())
  expect(localStorage.getItem('dsh.tool_call_stats')).toBe(JSON.stringify({ legacy_tool: 5 }))
  fireEvent.click(screen.getByRole('button', { name: 'Hide legacy counts' }))
  expect(screen.getByText(/Observed calls.*0/)).toBeDefined()
  expect(localStorage.getItem('dsh.tool_call_stats')).toBe('{"legacy_tool":5}')
  fireEvent.click(screen.getByRole('button', { name: 'Show legacy counts' }))
  expect(screen.getByText(/Observed calls.*5/)).toBeDefined()
  fireEvent.click(screen.getByText('Transfer legacy call counts'))
  fireEvent.click(screen.getByRole('button', { name: 'Generate backup JSON' }))
  const countInput = screen.getByLabelText<HTMLTextAreaElement>('Legacy call counts JSON')
  expect(JSON.parse(countInput.value)).toEqual({ legacy_tool: 5 })
  const importCounts = screen.getByRole('button', { name: 'Import legacy counts' })
  fireEvent.change(countInput, { target: { value: '{"legacy_tool":-8}' } })
  fireEvent.click(importCounts)
  expect(localStorage.getItem('dsh.tool_call_stats')).toBe('{"legacy_tool":5}')
  fireEvent.change(countInput, { target: { value: '{"legacy_tool":4,"older_tool":3}' } })
  fireEvent.click(importCounts)
  fireEvent.click(importCounts)
  expect(JSON.parse(localStorage.getItem('dsh.tool_call_stats')!)).toEqual({ legacy_tool: 5, older_tool: 3 })
  expect(screen.getByText(/Observed calls.*8/)).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: 'Clear legacy counts' }))
  expect(localStorage.getItem('dsh.tool_call_stats')).not.toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Confirm clear legacy counts' }))
  expect(localStorage.getItem('dsh.tool_call_stats')).toBeNull()
  fireEvent.change(screen.getByLabelText('Call count scope'), { target: { value: 'all' } })
  expect(screen.getByText(/Observed calls.*4/)).toBeDefined()
  for (const title of ['Tool name', 'Description', 'Category', 'Est. tokens', 'Calls', 'Status']) {
    const escaped = title.replace('.', '\\.')
    const column = screen.getByRole('columnheader', { name: new RegExp('^' + escaped + ' ') })
    const header = screen.getByRole('button', { name: new RegExp('^' + escaped + ' ') })
    fireEvent.click(header)
    const first = column.getAttribute('aria-sort')
    expect(['ascending', 'descending']).toContain(first)
    fireEvent.click(header)
    expect(column.getAttribute('aria-sort')).toBe(first === 'ascending' ? 'descending' : 'ascending')
  }
  expect(screen.getByText(/After, incl. directory/)).toBeDefined()
  fireEvent.click(screen.getByText('Import legacy settings'))
  fireEvent.change(screen.getByLabelText('Legacy settings input'), { target: { value: 'lazyToolFolding: true\npinnedTools: "test_mcp, read"' } })
  fireEvent.click(screen.getByRole('button', { name: 'Load into form' }))
  expect(getList().value).toBe('test_mcp, read')
  fireEvent.click(getSave())
  await waitFor(() => expect(accepted.value.customPinnedTools).toBe('test_mcp, read'))
  expect(accepted.value.lazyToolFolding).toBe(true)
  expect(screen.getByText(/These pin names were not observed/).textContent).toContain('read')
  expect(screen.getByText(/These pin names were not observed/).textContent).not.toContain('test_mcp')
  page.unmount()
  const general = render(createElement(Quick!))
  const quick = screen.getByRole<HTMLInputElement>('switch', { name: 'Dynamic tool folding' })
  expect(quick.checked).toBe(true)
  fireEvent.click(quick)
  await waitFor(() => expect(accepted.value.lazyToolFolding).toBe(false))
  general.unmount()
  for (const dispose of disposers.reverse()) dispose()
})
