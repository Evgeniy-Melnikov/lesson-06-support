const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {data,roles,findArticle,makeTicket}=require('node:vm').runInNewContext(
  ['knowledge','search','ticket'].map(n=>fs.readFileSync(__dirname+'/'+n+'.js','utf8')).join('\n')+'\n;({data,roles,findArticle,makeTicket})');
test('9 статей и 3 роли',()=>{assert.equal(data.length,9);assert.equal(roles.length,3)});
data.forEach(([title,sample],i)=>test(title,()=>{
  const idx=findArticle(sample);
  assert.equal(idx,i);
  const card=makeTicket(sample,idx,1);
  assert.equal(card.recipient,Math.floor(i/3));
  assert.equal(card.original,sample);
}));
test('VPN: известен масштаб',()=>assert.doesNotMatch(makeTicket(data[0][1],0,1).question,/кто ещё/i));
test('VPN: масштаб неизвестен',()=>assert.match(makeTicket('Не работает VPN',0,1).question,/кто ещё/i));
test('Неизвестный вопрос',()=>assert.equal(findArticle('Какова цена консультации в субботу?'),-1));
const {createServer} = require('./serve-local.cjs')
async function ask(t, question, selectQuote, role = 0) {
  const server = createServer(selectQuote)
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
  t.after(() => server.close())
  const response = await fetch('http://127.0.0.1:'+server.address().port+'/api/answer',{
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({question,role})
  })
  return {status:response.status, body:await response.json()}
}

test('API: все статьи, уникальные ID, точные цитаты и роли',async t=>{
  assert.equal(new Set(data.map(row=>row[5])).size,9)
  for(const [,sample,,quote,,id,role] of data){
    const {status,body}=await ask(t,sample)
    assert.equal(status,200)
    assert.deepEqual(body.source,{id,quote})
    assert.equal(body.draft.recipient,role)
  }
})
test('Подключение принтера',()=>assert.equal(findArticle('Как подключить принтер?'),1))
test('Посторонние вопросы и неясное описание',async t=>{
  for(const q of ['Какой счёт матча?', 'Не могу зайти из дома']){
    const {body}=await ask(t,q,undefined,2)
    assert.equal(body.source,null)
    assert.equal(body.draft.recipient,2)
  }
})
test('Имитация выбора точной цитаты',async t=>{
  const quote='Проверьте интернет и состояние VPN.'
  const {body}=await ask(t,'Не работает ВПН',(_,p)=>({id:p.id,quote}))
  assert.deepEqual(body.source,{id:'IT-VPN',quote})
})
for(const [name,adapter] of [
  ['чужой ID',(_,p)=>({...p,id:'IT-PRINT'})],
  ['выдуманная цитата',(_,p)=>({...p,quote:'Вымышленный ответ'})],
  ['пустая цитата',(_,p)=>({...p,quote:' '})],
  ['сбой',()=>{throw Error('offline')}]
]) test('Имитация: '+name,async t=>{
  const {status,body}=await ask(t,'VPN',adapter)
  assert.equal(status,502)
  assert.ok(body.error && !body.source)
})
test('API: проверка входных данных',async t=>{
  for(const q of ['  ',null,'я'.repeat(1801)])
    assert.equal((await ask(t,q)).status,400)
  assert.equal((await ask(t,'VPN',undefined,3)).status,400)
})
test('Модель не нашла ответа в статье — обращение человеку',async t=>{
  const {status,body}=await ask(t,'Кто изобрёл VPN?',()=>null,2)
  assert.equal(status,200)
  assert.equal(body.source,null)
  assert.equal(body.draft.recipient,2)
})
const {hybrid}=require('./hybrid.cjs')
test('Гибрид: синонимы, отказ и неоднозначность без вызова модели',async t=>{
  const pick=hybrid(()=>{throw Error('лишний вызов')})
  const vpn=await ask(t,'Что зафиксировать при сбое ВПН?',pick)
  assert.equal(vpn.body.source.quote,'Запишите время сбоя и текст ошибки.')
  const multi=await ask(t,'Что записать и кому сообщить про VPN?',pick)
  assert.equal(multi.body.source.quote,data[0][3])
  const refusal=await ask(t,'Кто изобрёл VPN?',pick)
  assert.equal(refusal.body.source,null)
})
test('Гибрид: при неопределённости проверяем выбор модели',async t=>{
  const q='VPN упал'
  assert.equal((await ask(t,q,hybrid(async()=>null))).body.source.quote,data[0][3])
  assert.equal((await ask(t,q,hybrid(async()=>({id:'IT-VPN',quote:'Выдумка'})))).status,502)
  assert.equal((await ask(t,q,hybrid(async()=>{throw Error('offline')}))).status,502)
})
