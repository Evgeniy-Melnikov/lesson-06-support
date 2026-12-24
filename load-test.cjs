// Испытание запускает только свои серверы на свободных локальных портах.
const {once}=require('node:events')
const assert=require('node:assert/strict')
const {setTimeout:wait}=require('node:timers/promises')
const {createHybridServer}=require('./serve-hybrid.cjs')
const {singleModel,WINDOW_MS,MAX_REQUESTS}=require('./limits.cjs')

async function local(server,run){
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port+'/api/answer'
  async function post(question){
    const start=performance.now()
    const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({question,role:0}),signal:AbortSignal.timeout(25000)})
    const data=await res.json()
    return {status:res.status,outcome:data.outcome,ms:Math.round(performance.now()-start),
      retry:Number(res.headers.get('retry-after')),draft:data.draft?.original}
  }
  try{await run(post)}finally{await new Promise(resolve=>server.close(resolve))}
}

const rule='Что записать при сбое VPN?'
const ai='VPN упал. Что делать вначале?'
async function main(){
  await local(createHybridServer(),async post=>{
    const start=performance.now()
    const batch=await Promise.all(Array.from({length:50},()=>post(rule)))
    const accepted=batch.filter(r=>r.status===200 && r.outcome==='rule_quote')
    const limited=batch.filter(r=>r.status===429 && r.retry>0)
    console.log('API',{total:batch.length,accepted:accepted.length,limited:limited.length,
      elapsedMs:Math.round(performance.now()-start)})
    assert.equal(accepted.length,MAX_REQUESTS)
    assert.equal(limited.length,50-MAX_REQUESTS)
    await wait(WINDOW_MS+50)
    assert.equal((await post(rule)).status,200)
    console.log('Запрос после паузы принят')
  })

  let active=0,peak=0
  const simulated=singleModel(async(q,p)=>{
    peak=Math.max(peak,++active)
    try{
      await wait(600)
      return {id:p.id,quote:p.quote.split('. ')[0]+'.'}
    }finally{active--}
  })
  const real=process.argv.includes('--real')
  await local(createHybridServer(real?undefined:simulated),async post=>{
    const batch=await Promise.all([...Array.from({length:8},()=>post(ai)),post(rule)])
    const answered=batch.filter(r=>r.status===200 && r.outcome==='model_quote')
    const busy=batch.filter(r=>r.status===503 && r.outcome==='busy' && r.draft===ai)
    const standard=batch.at(-1)
    console.log(real?'Qwen3 1.7B':'Имитация',{answered:answered.length,busy:busy.length,
      modelMs:answered[0]?.ms,ruleMs:standard.ms,rule:standard.outcome})
    assert.equal(standard.outcome,'rule_quote')
    assert.equal(answered.length,1)
    assert.equal(busy.length,7)
    if(!real)assert.equal(peak,1)
    assert.equal((await post(ai)).outcome,'model_quote')
    console.log('После освобождения модели повторный запрос принят')
  })
}
main().catch(e=>{console.error(e);process.exitCode=1})
