const fs = require('node:fs')
const path = require('node:path')
const {Script} = require('node:vm')
const {once} = require('node:events')
const assert = require('node:assert/strict')
const {checkKnowledge} = require('./check-kb.cjs')

const assets=['index.html','style.css','knowledge.js','search.js','ticket.js','app.js']
const backend=['handler.cjs','config.cjs','api.cjs','serve-local.cjs','serve-hybrid.cjs','intent.cjs','dialog.cjs','hybrid.cjs','ollama.cjs','model.cjs','limits.cjs']
const output=path.join(__dirname,'dist')

function checkTree(dir, allowed) {
  if(!fs.existsSync(dir)) return
  assert.ok(fs.lstatSync(dir).isDirectory(),'Ожидалась обычная папка '+dir)
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    if(entry.name==='public' && dir===output) continue
    assert.ok(entry.isFile() && allowed.includes(entry.name),
      'В сборке есть посторонний файл или ссылка: '+entry.name)
  }
}

async function smoke(dir,rows) {
  const {createServer}=require(path.join(dir,'serve-local.cjs'))
  const server=createServer()
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const base='http://127.0.0.1:'+server.address().port
  try {
    for(const file of assets){
      const response=await fetch(base+'/'+file)
      assert.equal(response.status,200,file)
      assert.equal(await response.text(),fs.readFileSync(path.join(dir,'public',file),'utf8').replace(/^\uFEFF/,''),file)
    }
    for(const [,question,,quote,,id,recipient] of rows){
      const response=await fetch(base+'/api/answer',{method:'POST',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({question,role:0})})
      assert.equal(response.status,200,id)
      const result=await response.json()
      assert.deepEqual(result.source,{id,quote})
      assert.equal(result.draft.recipient,recipient)
    }
    for(const file of ['.env','.git/config','api.cjs','PROJECT_PROGRESS.md','test.cjs']){
      const response=await fetch(base+'/'+file)
      assert.equal(response.status,404,file)
      await response.text()
    }
  } finally {
    await new Promise(resolve=>server.close(resolve))
  }
}

async function build(){
  checkKnowledge()
  const web=path.join(output,'public')
  checkTree(output,[...backend,'assets.cjs','preview.cjs'])
  checkTree(web,assets)
  const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8')
  const links=Array.from(html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi),m=>m[1])
  assert.deepEqual(links,assets.slice(1),'Проверьте список и порядок ресурсов в index.html')
  for(const file of [...assets,...backend]){
    const src=path.join(__dirname,file)
    assert.ok(fs.lstatSync(src).isFile() && fs.statSync(src).size>0,file)
    if(file.endsWith('.js')||file.endsWith('.cjs'))new Script(fs.readFileSync(src,'utf8'),{filename:file})
  }
  fs.mkdirSync(web,{recursive:true})
  for(const file of [...assets,...backend]){
    fs.copyFileSync(path.join(__dirname,file),path.join(assets.includes(file)?web:output,file))
  }
  fs.writeFileSync(path.join(output,'assets.cjs'),"module.exports = require('node:path').join(__dirname,'public')\n")
  fs.writeFileSync(path.join(output,'preview.cjs'),"require('./serve-local.cjs').createServer().listen(4608,'127.0.0.1',()=>console.log('http://127.0.0.1:4608/'))\n")
  const rows=checkKnowledge(web)
  await smoke(output,rows)
  console.log('Готово. dist/public — 6 ресурсов. API — 9 статей, 3 роли. Служебные файлы недоступны.')
}
build().catch(error=>{console.error(error);process.exitCode=1})
