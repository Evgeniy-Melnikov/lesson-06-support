const {test}=require('node:test')
const assert=require('node:assert/strict')
const {createHosted}=require('./hosted.cjs')
const env={KVAN_HOSTED_MODE:'gateway',KVAN_GATEWAY_MODEL:'demo/test',AI_GATEWAY_API_KEY:'fake-for-test'}
const gatewayResult=(choice,id='IT-VPN',finish_reason='stop')=>Response.json({
  choices:[{finish_reason,message:{content:JSON.stringify({id,choice})}}]
})
function request(question='VPN упал',extra={}){
  return new Request('https://example.invalid/api/answer',{method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({role:0,question,...extra})})
}
async function check(adapter,question){
  const res=await createHosted(env,adapter)(request(question))
  const text=await res.text()
  assert.ok(!text.includes(env.AI_GATEWAY_API_KEY))
  return {status:res.status,body:JSON.parse(text)}
}

test('Прямой вызов функции с имитацией Gateway — только вопрос и одна статья',async t=>{
  Object.assign(process.env,env)
  const spy=t.mock.method(globalThis,'fetch',async()=>gatewayResult(2))
  const entry=(await import('./api/answer.mjs')).default
  const response=await entry.fetch(request('VPN упал',{model:'foreign/model',plan:'не пересылать',url:'https://example.invalid'}))
  assert.equal(response.status,200)
  const data=await response.json()
  assert.equal(data.outcome,'model_quote')
  assert.deepEqual(data.source,{id:'IT-VPN',quote:'Запишите время сбоя и текст ошибки.'})
  assert.equal(spy.mock.callCount(),1)
  const [url,opts]=spy.mock.calls[0].arguments
  assert.equal(url,'https://ai-gateway.vercel.sh/v1/chat/completions')
  assert.equal(opts.headers.Authorization,'Bearer '+env.AI_GATEWAY_API_KEY)
  assert.equal(opts.redirect,'error')
  assert.ok(opts.signal instanceof AbortSignal)
  assert.doesNotMatch(opts.body,/не пересылать|foreign|fake-for-test|ACC-ACT/)
  const payload=JSON.parse(opts.body)
  assert.equal(payload.model,env.KVAN_GATEWAY_MODEL)
  assert.equal(payload.response_format.type,'json_schema')
  assert.deepEqual(payload.response_format.json_schema.schema.properties.choice.enum,[0,1,2,3])
  assert.equal(payload.max_tokens,128)
  const query=JSON.parse(payload.messages[1].content)
  assert.deepEqual(Object.keys(query).sort(),['id','question','sentences'])
  assert.equal(query.sentences.length,3)
})
test('Обычный режим, отключение и неполные настройки исключают вызов',async()=>{
  let calls=0
  for(const [settings,status] of [
    [{},200],[{...env,KVAN_HOSTED_MODE:'rules'},200],[{...env,KVAN_HOSTED_MODE:'disabled'},503],
    [{...env,AI_GATEWAY_API_KEY:''},503],[{...env,KVAN_GATEWAY_MODEL:'https://invalid'},503],
    [{...env,KVAN_GATEWAY_MODEL:undefined},503]
  ]){
    const res=await createHosted(settings,()=>{calls++})(request())
    assert.equal(res.status,status)
  }
  assert.equal(calls,0)
})
test('При точном правиле, уточнении и неизвестной теме Gateway не вызывается',async()=>{
  let calls=0
  const answer=createHosted(env,()=>{calls++})
  for(const q of ['Что записать при сбое VPN?','Всё зависло','Где купить кофе?'])
    assert.equal((await answer(request(q))).status,200)
  assert.equal(calls,0)
})
test('Отказ модели не заменяется статьёй',async()=>{
  const {body}=await check(async()=>gatewayResult(0))
  assert.equal(body.outcome,'no_answer')
  assert.equal(body.source,null)
})
for(const [title,adapter,status,outcome] of [
  ['чужой ID',async()=>gatewayResult(1,'ACC-ACT'),502,'invalid'],
  ['несуществующее предложение',async()=>gatewayResult(9),502,'invalid'],
  ['вместо номера пришёл текст',async()=>gatewayResult('1'),502,'invalid'],
  ['ответ обрезан',async()=>gatewayResult(1,'IT-VPN','length'),502,'invalid'],
  ['неверный JSON',async()=>new Response('wrong'),502,'invalid'],
  ['лимит провайдера',async()=>new Response('',{status:429}),503,'busy'],
  ['ошибка авторизации',async()=>new Response(env.AI_GATEWAY_API_KEY,{status:401}),503,'unavailable'],
  ['ошибка сети',async()=>{throw Error(env.AI_GATEWAY_API_KEY)},503,'unavailable'],
  ['тайм-аут',async()=>{throw new DOMException('timeout','TimeoutError')},504,'timeout']
])test('Имитация Gateway — '+title,async()=>{
  const r=await check(adapter)
  assert.equal(r.status,status)
  assert.equal(r.body.outcome,outcome)
  assert.equal(r.body.source,null)
  assert.equal(r.body.draft.original,'VPN упал')
})
