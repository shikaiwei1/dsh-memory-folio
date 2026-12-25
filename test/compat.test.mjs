import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {normalizeConfig,resolveStorageDir,projectMemoryDir,childDir,turnTranscript} from '../lib/core.js'
import {candidates,snapshot,consolidate,shouldDream} from '../lib/maintenance.js'
test('current ZCode project and opt-in global sharing',()=>{
 const cwd='/example/workspace'
 const root=resolveStorageDir({storageMode:'zcode',storageDir:'/ignore'}, {}, '/example/home')
 assert.equal(projectMemoryDir(root,cwd,'zcode'),'/example/home/.zcode/cli/memories/projects/workspace-5f3fed368cd6c7be/memory')
 assert.equal(projectMemoryDir('/r',cwd,'global'),projectMemoryDir('/r','/b','global'))
 assert.notEqual(projectMemoryDir('/r',cwd),projectMemoryDir('/r','/b'))
 assert.throws(()=>resolveStorageDir({storageMode:'typo'}))
 assert.equal(normalizeConfig({}).grantWritableRoot,false)
})
test('custom agent isolation',()=>{
 assert.equal(childDir('/cli/memories','/r','zcode','qa/a','user'),'/cli/agent-memory/qa-a')
 assert.equal(childDir('/d','/r','zcode','qa','local'),'/r/.zcode/agent-memory-local/qa')
 assert.equal(childDir('/d','/r','dsh','qa','team'),null)
})
test('nested run_code writes skip extraction',()=>{
 const message={role:'assistant',content:[{type:'tool-call',name:'run_code',arguments:{code:`await tools.edit({file_path:'/mem/a.md'})`}}]}
 assert.equal(turnTranscript([message],'/mem').memoryWrite,true)
})
test('Dream gate, safe index repair, version and symlink filtering',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'facts-'))
 t.after(()=>fs.rm(dir,{recursive:true,force:true}))
 assert.ok(shouldDream({sessions:new Set('abcde'),last:0,scan:0},90000000))
 assert.ok(!shouldDream({sessions:new Set('abcd'),last:0,scan:0},90000000))
 const file=path.join(dir,'hello.md')
 await fs.writeFile(file,'---\nname: hello\ndescription: editor\n---\nHelix')
 await fs.symlink(file,path.join(dir,'link.md'))
 const files=await snapshot(dir)
 assert.deepEqual([...files.keys()],['hello'])
 assert.ok((await candidates(dir,files,'Helix',500)).has('hello'))
 const line='- [x](x.md) — x'
 const result=await consolidate(dir,line+'\n'+line)
 assert.equal(result,line+'\n- [hello](hello.md) — editor\n')
 await fs.appendFile(file,'!')
 assert.notEqual(files.get('hello'),(await snapshot(dir)).get('hello'))
})
