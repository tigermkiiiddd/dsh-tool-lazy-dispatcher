#!/usr/bin/env node
// Exercise the plugin inside the pinned DSH workspace with real runtime components.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function parseArgs(argv) {
  const args = { keep: false }
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i]
    if (key === '--dsh') args.dsh = argv[++i]
    else if (key === '--keep') args.keep = true
    else if (key === '-h' || key === '--help') {
      console.log(`在 DSH workspace 里跑测试

  --dsh <path>  DSH 仓库路径（默认 DSH_HOME 或同级 deepseek-harness）
  --keep        保留临时目录，便于排查`)
      process.exit(0)
    } else throw new Error(`不认识的参数：${key}`)
  }
  return args
}

/** DSH 仓库根：显式参数 > DSH_HOME > 同级目录 */
function findDsh(explicit) {
  const candidates = [
    explicit,
    process.env.DSH_HOME,
    process.env.DSH_HOME && path.resolve(process.env.DSH_HOME, '..'),
    path.join(repoRoot, '..', 'dsh-0.3.0-rc.4'),
    path.join(repoRoot, '..', 'deepseek-harness'),
  ].filter(Boolean)
  for (const dir of candidates) {
    const manifest = path.join(dir, 'package.json')
    if (!existsSync(manifest)) continue
    const pkg = JSON.parse(readFileSync(manifest, 'utf8'))
    // 只认 DSH 根，不认随便一个带 package.json 的目录
    if (pkg.name === '@deepseek-ai/dsh-root' && pkg.version === '0.3.0-rc.4') {
      return path.resolve(dir)
    }
  }
  throw new Error(
    `找不到 DSH 仓库（找过：${candidates.join('、')}）。\n` +
      `用 --dsh <path> 指定，或把 DSH_HOME 指到 DSH 安装根。`,
  )
}

const args = parseArgs(process.argv.slice(2))
const dsh = findDsh(args.dsh)
const requireFromDsh = createRequire(path.join(dsh, 'package.json'))
const vitest = path.join(path.dirname(requireFromDsh.resolve('vitest/package.json')), 'vitest.mjs')
const stagingParent = path.join(dsh, 'packages', 'ci')
mkdirSync(stagingParent, { recursive: true })
const stage = mkdtempSync(path.join(stagingParent, 'lazy-dispatcher-'))
const testFilter = path.relative(dsh, path.join(stage, 'tests')).split(path.sep).join('/')
console.log('DSH:  ', dsh)
console.log('stage:', stage)

try {
  cpSync(path.join(repoRoot, 'tests'), path.join(stage, 'tests'), { recursive: true })
  cpSync(path.join(repoRoot, 'src'), path.join(stage, 'src'), { recursive: true })
  // Invoke the JS entry with Node on every OS; no .CMD wrapper or shell interpolation.
  const result = spawnSync(process.execPath, [vitest, 'run', testFilter], { cwd: dsh, stdio: 'inherit' })
  if (result.error !== undefined) throw result.error
  process.exitCode = result.status ?? 1
} finally {
  if (!args.keep) rmSync(stage, { recursive: true, force: true })
  else console.log('Retained test staging directory:', stage)
}
