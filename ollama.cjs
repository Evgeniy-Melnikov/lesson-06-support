const {ModelFailure}=require('./model.cjs')
// Экспериментальный адаптер. Модель выбирает точную цитату, текст берётся из базы.
async function selectQuote(question, passage, model='qwen3:0.6b', signal=AbortSignal.timeout(60000)) {
  const sentences = passage.quote.split(/(?<=[.!?])\s+/)
  let payload
  try {
    const response = await fetch('http://127.0.0.1:11434/api/chat', {
      method:'POST', redirect:'error', signal,
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        model, stream:false, think:false, keep_alive:'2m',
        options:{temperature:0, num_ctx:2048, num_thread:3, num_gpu:0, num_predict:150},
        messages:[
          {role:'system',content:'Ответь на вопрос дословной цитатой из текста. Если в тексте нет ответа, верни «Нет ответа».'},
          {role:'user',content:'Текст: '+passage.quote+'\nВопрос: '+question}
        ],
        format:{type:'object',properties:{choice:{type:'string',enum:[...sentences,'Нет ответа']}},required:['choice']}
      })
    })
    if (!response.ok) throw new ModelFailure('unavailable')
    payload=await response.text()
  } catch(error) {
    const timedOut=['TimeoutError','AbortError'].includes(error.name)
    throw new ModelFailure(timedOut ? 'timeout' : 'unavailable')
  }
  let choice
  try {
    choice=JSON.parse(JSON.parse(payload).message.content).choice
  } catch {
    throw new ModelFailure('invalid')
  }
  if (choice!=='Нет ответа' && !sentences.includes(choice)) throw new ModelFailure('invalid')
  return choice==='Нет ответа' ? null : {id:passage.id,quote:choice}
}
module.exports = {selectQuote}
