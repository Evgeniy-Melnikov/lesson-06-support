const fs=require('node:fs')
async function run(){
 const rows=[]
 for(const line of fs.readFileSync('recommendations.txt','utf8').trim().split(/\r?\n/)){
   const [id,question,expected]=line.split('|')
   const response=await fetch('http://127.0.0.1:4607/api/answer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question,role:0}),signal:AbortSignal.timeout(70000)})
   if(!response.ok)throw Error('HTTP '+response.status)
   const {source,clarification}=await response.json()
   const actual=source?.quote??clarification?.title??'Без ответа'
   const ok=actual===expected && (source?.id??'-')===id
   rows.push({question,id,expected,actual,ok})
   if(!ok)console.log(rows.length,actual)
 }
 const count=rows.filter(r=>r.ok).length
 console.log(count,rows.length)
 const file='recommendations-first.json'
 if(!fs.existsSync(file))fs.writeFileSync(file,JSON.stringify(rows,null,2))
 const first=JSON.parse(fs.readFileSync(file,'utf8'))
 const out=['# Проверка рекомендаций КВАН','','Вопросы и эталонные цитаты из учебной базы заданы до первого прогона на порту 4607. Для зачёта требуются точное предложение и верная статья либо отказ без подсказки. Вся статья вместо одного предложения считается промахом. Это проверка соответствия базе, а не экспертная проверка инструкций.','',
 'Первый прогон — '+first.filter(r=>r.ok).length+' из '+first.length+'. Последний прогон — '+count+' из '+rows.length+'.','',
 '| № | Вопрос | Эталон | Первый ответ | Последний ответ |','|---|---|---|---|---|']
 const cell=r=>(r.ok?'✓ ':'✗ ')+r.actual
 rows.forEach((r,i)=>{
   const old=first[i]
   if(['question','expected','id'].some(k=>r[k]!==old[k]))throw Error('Эталон изменён')
   out.push('| '+[i+1,r.question,r.expected,cell(old),cell(r)].join(' | ')+' |')
 })
 fs.writeFileSync('RECOMMENDATIONS.md',out.join('\n')+'\n')
 if(count!==rows.length)process.exitCode=1
}
run().catch(e=>{console.error(e);process.exitCode=1})
