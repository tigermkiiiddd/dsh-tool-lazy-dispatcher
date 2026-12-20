import { expect, it } from 'vitest'
import { configurationFixture } from '../../../settings/settings/tests/configuration-fixture.ts'
import { Config } from '../src/index.ts'

it('publishes editable pin settings and persists them across a real DSH Host restart', async () => {
  const read: Array<{ lazyToolFolding: { get(): boolean }; useCustomPinnedTools: { get(): boolean }; customPinnedTools: { get(): string } }> = []
  const { ctx, start } = await configurationFixture({
    schema: Config,
    hmr: false,
    apply: (_ctx, config) => { read.push(config as typeof read[number]) },
  })
  const section = ctx.settings.describe().find(row => row.ns === 'first')!
  expect(section.value).toEqual({ lazyToolFolding: true, pinnedTools: [], legacySettingsImported: false, useCustomPinnedTools: false, customPinnedTools: '' })
  await ctx.settings.mutate('first', [
    { op: 'set', path: ['lazyToolFolding'], value: false },
    { op: 'set', path: ['useCustomPinnedTools'], value: true },
    { op: 'set', path: ['customPinnedTools'], value: 'tool_a tool_b' },
  ], section.revision)
  expect(read[0].lazyToolFolding.get()).toBe(false)
  expect(read[0].useCustomPinnedTools.get()).toBe(true)
  expect(read[0].customPinnedTools.get()).toBe('tool_a tool_b')
  await ctx.fiber.dispose()
  const restored = await start()
  expect(read.filter(config => config.useCustomPinnedTools.get() === true).at(-1)?.customPinnedTools.get()).toBe('tool_a tool_b')
  await restored.settings.mutate('first', [{ op: 'set', path: ['useCustomPinnedTools'], value: false }])
  expect(restored.settings.describe().find(row => row.ns === 'first')?.value)
    .toEqual({ lazyToolFolding: false, pinnedTools: [], legacySettingsImported: false, useCustomPinnedTools: false, customPinnedTools: 'tool_a tool_b' })
})
