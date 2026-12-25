import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement as h, act } from 'react'
import { create } from 'react-test-renderer'
import { createRequire } from 'node:module'
import { Config } from '../index.js'

test('bundle page stages edits, handles conflicts, retries and cleans up', async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  let client, Page, labels, tree, released = false
  globalThis.window = { __ModuleLoader__: { load(mod) { client = mod.factory(createRequire(import.meta.url)) } } }
  await import('../client.js')
  delete globalThis.window
  const value = Object.fromEntries(Object.entries(Config({ storageMode: 'dsh' })).map(([k,v]) => [k,v.get()]))
  const snapshot = { status: 'ready', writable: true, value, revision: 42 }
  const calls = []
  const form = { getSnapshot: () => snapshot, subscribe: () => () => { released = true },
    mutate: async (...args) => { calls.push(args); return calls.length > 1 } }
  client.apply({ effect: fn => fn(), locale: { register: (_, dict) => { labels = dict.zh } },
    configForms: { get(id) { assert.equal(id, 'memory-folio'); return form } },
    slots: { inject: (_, fn) => fn(), register(opts, component) {
      assert.equal(opts.name, 'plugins.bundle.config'); assert.equal(opts.key, 'dsh-memory-folio'); Page = component
    } } })
  await act(() => { tree = create(h(Page, { t: key => labels[key] })) })
  const save = () => tree.root.findAllByType('button')[0].props.onClick()
  await act(() => tree.root.findByType('select').props.onChange({ target: { value: 'global' } }))
  assert.equal(calls.length, 0)
  await act(save)
  assert.deepEqual(calls[0], [[{ op: 'set', path: ['storageMode'], value: 'global' }], 42])
  assert.equal(tree.root.findByProps({ role: 'status' }).children[0], labels.error)
  assert.equal(tree.root.findByType('select').props.value, 'global')
  await act(save)
  assert.equal(tree.root.findByProps({ role: 'status' }).children[0], labels.saved)
  await act(() => tree.unmount())
  assert.ok(released)
})
