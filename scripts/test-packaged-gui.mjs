import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { fixture, modelId, startFakeModel } from './fake-llm-fixture.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const temp = realpathSync(tmpdir())
const run = mkdtempSync(path.join(temp, 'dsh-packaged-gui-'))
const harness = '0.3.0-rc.4'
const plugin = 'dsh-tool-lazy-dispatcher'
const npm = process.env.npm_execpath
const home = path.join(run, 'home')
const profile = path.join(home, 'profiles', 'web')
const workspace = path.join(home, 'workspace')
const cli = path.join(run, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js')
const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2))
const folding = /Dynamic tool folding|动态折叠工具/
const dashboard = /Tool Folding & Budget|工具折叠与预算/
const exact = (en, zh) => new RegExp('^(?:' + en + '|' + zh + ')$')
const hostEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  !/^(?:DSH_|DEEPSEEK_|ANTHROPIC_|OPENAI_)/i.test(key)))

function npmRun(cwd, args, capture = false) {
  assert.ok(npm, 'Use npm run test:packaged-gui')
  const result = spawnSync(process.execPath, [npm, ...args], {
    cwd, encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
  })
  if (result.error) throw result.error
  assert.equal(result.status, 0, 'npm ' + args[0] + ' failed')
  return result.stdout
}

function installPlugin(tarball, fakeBaseURL) {
  mkdirSync(profile, { recursive: true })
  mkdirSync(workspace)
  writeJson(path.join(profile, 'package.json'), {
    name: 'dsh-profile-web', private: true,
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] } },
  })
  writeFileSync(path.join(profile, 'cordis.yml'), '[]\n')
  writeJson(path.join(profile, 'cordis.patch.yml'), [
    { id: 'ui-settings', config: { lazyToolFolding: false, pinnedTools: 'read, grep, migration_probe' } },
    { id: 'ui-settings-general', config: { welcomeNoticeVersion: '2026-09-28.1' } },
    { id: 'agent-default-model', config: { provider: 'fake-llm', model: modelId } },
    { insert: [{ id: 'fake-llm', name: '@deepseek-ai/dsh-llm-pi-ai/provider',
      config: { provider: 'fake-llm', displayName: 'Local QA fixture', apiKeyEnv: 'QA_RELAY_KEY',
        api: 'openai-completions', baseURL: fakeBaseURL,
        models: [{ id: modelId, name: 'Local deterministic test', contextWindow: 131072, maxTokens: 256 }] },
    }] },
  ])
  const id = randomUUID(), now = new Date().toISOString()
  mkdirSync(path.join(home, 'storages'))
  writeFileSync(path.join(workspace, fixture), 'Disposable fixture for exact filename search.\n')
  writeJson(path.join(home, 'storages', 'workspace.json'), {
    unit: { name: 'workspace', version: 2 },
    global: { initialized: true, workspaceIds: [id], archivedSessionIds: [], pinnedSessionIds: [], defaultWorkspaceId: id },
    tables: { workspaces: { [id]: { path: workspace, title: 'Lazy test fixture', sessionIds: [], createdAt: now, updatedAt: now } } },
  })
  const result = spawnSync(process.execPath, [cli, 'plugin', '--profile', 'web', 'add', tarball, '--store-dir', path.join(run, 'pnpm-store')],
    { cwd: workspace, env: { ...hostEnv, DSH_HOME: home }, stdio: 'inherit', timeout: 180_000, windowsHide: true })
  if (result.error) throw result.error
  assert.equal(result.status, 0, 'Stock Harness CLI could not install the tarball')
  assert.ok(JSON.parse(readFileSync(path.join(profile, 'package.json'), 'utf8')).dsh.profile.bundles.includes(plugin),
    'Stock Harness CLI installed the dependency but did not enable its bundle')
}

async function serve(browser, test) {
  const child = spawn(process.execPath, [
    cli,
    'web', '--no-open', '--host', '127.0.0.1', '--port', '0',
  ], { cwd: workspace, env: { ...hostEnv, DSH_HOME: home, DSH_TELEMETRY_DISABLED: 'true', QA_RELAY_KEY: 'no-credential-local-test', NO_PROXY: '127.0.0.1,localhost' }, windowsHide: true })
  const closed = new Promise(resolve => child.once('close', resolve))
  let context
  try {
    const url = await new Promise((resolve, reject) => {
      let out = ''
      const timer = setTimeout(() => reject(new Error('Stock Harness did not advertise its loopback URL')), 45_000)
      child.stdout.on('data', chunk => {
        out = (out + chunk.toString()).slice(-16_384)
        const match = out.match(/dsh web: (http:\/\/127\.0\.0\.1:\d+\/[^\r\n]*)\r?\n/)
        if (match) { clearTimeout(timer); resolve(match[1].trim()) }
      })
      // Consume stderr without logging the temporary authentication URL.
      child.stderr.resume()
      child.once('error', error => { clearTimeout(timer); reject(error) })
      child.once('close', code => { clearTimeout(timer); reject(new Error('Stock Harness closed: ' + code)) })
    })
    context = await browser.newContext({ locale: 'en-US', reducedMotion: 'reduce' })
    const page = await context.newPage()
    page.setDefaultTimeout(12_000)
    try { await page.goto(url, { waitUntil: 'domcontentloaded' }) }
    catch { throw new Error('Stock Harness login URL could not be opened') }
    try {
      await page.getByText('Lazy test fixture', { exact: true }).first().waitFor()
      await openSettings(page, true)
      await test(page, path.join(profile, 'cordis.patch.yml'))
    } catch (error) {
      if (!String(error).includes('GUI_ENTRY_MISSING')) {
        console.error('Visible screen:', (await page.locator('body').innerText().catch(() => '')).slice(0, 900))
      }
      throw error
    }
  } finally {
    try { await context?.close() } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
      await closed
    }
  }
}

async function openSettings(page, afterBoot = false) {
  if (afterBoot) {
    await page.getByText('Local deterministic test', { exact: true }).first().waitFor()
    const signIn = page.getByRole('dialog').filter({ has: page.getByRole('button', { name: exact('Sign in', '登录') }) })
    if (await signIn.isVisible()) {
      await signIn.getByRole('button', { name: exact('Close', '关闭') }).click()
      await signIn.waitFor({ state: 'hidden' })
    }
  }
  const account = page.getByRole('button', { name: exact('Account menu', '账户菜单') })
  await account.click()
  await page.getByText(exact('Settings', '设置'), { exact: true }).click()
  await page.getByText(exact('General', '通用')).first().waitFor()
}

async function openDashboard(page) {
  const entry = page.getByText(dashboard, { exact: true })
  try { await entry.waitFor({ timeout: 8_000 }) }
  catch { throw new Error('GUI_ENTRY_MISSING: Tool Folding & Budget is absent from stock Settings') }
  await entry.click()
  await page.getByRole('heading', { name: dashboard }).waitFor()
}

async function expectPersistedSetting(profile, key, predicate, scope) {
  const deadline = Date.now() + 10_000
  do {
    const pluginEntry = readFileSync(profile, 'utf8').split(/^- id: /m)
      .find(entry => entry.startsWith('tool-lazy-dispatcher\n') || entry.startsWith('tool-lazy-dispatcher\r\n'))
    const value = pluginEntry?.match(new RegExp('^ +'+ key +': *(.*)$', 'm'))?.[1]?.trim()
    if (value !== undefined && predicate(value)) return
    await delay(150)
  } while (Date.now() < deadline)
  assert.fail('Settings did not persist ' + key + '; UI feedback: ' + (await scope.locator('output').allTextContents()).join(' '))
}

const expectPersistedFolding = (profile, value, scope) =>
  expectPersistedSetting(profile, 'lazyToolFolding', raw => raw === String(value), scope)

async function runFakeConversation(page, profile, editor, master, fake) {
  async function closeSettings() {
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: /^Close$/ }).first().click()
    await dialog.waitFor({ state: 'hidden' })
  }

  async function send(marker) {
    const offset = fake.trace.length
    const input = page.locator('[contenteditable=true]:visible').last()
    await input.fill('E2E_' + marker + ' in this coding test.')
    await input.press('Enter')
    try {
      await page.getByText(marker + '_OK', { exact: true }).waitFor({ timeout: 24_000 })
    } catch (error) {
      throw new Error(marker + ' did not finish. Fake model assertions: ' + JSON.stringify(fake.errors) +
        '; tool requests: ' + JSON.stringify(fake.trace.slice(offset)), { cause: error })
    }
    const frames = fake.trace.slice(offset).filter(row => row.marker === marker)
    assert.ok(frames.length > 0, 'No Harness request for ' + marker)
    return frames
  }

  await closeSettings()
  const off = await send('OFF')
  assert.ok(off[0].names.includes('glob'), 'Disabled folding must advertise glob')

  await openSettings(page)
  const general = page.getByRole('switch', { name: folding })
  await general.and(page.locator(':not(:checked):enabled')).click()
  await expectPersistedFolding(profile, true, page)
  await general.and(page.locator(':checked:enabled')).waitFor()
  await closeSettings()

  const folded = await send('DISCOVER')
  const compact = [...folded[0].names]
  assert.deepEqual([...compact].sort(), ['call_tool', 'get_tool_schema', 'grep', 'list_tools', 'read'])
  assert.ok(off[0].names.length > compact.length, 'Folding did not reduce the wire tool list')
  assert.deepEqual(folded.map(row => row.assistantTool).filter(Boolean), ['list_tools', 'list_tools', 'get_tool_schema', 'call_tool'])
  assert.equal(folded.at(-1).results.length, 4)
  assert.deepEqual((await send('STABLE'))[0].names, compact, 'Tool list changed without a settings change')

  await openSettings(page)
  await openDashboard(page)
  await editor.getByText(/Latest observed directory/).waitFor()
  const row = editor.getByRole('row').filter({ has: page.getByText('glob', { exact: true }) })
  assert.equal(await row.getByRole('cell').nth(4).innerText(), '1', 'Proxy call must be counted as glob')
  await editor.getByRole('checkbox', { name: 'Pin glob', exact: true }).check()
  const save = editor.getByRole('button', { name: 'Save', exact: true })
  await save.click()
  await expectPersistedSetting(profile, 'customPinnedTools', raw => /\bglob\b/.test(raw), editor)
  await closeSettings()
  const pinned = await send('PINNED')
  assert.ok(pinned[0].names.includes('glob'), 'Saving the pin did not affect the next request')
  assert.equal(pinned[0].assistantTool, 'glob')
  assert.match(pinned.at(-1).results[0], /lazy-live-fixture\.txt/)

  await openSettings(page)
  await openDashboard(page)
  assert.equal(await row.getByRole('cell').nth(4).innerText(), '2', 'Direct and proxy calls must share the target count')
  await editor.getByRole('checkbox', { name: 'Pin glob', exact: true }).uncheck()
  await save.click()
  await expectPersistedSetting(profile, 'customPinnedTools', raw => !/\bglob\b/.test(raw), editor)
  await closeSettings()
  assert.deepEqual((await send('ON'))[0].names, compact, 'Unpinning did not restore folding')

  // Re-open the same authorized history. Replayed calls must not inflate the totals.
  await page.reload({ waitUntil: 'domcontentloaded' })
  await openSettings(page, true)
  await openDashboard(page)
  await row.getByRole('cell').nth(4).getByText('2', { exact: true }).waitFor()
  assert.equal(fake.errors.length, 0, fake.errors.join('\n'))
  console.log('PASS: real DSH Web + fake model: wire folding, discovery, schema, proxy result, direct pin and replay-safe statistics')
}

let browser, fake
try {
  const packed = JSON.parse(npmRun(root, ['pack', '--json', '--pack-destination', run], true))
  writeJson(path.join(run, 'package.json'), { name: 'packaged-gui-test', private: true })
  npmRun(run, ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--prefer-offline',
    '@deepseek-ai/dsh@' + harness, 'playwright@1.61.1'])
  fake = await startFakeModel()
  installPlugin(path.join(run, packed[0].filename), fake.baseURL)
  const require = createRequire(path.join(run, 'package.json'))
  const { chromium } = require('playwright')
  browser = await chromium.launch({ executablePath: process.env.DSH_GUI_CHROMIUM || undefined })
  await serve(browser, async (page, profile) => {
    // The legacy values override the defaults; this must be the real settings service.
    await openDashboard(page)
    const editor = page.getByRole('heading', { name: dashboard }).locator('..')
    const master = editor.getByRole('switch', { name: folding })
    const names = editor.getByRole('textbox', { name: exact('Tool names', '工具名称') })
    await page.waitForFunction(() => Array.from(document.querySelectorAll('textarea')).some(el => el.value.includes('migration_probe')))
    assert.equal(await master.isChecked(), false, 'Legacy disabled folding was not migrated')
    assert.match(await names.inputValue(), /migration_probe/)
    assert.ok(await editor.getByRole('checkbox', { name: 'Pin read', exact: true }).isVisible())
    const budget = editor.getByRole('region', { name: 'Tool budget' })
    await budget.getByText(/After, incl\. directory/).waitFor()
    const header = editor.getByRole('columnheader', { name: /^Tool name/ })
    await header.getByRole('button').click()
    assert.equal(await header.getAttribute('aria-sort'), 'ascending')
    await header.getByRole('button').click()
    assert.equal(await header.getAttribute('aria-sort'), 'descending')
    await editor.getByLabel('Call count scope').selectOption('all')
    await editor.getByText('Transfer legacy call counts', { exact: true }).click()
    await editor.getByRole('textbox', { name: 'Legacy call counts JSON' }).fill('{"grep":6}')
    await editor.getByRole('button', { name: 'Import legacy counts' }).click()
    await editor.getByText(/Observed calls.*6/).waitFor()
    await editor.getByRole('button', { name: 'Hide legacy counts' }).click()
    await editor.getByText(/Observed calls.*0/).waitFor()
    await editor.getByRole('button', { name: 'Show legacy counts' }).click()
    await editor.getByText(/Observed calls.*6/).waitFor()
    await master.check()
    await editor.getByRole('button', { name: exact('Save', '保存') }).click()
    await expectPersistedFolding(profile, true, editor)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await openSettings(page, true)
    const generalSwitch = page.getByRole('switch', { name: folding })
    await generalSwitch.and(page.locator(':enabled')).waitFor()
    assert.equal(await generalSwitch.isChecked(), true, 'Dashboard save not reflected by General after reload')
    // This switch keeps rendering the accepted value until the host commits it.
    await generalSwitch.click()
    await expectPersistedFolding(profile, false, page)
    if (!await generalSwitch.isVisible()) await openSettings(page)
    await generalSwitch.and(page.locator(':not(:checked):enabled')).waitFor()
    await openDashboard(page)
    assert.equal(await master.isChecked(), false, 'General switch not reflected on dashboard')
    await runFakeConversation(page, profile, editor, master, fake)
  })
  console.log('PASS: packed GUI, migrated configuration, table, and persisted settings round trip')

  // Reproduce the actual regression: host bundle remains present, only its browser export goes missing.
  const manifest = createRequire(path.join(profile, 'package.json')).resolve(plugin + '/package.json')
  const data = JSON.parse(readFileSync(manifest, 'utf8'))
  assert.ok(data.exports?.['./client'])
  delete data.exports['./client']
  assert.ok(!path.relative(run, manifest).startsWith('..'), 'Refusing to mutate a package outside the isolated install')
  writeJson(manifest + '.mutant', data)
  renameSync(manifest + '.mutant', manifest)
  await assert.rejects(serve(browser, openDashboard), /^Error: GUI_ENTRY_MISSING:/)
  console.log('PASS: the same GUI check failed with GUI_ENTRY_MISSING after removing the client export')
} finally {
  try { await browser?.close() } finally {
    fake?.close()
    const resolved = realpathSync(run)
    if (path.dirname(resolved) === temp && path.basename(resolved).startsWith('dsh-packaged-gui-')) {
      rmSync(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    }
  }
}
