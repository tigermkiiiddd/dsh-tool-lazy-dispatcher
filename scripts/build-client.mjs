import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
const input = new URL('../src/client.js', import.meta.url)
const catalog = JSON.parse(readFileSync(new URL('../src/dashboard-catalog.json', import.meta.url), 'utf8'))
const marker = '/* DASHBOARD_CATALOG */ null'
const source = readFileSync(input, 'utf8')
if (source.split(marker).length !== 2) throw new Error('Client catalog marker missing or duplicated')
mkdirSync(new URL('../lib/', import.meta.url), { recursive: true })
writeFileSync(new URL('../lib/client.js', import.meta.url), source.replace(marker, () => JSON.stringify(catalog)))
