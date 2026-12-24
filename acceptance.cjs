const fs=require('node:fs')
const readCases=file=>fs.readFileSync(file,'utf8').trim().split(/\r?\n/)
const main=readCases('acceptance.txt')
const cases=main.concat(readCases('holdout.txt'))
const roles=['Админ','1С','Бухгалтер']
const role=id=>id.startsWith('ACC-')?2:id==='launch'||id.startsWith('1C-')?1:0
async function ask(question,choice,scope){
 const r=await fetch('http://127.0.0.1:4607/api/answer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question,role:2,choice,scope}),signal:AbortSignal.timeout(70000)})
 if(!r.ok)throw Error('HTTP '+r.status)
 return r.json()
}
function describe(r){
 if(r.clarification)return r.clarification.stage==='scope'?'Масштаб':'Выбор '+r.clarification.options.map(o=>o.code).join(', ')
 return (r.source?.id||r.draft.selection||'Без статьи')+' / '+roles[r.draft.recipient]
}
async function check(question,expected){
 const first=await ask(question)
 if(expected==='-')return {ok:!first.source&&!first.clarification&&!first.draft.handoff,actual:describe(first)}
 const ids=expected.replace('?','').split('+')
 const choose=ids.length>1||expected.endsWith('?')
 const options=first.clarification?.options||[]
 if(choose&&!ids.every(id=>options.some(o=>o.code===id)))return {ok:false,actual:describe(first)}
 const results=[]
 let ok=true
 for(const id of ids){
   const code=choose?id:undefined
   let r=choose?await ask(question,code):first
   if(r.clarification?.stage==='scope')r=await ask(question,code,'unknown')
   results.push(describe(r))
   const match=id==='launch'?r.draft?.selection==='Не запускается 1С':id==='desktop'?r.draft?.selection==='Зависает компьютер':r.source?.id===id
   const original=r.draft?.original
   const correctText=ids.length===1 ? original===question :
     Boolean(original && original!==question && question.includes(original))
   if(!match||r.draft?.recipient!==role(id)||!correctText)ok=false
 }
 return {ok,actual:(choose?'Выбор → ':'')+results.join(' или ')}
}
async function run(){
 const rows=[]
 for(const line of cases){
   const [expected,question]=line.split('|')
   const result=await check(question,expected)
   rows.push({question,expected,...result})
   if(!result.ok)console.log(rows.length,result.actual)
 }
 console.log(rows.length,rows.filter(r=>r.ok).length)
 const old=require('./baseline.json').concat(require('./control-first.json'))
 if(old.length!==rows.length)throw Error('Размер набора изменился')
 const score=arr=>arr.filter(r=>r.ok).length+'/'+arr.length
 const report=['# Приёмка КВАН на порту 4607','','Проверяем выбор темы и получателя, а не качество отдельных цитат. Знак ? означает обязательное уточнение, + требует предложить обе темы и проверить их по отдельности. Минус означает отсутствие статьи и уточнений. В этом случае роль в черновике остаётся исходной. Если запрошен масштаб, выбираем «Пока не знаю». Исходная роль во всех примерах — бухгалтер.','','| № | Вопрос | Ожидание | До | После |','|---|---|---|---|---|']
 const cell=r=>(r.ok?'✓ ':'✗ ')+r.actual
 const groups=['Опечатки, сокращения, варианты написания','Разговорные обращения','Две темы','Назначение специалиста','Посторонние вопросы','Дополнительная проверка']
 report.splice(2,0,'Первые 50 обращений проверены до и после изменения правил. Последние 10 впервые проверены после основной доработки. Затем исправлено совпадение «выставка» и «выставить». Повторная проверка знакомых примеров не оценивает точность на всех будущих обращениях.','',
   '| Группа | Первый прогон | После исправлений |','|---|---:|---:|',
   ...groups.map((g,i)=>'| '+g+' | '+score(old.slice(i*10,i*10+10))+' | '+score(rows.slice(i*10,i*10+10))+' |'),
   '| **Основные 50** | '+score(old.slice(0,50))+' | '+score(rows.slice(0,50))+' |','',
   'Обозначения: IT-VPN — удалённый доступ, IT-PRINT — печать, IT-ACCESS — папки, desktop — компьютер, launch — запуск 1С, 1C-DOC — проведение, 1C-UPDATE — обновление, 1C-MONTH — закрытие месяца, ACC-ACT — акт, ACC-INVOICE — счёт, ACC-PAYMENT — сверка.','')
 rows.forEach((r,i)=>{
   if(r.question!==old[i].question||r.expected!==old[i].expected)throw Error('Изменились вопросы')
   report.push('| '+[i+1,r.question,r.expected,cell(old[i]),cell(r)].join(' | ')+' |')
 })
 fs.writeFileSync('ACCEPTANCE.md',report.join('\n')+'\n')
 if(rows.some(r=>!r.ok))process.exitCode=1
}
run().catch(e=>{console.error(e);process.exitCode=1})
