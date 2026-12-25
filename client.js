window.__ModuleLoader__.load({
  id: 'dsh-memory-folio',
  factory(require) {
    const { createElement: h, useState, useSyncExternalStore } = require('react')
    const ns = 'memoryFolio'
    const zh = {
      title: '记忆设置', storageMode: '记忆位置', dsh: '按工作区隔离（DSH）', zcode: '与 ZCode 共用工作区记忆', global: '所有工作区共用',
      note: '位置和写权限仅对新建会话生效，旧记忆不会迁移。', globalNote: '不同项目和模型将看到同一份记忆。', zcodeNote: '将直接读写 ZCode 记忆库，建议先备份。',
      autoExtract: '自动抽取记忆', cost: '会将本轮对话和相关旧记忆发送给抽取模型，可能产生费用。', memoryModel: '抽取模型 ID', memoryProvider: '供应商 ID', inherit: '留空跟随主会话',
      autoDream: '自动整理索引', grantWritableRoot: '允许前台助手直接写入记忆目录', permission: '关闭不影响后台抽取。已有会话保留原权限。',
      save: '保存设置', cancel: '放弃修改', saving: '保存中…', saved: '已保存', error: '保存失败，请放弃修改以重新载入最新配置，或检查写入权限。', loading: '正在读取设置…', unavailable: '配置不可用，请确认插件已启用。', readonly: '当前配置只读。', invalid: '指定供应商时请同时填写模型 ID。',
    }
    const en = {
      title: 'Memory settings', storageMode: 'Memory location', dsh: 'Per workspace (DSH)', zcode: 'Share workspace memory with ZCode', global: 'Share across all workspaces',
      note: 'Location and write access apply to new sessions. Existing memories are not moved.', globalNote: 'Projects and models will see the same memories.', zcodeNote: 'Back up first. Changes write directly to ZCode memory.',
      autoExtract: 'Extract memories automatically', cost: 'Sends this turn and relevant memories to the extraction model. Charges may apply.', memoryModel: 'Extraction model ID', memoryProvider: 'Provider ID', inherit: 'Leave blank to follow the session',
      autoDream: 'Maintain the index automatically', grantWritableRoot: 'Allow direct agent writes to the memory folder', permission: 'Does not control background extraction. Existing sessions retain their access.',
      save: 'Save settings', cancel: 'Discard changes', saving: 'Saving…', saved: 'Saved', error: 'Save failed. Discard changes to reload current settings or check write access.', loading: 'Loading settings…', unavailable: 'Settings unavailable. Check that the plugin is enabled.', readonly: 'Settings are read-only.', invalid: 'Enter a model ID when specifying a provider.',
    }
    return {
      inject: ['slots', 'locale', 'configForms'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(ns, { zh, en }))
        const form = ctx.configForms.get('memory-folio')
        const subscribe = fn => form.subscribe(fn)
        const snapshot = () => form.getSnapshot()
        function Settings({ t }) {
          const live = useSyncExternalStore(subscribe, snapshot)
          const [draft, edit] = useState(null)
          const [status, report] = useState('')
          if (live.status !== 'ready' || !live.value) return h('p', null, t(live.status === 'loading' ? 'loading' : 'unavailable'))
          const values = draft?.values ?? live.value
          const busy = status === 'saving'
          const change = (key, value) => {
            report('')
            edit({ base: draft?.base ?? live, values: { ...values, [key]: value } })
          }
          const save = async () => {
            if (!draft || busy || !live.writable) return
            const next = { ...values }
            for (const key of ['memoryModel', 'memoryProvider']) next[key] = (next[key] ?? '').trim()
            if (next.memoryProvider && !next.memoryModel) return report('invalid')
            const ops = Object.keys(next).filter(k => next[k] !== draft.base.value[k])
              .map(k => ({ op: 'set', path: [k], value: next[k] }))
            report('saving')
            try {
              if (ops.length && !await form.mutate(ops, draft.base.revision)) return report('error')
              edit(null)
              report('saved')
            } catch { report('error') }
          }
          const style = { font: 'inherit', color: 'inherit', background: 'transparent', border: '1px solid currentColor', borderRadius: 7, padding: '6px 10px', maxWidth: '100%', minWidth: 0 }
          const row = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }
          const hint = key => h('small', { style: { opacity: .8 } }, t(key))
          const toggle = key => h('label', { style: row }, h('input', { type: 'checkbox', checked: !!values[key], onChange: e => change(key, e.target.checked) }), t(key))
          const text = key => h('label', { style: row }, t(key), h('input', { style, placeholder: t('inherit'), value: values[key] ?? '', onChange: e => change(key, e.target.value) }))
          return h('fieldset', { disabled: busy || !live.writable, style: { display: 'grid', gap: 12, minWidth: 0, margin: '16px 0', padding: 16, borderRadius: 12, border: '1px solid color-mix(in srgb,currentColor 18%,transparent)' } },
            h('legend', null, t('title')),
            h('label', { style: row }, t('storageMode'), h('select', { style, value: values.storageMode, onChange: e => change('storageMode', e.target.value) }, ['dsh', 'zcode', 'global'].map(key => h('option', { key, value: key }, t(key))))),
            hint('note'), values.storageMode !== 'dsh' && hint(values.storageMode + 'Note'),
            toggle('autoExtract'), values.autoExtract && hint('cost'), text('memoryModel'), text('memoryProvider'),
            toggle('autoDream'), toggle('grantWritableRoot'), hint('permission'),
            h('div', { style: row }, h('button', { type: 'button', style, disabled: !draft, onClick: save }, t('save')),
              draft && h('button', { type: 'button', style, onClick: () => { edit(null); report('') } }, t('cancel')),
              h('span', { role: 'status' }, !live.writable ? t('readonly') : status && t(status))))
        }
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({ name: 'plugins.bundle.config', key: 'dsh-memory-folio', locale: ns }, Settings))
      },
    }
  },
})
