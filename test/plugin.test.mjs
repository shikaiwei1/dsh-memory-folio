import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { apply, Config } from '../index.js'

test('live edits pin the old session and change only new agent roots', async t => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'folio-settings-'))
  t.after(() => fs.rm(tmp, { recursive: true, force: true }))
  const h = makeHarness()
  const config = Config({ storageDir: tmp, storageMode: 'dsh', maxIndexLines: 25 })
  assert.equal(config.maxIndexLines, 25)
  assert.throws(() => Config({ storageMode: 'unknown' }))
  apply(h.ctx, config)
  const create = h.handlers.get('agent/created')[0]
  await create({ agent: h.agent })
  assert.equal(h.roots.length, 0)
  Object.assign(config, Config({ storageMode: 'global', grantWritableRoot: true }))
  await create({ agent: { ...h.agent, session: { ...h.session, id: 'second' } } })
  assert.deepEqual(h.roots, [path.join(tmp, 'global', 'memory')])
  assert.match(h.sections[0].text, /projects/)
  assert.match(h.sections[1].text, /ALL workspaces/)
})

function makeHarness() {
  const handlers = new Map()
  const effects = []
  const logs = []
  const sections = []
  const roots = []
  const llmCalls = []
  const messages = [
    { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'Please remember that I prefer pnpm over npm.' }] },
    { role: 'assistant', content: [{ type: 'text', text: 'Noted — I will use pnpm.' }] },
  ]
  const events = [
    { seq: 1, type: 'user/message' },
    { seq: 2, type: 'assistant/message' },
  ]
  const session = {
    id: 'session-test',
    header: { cwd: '/repo/project' },
    readEvents: async (from, to) => events.slice(from, to),
    deriveEventMessage: (event) => (event.seq === 1 ? messages[0] : event.seq === 2 ? messages[1] : null),
    requestHeader: () => ({ config: { provider: 'fake-provider', model: 'fake-model' } }),
  }
  const sectionPrompt = {
    name: 'auto-memory',
    order: 8600,
    text: undefined,
  }
  const agent = {
    session,
    model: { current: () => ({ provider: 'fake-provider', model: 'fake-model' }) },
    ctx: {
      effect(execute) {
        const dispose = execute()
        return () => { if (typeof dispose === 'function') dispose() }
      },
      systemPrompt: {
        section(s) { sections.push(s); return () => {} },
      },
      sandboxPolicy: {
        registerWritableRoot(_session, dir) { roots.push(dir); return () => {} },
      },
    },
  }
  const llm = {
    stream(options) {
      llmCalls.push(options)
      const text = JSON.stringify({ facts: [{ name: 'prefer-pnpm', title: 'Use pnpm', description: 'User prefers pnpm over npm', type: 'feedback', body: 'Use pnpm.\n\n**Why:** the user said so.\n**How to apply:** use pnpm for this repo.' }], forget: [] })
      return (async function* () {
        yield { type: 'block-start', index: 0, blockType: 'text' }
        yield { type: 'text-delta', index: 0, text }
        yield { type: 'block-end', index: 0, block: { type: 'text', text } }
        yield { type: 'finish', reason: { kind: 'stop' } }
      })()
    },
  }
  const ctx = {
    logger: () => ({ debug: (m) => logs.push(['debug', m]), info: (m) => logs.push(['info', m]), warn: (m) => logs.push(['warn', m]) }),
    on(name, fn) {
      const arr = handlers.get(name) ?? []
      arr.push(fn)
      handlers.set(name, arr)
      return () => {}
    },
    get(service) {
      if (service === 'llm') return llm
      if (service === 'agents') return { list: () => [] }
      if (service === 'sandboxPolicy') return agent.ctx.sandboxPolicy
      return undefined
    },
    effect(execute) {
      const dispose = execute()
      const wrapper = () => { if (typeof dispose === 'function') dispose() }
      effects.push(wrapper)
      return wrapper
    },
  }
  return { ctx, handlers, effects, logs, sections, roots, llmCalls, session, agent }
}

async function waitFor(check, tries = 100) {
  for (let i = 0; i < tries; i += 1) {
    if (await check()) return true
    await new Promise((r) => setTimeout(r, 10))
  }
  return false
}

test('apply installs a memory prompt, grants the memory root and extracts a fact after a completed turn', async (t) => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-memory-folio-test-'))
  t.after(() => fs.rm(tmp, { recursive: true, force: true }))
  const h = makeHarness()
  apply(h.ctx, { storageDir: tmp, grantWritableRoot: true, extractionTimeoutMs: 3000, minUserChars: 5 })

  await h.handlers.get('agent/created')[0]({ agent: h.agent })
  assert.equal(h.sections.length, 1)
  assert.ok(h.sections[0].text.includes('# Memory'))
  assert.ok(h.sections[0].text.includes('originSessionId: session-test'))
  assert.equal(h.roots.length, 1)
  const memoryDir = h.roots[0]
  assert.ok(memoryDir.startsWith(tmp))

  const onSessionEvent = h.handlers.get('session/event')[0]
  onSessionEvent(h.session, { type: 'turn/start', seq: 0, data: { turn: 1 } })
  onSessionEvent(h.session, { type: 'turn/end', seq: 3, data: { turn: 1, reason: { kind: 'completed' } } })

  const wrote = await waitFor(async () => {
    try { await fs.access(path.join(memoryDir, 'prefer-pnpm.md')); return true } catch { return false }
  })
  assert.equal(wrote, true)
  const fact = await fs.readFile(path.join(memoryDir, 'prefer-pnpm.md'), 'utf8')
  assert.ok(fact.includes('node_type: memory'))
  assert.ok(fact.includes('type: feedback'))
  assert.ok(fact.includes('originSessionId: session-test'))
  const index = await fs.readFile(path.join(memoryDir, 'MEMORY.md'), 'utf8')
  assert.ok(index.includes('- [Use pnpm](prefer-pnpm.md) — User prefers pnpm over npm'))

  assert.equal(h.llmCalls.length, 1)
  assert.ok(h.llmCalls[0].system.includes('memory extraction subagent'))
  assert.ok(h.llmCalls[0].system.includes('please remember'.slice(0, 5).toLowerCase()) || h.llmCalls[0].system.includes('prefer pnpm over npm'))
  assert.equal(h.llmCalls[0].maxTokens, 1400)
  for (const effect of h.effects) effect()
})

test('an aborted turn does not schedule extraction; a direct memory write skips it', async (t) => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-memory-folio-test-b-'))
  t.after(() => fs.rm(tmp, { recursive: true, force: true }))
  const h = makeHarness()
  apply(h.ctx, { storageDir: tmp })
  await h.handlers.get('agent/created')[0]({ agent: h.agent })

  const onSessionEvent = h.handlers.get('session/event')[0]
  onSessionEvent(h.session, { type: 'turn/start', seq: 0, data: { turn: 1 } })
  onSessionEvent(h.session, { type: 'turn/end', seq: 3, data: { turn: 1, reason: { kind: 'aborted' } } })
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(h.llmCalls.length, 0)

  // Now make the assistant have a direct memory write; transcript includes that tool call.
  const direct = { role: 'assistant', content: [{ type: 'tool-call', name: 'write', arguments: JSON.stringify({ path: '/tmp/auto-memory/projects/x/memory/foo.md' }) }] }
  h.session.deriveEventMessage = () => direct
  onSessionEvent(h.session, { type: 'turn/start', seq: 4, data: { turn: 2 } })
  onSessionEvent(h.session, { type: 'turn/end', seq: 7, data: { turn: 2, reason: { kind: 'completed' } } })
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(h.llmCalls.length, 0)
  for (const effect of h.effects) effect()
})

test('ZCode mode reads a preexisting index, no implicit writable grant',async t=>{
  const home=await fs.mkdtemp(path.join(os.tmpdir(),'zcode-'))
  t.after(()=>fs.rm(home,{recursive:true,force:true}))
  t.mock.method(os,'homedir',()=>home)
  const h=makeHarness()
  const {projectMemoryDir}=await import('../lib/core.js')
  const dir=projectMemoryDir(path.join(home,'.zcode/cli/memories'),h.session.header.cwd,'zcode')
  await fs.mkdir(dir,{recursive:true})
  await fs.writeFile(path.join(dir,'MEMORY.md'),'ZCODE_MARKER')
  apply(h.ctx,{storageMode:'zcode'})
  await h.handlers.get('agent/created')[0]({agent:h.agent})
  assert.ok(h.sections[0].text.includes('ZCODE_MARKER'))
  assert.deepEqual(h.roots,[])
  for (const e of h.effects) e()
})

test('global mode refreshes the prompt and accepts a dedicated extraction model',async t=>{
  const storageDir=await fs.mkdtemp(path.join(os.tmpdir(),'global-'))
  t.after(()=>fs.rm(storageDir,{recursive:true,force:true}))
  const h=makeHarness()
  apply(h.ctx,{storageMode:'global',storageDir,memoryProvider:'other',memoryModel:'lite'})
  await h.handlers.get('agent/created')[0]({agent:h.agent})
  const emit=h.handlers.get('session/event')[0]
  emit(h.session,{type:'turn/start',seq:0})
  emit(h.session,{type:'turn/end',seq:3,data:{reason:{kind:'completed'}}})
  await waitFor(()=>h.sections.length>1)
  assert.ok(h.sections.at(-1).text.includes('prefer-pnpm.md'))
  assert.equal(h.llmCalls[0].provider,'other')
  assert.equal(h.llmCalls[0].model,'lite')
  for (const e of h.effects) e()
})
