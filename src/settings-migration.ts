import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-settings'

const pending = new WeakSet<object>()
type RecordConfig = Record<string, unknown>
type RowLayer = { entry: { options: { id?: string } }; inherited: unknown; override: unknown }
type Editor = { configuration(): RowLayer[] }
type Mutation = { op: 'set'; path: string[]; value: boolean | string }
const record = (value: unknown): RecordConfig => value != null && typeof value === 'object' && !Array.isArray(value)
  ? value as RecordConfig : {}

export function legacyMigrationOps(legacy: unknown, current: unknown): Mutation[] {
  const old = record(legacy)
  const own = record(current)
  if (own.legacySettingsImported === true) return []
  const hasFold = typeof old.lazyToolFolding === 'boolean'
  const hasPins = typeof old.pinnedTools === 'string'
  if (!hasFold && !hasPins) return []
  const ops: Mutation[] = []
  if (hasFold && !Object.hasOwn(own, 'lazyToolFolding')) {
    ops.push({ op: 'set', path: ['lazyToolFolding'], value: old.lazyToolFolding as boolean })
  }
  if (hasPins && !Object.hasOwn(own, 'useCustomPinnedTools') && !Object.hasOwn(own, 'customPinnedTools')) {
    const pins = old.pinnedTools as string
    ops.push({ op: 'set', path: ['useCustomPinnedTools'], value: Boolean(pins.trim()) })
    ops.push({ op: 'set', path: ['customPinnedTools'], value: pins })
  }
  ops.push({ op: 'set', path: ['legacySettingsImported'], value: true })
  return ops
}

/** Copy legacy fields from this same composed profile once. Never edits the old namespace. */
export function registerLegacyMigration(ctx: Context): void {
  const ownId = (ctx.fiber as { entry?: { options: { id?: string } } }).entry?.options.id
  if (typeof ownId !== 'string') return
  ctx.inject(['settings', 'configEditor'], (scope) => {
    const editor = (scope as Context & { configEditor?: Editor }).configEditor
    if (!editor || typeof scope.settings.describe !== 'function') return
    let disposed = false
    const apply = async () => {
      if (disposed || pending.has(scope.settings)) return
      pending.add(scope.settings)
      try {
        const rows = editor.configuration()
        const old = rows.find(row => row.entry.options.id === 'ui-settings')
        const own = rows.find(row => row.entry.options.id === ownId)
        if (!own || !old) return
        const descriptor = scope.settings.describe({ redactSecrets: true }).find(row => row.ns === ownId)
        if (!descriptor || disposed) return
        const ops = legacyMigrationOps(
          { ...record(old.inherited), ...record(old.override) },
          { ...record(own.inherited), ...record(own.override) },
        )
        if (ops.length) await scope.settings.mutate(ownId, ops, descriptor.revision)
      } catch {
        // A concurrent edit can win the revision fence. The manual import remains available.
      } finally { pending.delete(scope.settings) }
    }
    scope.effect(() => {
      // Loader marks this entry active after its synchronous apply returns.
      const timer = setTimeout(() => { void apply() }, 0)
      return () => { disposed = true; clearTimeout(timer) }
    })
  })
}
