const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {setTimeout:wait}=require('node:timers/promises')
const {createWindow,singleModel,MAX_REQUESTS,WINDOW_MS,MAX_BYTES}=require('./limits.cjs')
const {createHybridServer}=require('./serve-hybrid.cjs')
const {ModelFailure}=require('./model.cjs')

async function open(t,model){
  const server=createHybridServer(model)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const url='http://127.0.0.1:'+server.address().port
  const post=async(question,raw)=>{
    const r=await fetch(url+'/api/answer',{method:'POST',headers:{'Content-Type':'application/json'},
      body:raw??JSON.stringify({question,role:0})})
    return {status:r.status,pause:r.headers.get('retry-after'),body:await r.json()}
  }
  return {post,url}
}

test('Скользящее окно освобождает места по одному',()=>{
  let t=0
  const retry=createWindow(()=>t)
  for(;t<MAX_REQUESTS;t++)assert.equal(retry(),0)
  assert.equal(retry(),10)
  t=WINDOW_MS-1
  assert.equal(retry(),1)
  t++
  assert.equal(retry(),0)
  assert.equal(retry(),1)
})
test('Лимит API не блокирует страницу и не вызывает модель',async t=>{
  let calls=0
  const {post,url}=await open(t,()=>{calls++})
  for(let i=0;i<MAX_REQUESTS;i++)assert.equal((await post('Что записать при сбое VPN?')).status,200)
  const r=await post('VPN упал')
  assert.equal(r.status,429)
  assert.equal(r.body.retryAfter,Number(r.pause))
  assert.ok(Number(r.pause)>0)
  assert.equal(calls,0)
  const page=await fetch(url)
  assert.equal(page.status,200)
  await page.text()
})
test('1800 символов допустимы, 1801 и пустая строка отклоняются',async t=>{
  const {post}=await open(t)
  assert.equal((await post('я'.repeat(1800))).status,200)
  assert.equal((await post('я'.repeat(1801))).status,400)
  assert.equal((await post('  ')).status,400)
})
test('Размер JSON измеряется в байтах UTF-8',async t=>{
  const {post}=await open(t)
  const body=JSON.stringify({question:'Привет',role:0})
  const exact=body+' '.repeat(MAX_BYTES-Buffer.byteLength(body))
  assert.equal((await post(null,exact)).status,200)
  assert.equal((await post(null,exact+' ')).status,413)
})
test('Медленный адаптер прерывается по сигналу, затем слот снова доступен',async t=>{
  let calls=0
  const model=singleModel(async(q,p,signal)=>{
    if(++calls===1){
      try { await wait(1000,null,{signal}) } catch { throw new ModelFailure('timeout') }
    }
    return null
  },25)
  const {post}=await open(t,model)
  const r=await post('VPN упал')
  assert.equal(r.status,504)
  assert.equal(r.body.outcome,'timeout')
  assert.equal((await post('VPN упал')).body.outcome,'no_answer')
})
test('Сбой не оставляет модель заблокированной',async()=>{
  let first=true
  const model=singleModel(async()=>{
    if(first){first=false;throw Error('offline')}
    return null
  })
  await assert.rejects(model(),/offline/)
  assert.equal(await model(),null)
})
test('Параллельный запрос получает черновик, правила доступны',async t=>{
  const entered=Promise.withResolvers(),release=Promise.withResolvers()
  const {post}=await open(t,singleModel(async()=>{
    entered.resolve()
    await release.promise
    return null
  }))
  const first=post('VPN упал')
  try{
    await entered.promise
    const second=await post('VPN пропал')
    assert.equal(second.status,503)
    assert.equal(second.body.outcome,'busy')
    assert.equal(second.body.draft.original,'VPN пропал')
    assert.equal(second.pause,'2')
    assert.equal((await post('Что записать при сбое VPN?')).body.outcome,'rule_quote')
  }finally{release.resolve()}
  assert.equal((await first).status,200)
})
