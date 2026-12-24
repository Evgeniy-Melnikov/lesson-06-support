const {test}=require('node:test')
const assert=require('node:assert/strict')
const {data}=require('./api.cjs')
const {hostedMode,localModel}=require('./config.cjs')
// Изолируем тесты от окружения пользователя и CI.
process.env.KVAN_HOSTED_MODE='rules'
const endpoint='https://example.invalid/api/answer'
async function call(t,opts){
  t.mock.method(globalThis,'fetch',()=>{throw Error('Запрещён внешний вызов')})
  const entry=(await import('./api/answer.mjs')).default
  return entry.fetch(new Request(endpoint,opts))
}
const json=body=>({method:'POST',headers:{'Content-Type':'application/json; charset=utf-8'},body})
test('Функция обрабатывает девять статей без сети и без локального порта',async t=>{
  const entry=(await import('./api/answer.mjs')).default
  const spy=t.mock.method(globalThis,'fetch',()=>{throw Error('Запрещён внешний вызов')})
  for(const [,question,,quote,,id,recipient] of data){
    const res=await entry.fetch(new Request(endpoint,json(JSON.stringify({question,role:0}))))
    assert.equal(res.status,200)
    assert.equal(res.headers.get('cache-control'),'no-store')
    const result=await res.json()
    assert.deepEqual(result.source,{id,quote})
    assert.equal(result.draft.recipient,recipient)
  }
  assert.equal(spy.mock.callCount(),0)
})
for(const [title,opts,status] of [
  ['GET',{method:'GET'},405],
  ['тип данных',{method:'POST',body:'text'},415],
  ['JSON',json('{'),400],
  ['поток без Content-Length',json('я'.repeat(8193)),413],
  ['поле вопроса',json(JSON.stringify({question:'a'.repeat(1801),role:0})),400]
])test('Проверка функции — '+title,async t=>{
  const res=await call(t,opts)
  assert.equal(res.status,status)
  if(status===405)assert.equal(res.headers.get('allow'),'POST')
  assert.ok((await res.json()).error)
})
test('Настройки разделены и не принимают произвольную модель',()=>{
  assert.equal(localModel({}),'qwen3:1.7b')
  assert.equal(localModel({KVAN_LOCAL_MODEL:'qwen3:0.6b'}),'qwen3:0.6b')
  assert.throws(()=>localModel({KVAN_LOCAL_MODEL:'wrong'}),/KVAN_LOCAL_MODEL/)
  assert.equal(hostedMode({KVAN_LOCAL_MODEL:'qwen3:1.7b'}),'rules')
  assert.equal(hostedMode({KVAN_HOSTED_MODE:'wrong'}),'disabled')
})
test('При отключённой функции настройки и их значения не раскрываются',async t=>{
  const old=process.env.KVAN_HOSTED_MODE
  try{
    process.env.KVAN_HOSTED_MODE='private-test-value'
    const res=await require('./hosted.cjs').createHosted(process.env)(new Request(endpoint,json('{}')))
    assert.equal(res.status,503)
    assert.doesNotMatch(await res.text(),/private-test-value|KVAN_/)
  }finally{
    if(old===undefined)delete process.env.KVAN_HOSTED_MODE
    else process.env.KVAN_HOSTED_MODE=old
  }
})
