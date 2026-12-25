import fs from 'node:fs/promises'
import path from 'node:path'
import { updateIndexText } from './core.js'

export async function snapshot(dir) {
  const files = new Map()
  for (const item of await fs.readdir(dir, {withFileTypes:true})) {
    if (!item.isFile() || !/^[a-z0-9][a-z0-9-]*\.md$/.test(item.name) || item.name === 'memory.md') continue
    const stat = await fs.lstat(path.join(dir,item.name))
    if (stat.isFile()) files.set(item.name.slice(0,-3), `${stat.ino}:${stat.size}:${stat.mtimeMs}`)
  }
  return files
}

// Supply complete candidates only. An unseen file must not be rewritten from its title.
export async function candidates(dir, files, query, maxChars) {
  const tokens = new Set(query.toLowerCase().match(/[a-z0-9]{3,}|[\u3400-\u9fff]{2}/g) || [])
  const ranked = []
  for (const name of [...files.keys()].slice(0,500)) {
    const file = path.join(dir,name+'.md')
    const stat = await fs.lstat(file)
    if (!stat.isFile() || stat.size > maxChars * 4) continue
    const text = await fs.readFile(file,'utf8')
    if (text.length > maxChars || !text.startsWith('---')) continue
    const lower = text.toLowerCase()
    const score = [...tokens].slice(0,100).filter(t=>lower.includes(t)).length
    if (score) ranked.push({name,text,score})
  }
  const result = new Map()
  let budget = 12000
  for (const {name,text} of ranked.sort((a,b)=>b.score-a.score)) {
    if (result.size === 5) break
    if (budget >= text.length) { result.set(name,text); budget -= text.length }
  }
  return result
}

// Non-destructive Dream: retain human sections, repair missing links, remove exact duplicate pointers.
export async function consolidate(dir, index) {
  const seen = new Set()
  const lines = index.split('\n').filter(line => {
    if (!/^- \[.*\]\([a-z0-9-]+\.md\)/.test(line)) return true
    if (seen.has(line)) return false
    seen.add(line); return true
  })
  const missing = []
  for (const name of (await snapshot(dir)).keys()) {
    if (index.includes(']('+name+'.md)')) continue
    const file = path.join(dir,name+'.md')
    const stat = await fs.lstat(file)
    if (!stat.isFile() || stat.size > 100000) continue
    const text = await fs.readFile(file,'utf8')
    const header = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] || ''
    if (!header.split(/\r?\n/).includes('name: '+name)) continue
    const description = /^description: (.+)$/m.exec(header)?.[1]
    if (description) missing.push({name,description})
  }
  return missing.length ? updateIndexText(lines.join('\n'),missing,[]) : lines.join('\n')
}

export function shouldDream(state, now) {
  return state.sessions.size >= 5 && now-state.last >= 86400000 && now-state.scan >= 600000
}
