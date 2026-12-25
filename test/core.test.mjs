import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import os from 'node:os'
import {
  buildMemoryPrompt,
  formatFactFile,
  normalizeConfig,
  normalizeFactName,
  parseExtractionOutput,
  prepareIndex,
  projectMemoryDir,
  turnTranscript,
  updateIndexText,
  workspaceKey,
} from '../lib/core.js'

test('workspaceKey is stable, readable and matches the ZCode style hash', () => {
  const a = workspaceKey('/example/workspace')
  assert.equal(a, workspaceKey('/example/workspace'))
  assert.match(a, /^[a-z0-9._-]+-[0-9a-f]{16}$/)
  assert.ok(a.endsWith('-5f3fed368cd6c7be'))
})

test('projectMemoryDir nests under projects/<key>/memory', () => {
  const dir = projectMemoryDir('/tmp/dsh-home', '/repo')
  assert.equal(dir, path.join('/tmp/dsh-home', 'projects', workspaceKey('/repo'), 'memory'))
})

test('prepareIndex strips leading frontmatter and HTML comments, caps lines and chars', () => {
  const raw = '---\nname: nope\n---\n# Memory Index\n\n<!-- a comment -->\n- [A](a.md) — a\n- [B](b.md) — b\n- [C](c.md) — c\n'
  const small = prepareIndex(raw, { maxIndexLines: 2, maxIndexChars: 1000 })
  assert.equal(small.text.split('\n')[0], '# Memory Index')
  assert.equal(small.truncated, true)
  assert.ok(!small.text.includes('name: nope'))
  const chars = prepareIndex('abcdef\nabcdef\nabcdef', { maxIndexLines: 10, maxIndexChars: 8 })
  assert.equal(chars.text, 'abcdef')
  assert.equal(chars.truncated, true)
})

test('buildMemoryPrompt includes the protocol, session id, type names and the index', () => {
  const index = prepareIndex('# Memory Index\n- [X](x.md) — works')
  const prompt = buildMemoryPrompt({ memoryDir: '/data/auto-memory/p/x/memory', sessionId: 'session-abc', index })
  assert.ok(prompt.startsWith('# Memory'))
  for (const word of ['feedback', 'project', 'reference', 'user', 'originSessionId: session-abc', '[[name]]', 'MEMORY.md']) {
    assert.ok(prompt.includes(word), 'missing ' + word)
  }
  assert.ok(prompt.includes('- [X](x.md) — works'))
  assert.ok(prompt.includes('/data/auto-memory/p/x/memory/MEMORY.md'))
  const empty = buildMemoryPrompt({ memoryDir: '/m', sessionId: 's', index: prepareIndex('') })
  assert.ok(empty.includes('There is no MEMORY.md yet'))
})

test('turnTranscript keeps real user prose and assistant text, counts memory writes', () => {
  const messages = [
    { role: 'system', content: [{ type: 'text', text: 'system' }] },
    { role: 'user', source: { kind: 'system-reminder' }, content: [{ type: 'text', text: 'reminder' }] },
    { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'please remember this' }] },
    { role: 'assistant', content: [{ type: 'text', text: 'Done.' }, { type: 'tool-call', name: 'write', arguments: '{"path":"/m/demo.md"}' }] },
    { role: 'assistant', content: [{ type: 'reasoning', text: 'hidden' }] },
  ]
  const out = turnTranscript(messages, '/m')
  assert.ok(out.transcript.includes('USER:\nplease remember this'))
  assert.ok(out.transcript.includes('ASSISTANT:\nDone.'))
  assert.equal(out.userChars, 20)
  assert.equal(out.memoryWrite, true)
})

test('parseExtractionOutput accepts fenced JSON, normalizes names and rejects bad shapes', () => {
  const good = parseExtractionOutput('\`\`\`json\n{"facts":[{"name":"Hello World","title":"T","description":"d","type":"project","body":"b"}],"forget":["old name"]}\n\`\`\`')
  assert.equal(good.facts[0].name, 'hello-world')
  assert.equal(good.facts[0].type, 'project')
  assert.deepEqual(good.forget, ['old-name'])
  assert.equal(parseExtractionOutput('no json'), null)
  assert.equal(parseExtractionOutput('{"facts":"bad"}'), null)
  const noop = parseExtractionOutput('{"facts":[]}')
  assert.deepEqual(noop, { facts: [], forget: [] })
  assert.equal(normalizeFactName('memory'), 'memory-note')
  assert.equal(normalizeFactName('A_B.MD'), 'a-b')
})

test('formatFactFile writes the ZCode-shaped frontmatter and updateIndexText maintains pointers', () => {
  const file = formatFactFile({ name: 'prefer-pnpm', description: 'Use pnpm, not npm', type: 'feedback', originSessionId: 'session-1', body: 'Use pnpm.\n\n**Why:** repo policy.' })
  assert.ok(file.includes('name: prefer-pnpm'))
  assert.ok(file.includes('node_type: memory'))
  assert.ok(file.includes('originSessionId: session-1'))
  assert.ok(file.includes('type: feedback'))

  const before = '# Memory Index\n\n- [Old](old.md) — old\n- [Pnpm](prefer-pnpm.md) — old hook\n'
  const after = updateIndexText(before, [{ name: 'prefer-pnpm', title: 'Use pnpm', description: 'new hook' }, { name: 'new-one', title: 'New', description: 'new fact' }], ['old'])
  assert.ok(!after.includes('old.md'))
  assert.ok(after.includes('- [Use pnpm](prefer-pnpm.md) — new hook'))
  assert.ok(after.includes('- [New](new-one.md) — new fact'))
  assert.equal(after.match(/prefer-pnpm\.md/g).length, 1)
})

test('normalizeConfig clamps values and keeps booleans boolean', () => {
  const c = normalizeConfig({ maxIndexLines: 99999, minUserChars: '12', autoExtract: false, enabled: 0 })
  assert.equal(c.maxIndexLines, 2000)
  assert.equal(c.minUserChars, 12)
  assert.equal(c.autoExtract, false)
  assert.equal(c.enabled, false)
  assert.equal(c.maxIndexChars, 25000)
})
