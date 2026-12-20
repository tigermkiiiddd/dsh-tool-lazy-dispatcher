import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import z from '@deepseek-ai/schemastery'
import ConfigEditor from '@deepseek-ai/dsh-config-editor'
import Settings from '@deepseek-ai/dsh-settings'
import { boot, initProfile, readProfilePatches, type ProfileContext } from '@deepseek-ai/dsh-app-boot'
import { Config } from '../src/index.ts'
import { legacyMigrationOps, registerLegacyMigration } from '../src/settings-migration.ts'

const fields = { lazyToolFolding: false, pinnedTools: 'read, old_mcp' }
it('plans a one-time migration without overwriting explicitly saved new values', () => {
  expect(legacyMigrationOps(fields, {})).toEqual([
    { op: 'set', path: ['lazyToolFolding'], value: false },
    { op: 'set', path: ['useCustomPinnedTools'], value: true },
    { op: 'set', path: ['customPinnedTools'], value: 'read, old_mcp' },
    { op: 'set', path: ['legacySettingsImported'], value: true },
  ])
  expect(legacyMigrationOps(fields, { lazyToolFolding: true, useCustomPinnedTools: false })).toEqual(
    [{ op: 'set', path: ['legacySettingsImported'], value: true }],
  )
  expect(legacyMigrationOps(fields, { legacySettingsImported: true })).toEqual([])
  expect(legacyMigrationOps({ pinnedTools: ['not-a-legacy-replacement'] }, {})).toEqual([])
  expect(legacyMigrationOps({ pinnedTools: '' }, {})).toContainEqual(
    { op: 'set', path: ['useCustomPinnedTools'], value: false },
  )
})

it('imports raw legacy profile fields through the actual rc.4 Host settings service and does not reapply after reset', async () => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'lazy-settings-migration-')))
  const dir = join(home, 'profiles', 'test')
  const bundle = join(dir, 'node_modules', 'test-bundle')
  const profile: ProfileContext = {
    name: 'test', startedBundles: ['test-bundle'], dir, patchPath: join(dir, 'cordis.patch.yml'),
    installAnchor: join(home, 'package.json'), cwd: home, home, overlayPaths: [], telemetryDisabledEnv: undefined,
  }
  initProfile(dir, ['test-bundle'])
  mkdirSync(bundle, { recursive: true })
  writeFileSync(profile.installAnchor, '{"name":"test-installation"}')
  writeFileSync(join(dir, 'cordis.yml'), '[]')
  writeFileSync(join(bundle, 'package.json'), JSON.stringify({ name: 'test-bundle', version: '1.0.0', dsh: { bundle: { patch: 'cordis.patch.yml' } } }))
  writeFileSync(join(bundle, 'cordis.patch.yml'), JSON.stringify([{ insert: [
    { id: 'config-editor', name: 'cordis:editor' },
    { id: 'settings', name: 'cordis:settings' },
    { id: 'ui-settings', name: 'cordis:old', config: fields },
    { id: 'tool-lazy-dispatcher', name: 'cordis:dispatcher' },
  ] }]))
  const start = () => boot('test', join(dir, 'cordis.yml'), readProfilePatches('test', profile), ctx => {
    ctx.provide('profileContext', profile)
    ctx.provide('appReady', { onReady: (listener: () => void) => { listener(); return () => {} } })
    Object.assign(ctx.loader.builtins, {
      editor: ConfigEditor, settings: Settings,
      old: { Config: z.object({ enabled: z.boolean().default(true).volatile() }), apply() {} },
      dispatcher: { Config, apply: registerLegacyMigration },
    })
  })
  let ctx = await start()
  const read = () => ctx.settings.describe().find(row => row.ns === 'tool-lazy-dispatcher')?.value
  try {
    await vi.waitFor(() => expect(read()).toMatchObject({ lazyToolFolding: false, useCustomPinnedTools: true, customPinnedTools: 'read, old_mcp', legacySettingsImported: true }))
    await ctx.settings.mutate('tool-lazy-dispatcher', [
      { op: 'set', path: ['useCustomPinnedTools'], value: false },
      { op: 'set', path: ['customPinnedTools'], value: '' },
    ])
    await ctx.fiber.dispose()
    ctx = await start()
    expect(read()).toMatchObject({ useCustomPinnedTools: false, customPinnedTools: '', legacySettingsImported: true })
  } finally {
    await ctx.fiber.dispose()
    rmSync(home, { recursive: true, force: true })
  }
})
