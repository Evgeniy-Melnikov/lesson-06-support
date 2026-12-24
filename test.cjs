const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {data,roles,findArticle,makeTicket,formatTicket}=require('node:vm').runInNewContext(
  ['knowledge','search','ticket'].map(n=>fs.readFileSync(__dirname+'/'+n+'.js','utf8')).join('\n')+'\n;({data,roles,findArticle,makeTicket,formatTicket})');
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
  const refusal=await ask(t,q,hybrid(async()=>null))
  assert.equal(refusal.body.source,null)
  assert.equal(refusal.body.outcome,'no_answer')
  assert.equal((await ask(t,q,hybrid(async()=>({id:'IT-VPN',quote:'Выдумка'})))).status,502)
  assert.equal((await ask(t,q,hybrid(async()=>{throw Error('offline')}))).status,502)
})
async function dialogue(t,question,choice,role=2,scope) {
  const server=createServer(hybrid(()=>{throw Error('лишний вызов модели')}),true)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/answer',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({question,choice,role,scope})
  })
  return {status:res.status,...await res.json()}
}
for(const [q,options] of [
  ['Не могу работать из дома',['IT-VPN','launch','IT-ACCESS','other']],
  ['Ошибка в 1С',['launch','1C-DOC','1C-MONTH','1C-UPDATE','other']],
  ['Вопрос к бухгалтеру',['ACC-ACT','ACC-INVOICE','ACC-PAYMENT','other']]
]) test('Уточнение — '+q,async t=>{
  const first=await dialogue(t,q)
  assert.deepEqual(first.clarification.options.map(o=>o.code),options)
  assert.equal(first.draft,undefined)
  for(const {code,label} of first.clarification.options){
    let step=await dialogue(t,q,code)
    if (['IT-VPN','IT-ACCESS','launch'].includes(code)) {
      assert.equal(step.clarification.stage,'scope')
      step=await dialogue(t,q,code,2,'unknown')
    }
    assert.equal(step.status,200)
    assert.equal(step.draft.original,q)
    assert.equal(step.draft.selection,label)
    const row=data.find(r=>r[5]===code)
    assert.equal(step.draft.recipient,row?.[6]??(code==='launch'?1:2))
    if(row)assert.deepEqual(step.source,{id:code,quote:row[3]})
    else assert.equal(step.source,null)
  }
})
test('Уточнение — неподходящий выбор отклонён',async t=>{
  assert.equal((await dialogue(t,'Не могу работать из дома','ACC-ACT')).status,400)
  assert.equal((await dialogue(t,'Что записать при сбое VPN?','launch')).status,400)
})
test('Конкретная проблема не требует повторного выбора',async t=>{
  assert.equal((await dialogue(t,'Не могу работать из дома. Что проверить в VPN?')).source.id,'IT-VPN')
  const q='Не запускается 1С из дома'
  assert.equal((await dialogue(t,q)).clarification.stage,'scope')
  const launch=await dialogue(t,q,undefined,2,'one')
  assert.equal(launch.source,null)
  assert.equal(launch.draft.recipient,1)
  assert.match(launch.draft.question,/база/)
  assert.equal((await ask(t,'Не могу работать из дома')).body.clarification,undefined)
})
for (const q of ['У нас опять всё зависло, работать невозможно.',
  'Вчера всё работало, а сегодня ничего не открывается.',
  'Не получается войти в систему', 'Нас не пускает в программу']) {
  test('Не угадываем сервис и масштаб — '+q,async t=>{
    const first=await dialogue(t,q)
    assert.ok(first.clarification.options.some(o=>o.code==='desktop'))
    const second=await dialogue(t,q,'desktop')
    assert.equal(second.clarification.stage,'scope')
    assert.equal(second.source,undefined)
    const result=await dialogue(t,q,'desktop',2,'unknown')
    assert.equal(result.draft.recipient,0)
    assert.equal(result.draft.original,q)
    assert.equal(result.draft.scope,'Пока не знаю')
    assert.equal(result.source,null)
  })
}
test('Отдел бухгалтерии не определяет получателя заявки',async t=>{
  const q='Девочки из бухгалтерии не могут зайти.'
  const first=await dialogue(t,q)
  assert.ok(first.clarification.options.some(o=>o.code==='launch'))
  const result=await dialogue(t,q,'launch')
  assert.equal(result.draft.scope,'У нескольких сотрудников')
  assert.equal(result.draft.recipient,1)
  assert.equal(result.draft.urgent,false)
})
test('Масштаб сбоя не спрашиваем дважды',async t=>{
  for (const [q,label] of [
    ['Весь отдел не может подключиться к VPN','У всего отдела или у всех'],
    ['Не запускается 1С только у меня','Только у меня'],
    ['Принтер не печатает у нескольких сотрудников','У нескольких сотрудников']
  ]){
    const {draft}=await dialogue(t,q)
    assert.equal(draft.scope,label)
    assert.equal(draft.inferred,true)
    assert.doesNotMatch(draft.question,/кто ещё|у всех/i)
  }
})
test('Неопределённость и отрицание не равны массовому сбою',async t=>{
  for (const q of ['VPN не работает не у всех','VPN не работает только у меня или у всех?', 'Не знаю, у всех ли не работает VPN']){
    assert.equal((await dialogue(t,q)).clarification.stage,'scope')
  }
})
test('Второй шаг задаёт срочность и сохраняет оба уточнения',async t=>{
  const q='Не могу работать из дома'
  for(const scope of ['all','one','some','unknown']){
    const {draft,source}=await dialogue(t,q,'IT-VPN',2,scope)
    assert.equal(draft.urgent,scope==='all')
    assert.equal(draft.selection,'Не подключается VPN')
    assert.equal(draft.original,q)
    assert.ok(draft.scope)
    assert.doesNotMatch(draft.question,/Кто ещё/)
    assert.equal(source.id,'IT-VPN')
  }
})
test('Нельзя пропустить первый шаг или прислать чужой вариант',async t=>{
  for(const [q,choice,scope] of [
    ['Всё зависло',undefined,'one'],['Не могу работать из дома','launch','bad'],
    ['Вопрос к бухгалтеру','ACC-ACT','some'],['VPN не работает у всех',undefined,'one']
  ]) assert.equal((await dialogue(t,q,choice,0,scope)).status,400)
})
test('Омонимы — выставка и счёт за услуги',async t=>{
  for(const q of ['Где выставка картин?', 'Как выставить оценку за урок?']){
    const r=await dialogue(t,q)
    assert.equal(r.source,null)
  }
  assert.equal((await dialogue(t,'Что указать, чтобы выставить счёт?')).source.id,'ACC-INVOICE')
})
test('Связанные детали не требуют двух заявок',async t=>{
  const r=await dialogue(t,'Было обновление 1С, теперь ошибка закрытия месяца. Где протокол?')
  assert.equal(r.source.id,'1C-MONTH')
})
test('Несколько тем — выбор и независимые получатели',async t=>{
  const q='У всех не работает VPN, ещё нужен счёт на оплату'
  const first=await dialogue(t,q)
  assert.equal(first.clarification.multiple,true)
  const vpn=await dialogue(t,q,'IT-VPN',2)
  assert.equal(vpn.draft.recipient,0)
  assert.equal(vpn.draft.inferred,true)
  assert.equal(vpn.draft.original,'У всех не работает VPN')
  const bill=await dialogue(t,q,'ACC-INVOICE',0)
  assert.equal(bill.draft.recipient,2)
  assert.equal(bill.draft.scope,undefined)
  assert.equal((await dialogue(t,q,'launch')).status,400)
})
test('При исправлении опечатки сохраняем исходный текст',async t=>{
  const q='Не открывается 1 C только у меня'
  const r=await dialogue(t,q)
  assert.equal(r.draft.original,q)
  assert.equal(r.draft.recipient,1)
})
test('Срочность, номера и сроки относятся только к своей теме',async t=>{
  const q='Срочно восстановить VPN для всего отдела; нужен счёт №712 за апрель'
  const vpn=await dialogue(t,q,'IT-VPN')
  const bill=await dialogue(t,q,'ACC-INVOICE')
  assert.equal(vpn.draft.original,'Срочно восстановить VPN для всего отдела')
  assert.equal(vpn.draft.urgent,true)
  assert.equal(bill.draft.original,'нужен счёт №712 за апрель')
  assert.equal(bill.draft.urgent,false)
  assert.equal(bill.draft.scope,undefined)
  assert.doesNotMatch(JSON.stringify(bill),/VPN|Срочно/)
  assert.doesNotMatch(JSON.stringify(vpn),/712|апрель/)
})
test('Три темы и повторное упоминание одного сервиса',async t=>{
  const q='ВПН недоступен\nПришлите акт за май\n1С не запускается\nОшибка ВПН 812'
  const vpn=await dialogue(t,q,'IT-VPN',0,'one')
  assert.equal(vpn.draft.original,'ВПН недоступен\nОшибка ВПН 812')
  assert.equal((await dialogue(t,q,'launch',0,'unknown')).draft.original,'1С не запускается')
  assert.equal((await dialogue(t,q,'ACC-ACT')).draft.original,'Пришлите акт за май')
  assert.equal((await dialogue(t,q,'other')).draft.original,'Другая проблема')
})
test('У двух заявок одному бухгалтеру разные тексты',async t=>{
  const q='Пришлите акт по договору А-8 и выставьте счёт по договору Б-5'
  assert.equal((await dialogue(t,q,'ACC-ACT')).draft.original,'Пришлите акт по договору А-8')
  assert.equal((await dialogue(t,q,'ACC-INVOICE')).draft.original,'выставьте счёт по договору Б-5')
})
test('Фрагмент без ясной границы не дублируется двум получателям',async t=>{
  const q='VPN / счёт №543'
  assert.equal((await dialogue(t,q,'IT-VPN',2,'unknown')).draft.original,'Проблема с VPN')
  assert.equal((await dialogue(t,q,'ACC-INVOICE')).draft.original,'Счёт на оплату')
})
test('Рекомендации и границы базы',async t=>{
  for(const q of ['Есть ли скидки на VPN?','Кто запатентовал принтер?'])
    assert.equal((await dialogue(t,q)).source,null)
  assert.match((await dialogue(t,'Что делать с актом в ЭДО?')).source.quote,/^Если документы/)
  assert.match((await dialogue(t,'Можно перепровести документы при закрытии месяца?')).source.quote,/^До выяснения/)
  assert.equal((await dialogue(t,'Какая пробная печать нужна для проверки принтера?')).source.quote,
    'Попробуйте напечатать одну тестовую страницу.')
})
const previewFields={number:'ДЕМО-101',topic:'Доступ',recipient:'Бухгалтер',
  priority:'Уточнить срок',description:'Исправленный текст',answer:'Ответ',question:'Вопрос',plan:'Завтра'}
test('Предпросмотр использует поля текущей заявки',()=>{
  const text=formatTicket(previewFields)
  for(const item of Object.values(previewFields))assert.ok(text.includes(item))
  assert.doesNotMatch(formatTicket({...previewFields,recipient:'Администратор'}),/Бухгалтер/)
})
test('При передаче специалисту вопрос не дублируется',()=>{
  const text=formatTicket({...previewFields,answer:'Вопрос'})
  assert.equal(text.split('Вопрос').length,2)
})
test('Черновик без описания и срока остаётся доступен',()=>{
  const text=formatTicket({...previewFields,description:'  ',plan:'  '})
  assert.match(text,/Описание не указано/)
  assert.match(text,/Исполнитель и срок не согласованы/)
})
test('В просмотре сохраняются переносы строк и символы разметки',()=>{
  assert.ok(formatTicket({...previewFields,description:'<тест>\r\nСтрока 2'}).includes('<тест>\nСтрока 2'))
})
test('Гибрид различает выбор правила, неоднозначность и отсутствие темы',async t=>{
  const pick=hybrid(()=>{throw Error('Модель не нужна')})
  for(const [q,expected] of [
    ['Что записать при сбое VPN?','rule_quote'],
    ['Что записать и кому сообщить про VPN?','ambiguous'],
    ['Какого цвета логотип VPN?','no_match'],
    ['Что приготовить на ужин?','no_match']
  ]){
    const {body}=await ask(t,q,pick)
    assert.equal(body.outcome,expected)
    if(expected==='no_match')assert.equal(body.source,null)
  }
})
test('Отказ модели не возвращает статью и сохраняет вопрос',async t=>{
  const q='Где найти серийный номер принтера?'
  const {status,body}=await ask(t,q,hybrid(async()=>null),1)
  assert.equal(status,200)
  assert.equal(body.outcome,'no_answer')
  assert.equal(body.source,null)
  assert.equal(body.draft.original,q)
  assert.equal(body.draft.recipient,1)
  assert.ok(!JSON.stringify(body).includes(data[1][3]))
})
test('Дословный ответ модели помечен отдельно от ответа по правилам',async t=>{
  const quote='Проверьте интернет и состояние VPN.'
  const {body}=await ask(t,'VPN упал',hybrid((q,p)=>({id:p.id,quote})))
  assert.deepEqual(body.source,{id:'IT-VPN',quote})
  assert.equal(body.outcome,'model_quote')
})
const {ModelFailure}=require('./model.cjs')
for(const [kind,statusCode] of [['unavailable',503],['timeout',504],['invalid',502]]){
  test('Имитация ошибки с сохранением черновика — '+kind,async t=>{
    const model=kind==='invalid' ? ()=>({id:'IT-VPN',quote:'Проверьте'}) : ()=>{throw new ModelFailure(kind)}
    const {status,body}=await ask(t,'VPN упал',hybrid(model))
    assert.equal(status,statusCode)
    assert.equal(body.outcome,kind)
    assert.equal(body.source,null)
    assert.equal(body.draft.original,'VPN упал')
    assert.ok(body.error && !body.error.includes('127.0.0.1'))
  })
}

const readiness = require('node:vm').runInNewContext(
  ['knowledge','ticket'].map(n=>fs.readFileSync(__dirname+'/'+n+'.js','utf8')).join('\n')+'\n;ticketReadiness')
const complete = {description:'Сбой',role:0,fields:{service:'VPN',scope:'Отдел'},confirmed:true}
test('Полная заявка требует подтверждения',()=>{
  assert.equal(readiness(complete).ready,true)
  assert.equal(readiness({...complete,confirmed:false}).ready,false)
})
test('Пробелы и отсутствие роли не считаются заполнением',()=>{
  assert.equal(readiness({...complete,description:'  ',role:null}).missing.length,2)
  const result=readiness({...complete,fields:{service:'VPN',scope:' \t'}})
  assert.equal(result.ready,false)
  assert.equal(result.question,'Когда произошёл сбой?')
})
test('Смена роли исключает поля администратора',()=>{
  const result=readiness({...complete,role:2})
  assert.equal(result.ready,false)
  assert.equal(result.missing.join(', '),'Вид документа, Период')
})
test('Для 1С достаточно описать ожидаемый результат, для бухгалтерии нужен период',()=>{
  assert.equal(readiness({...complete,role:1,fields:{configuration:'УТ',result:'Провести акт'}}).ready,true)
  assert.equal(readiness({...complete,role:2,fields:{document:'Акт',period:'Март'}}).ready,true)
})
