const {answer,clarifyAnswer,roles,makeTicket}=require('./api.cjs')
const {MAX_BYTES,MAX_LENGTH,createWindow}=require('./limits.cjs')
const {ModelFailure}=require('./model.cjs')

// Общий обработчик. Тело запроса — асинхронный поток байтов Node.js или Web Streams.
function createHandler({selectQuote,experimental=false}={}){
  const retryAfter=createWindow()
  return async function handle({method,headers,body}){
    const responseHeaders={'Cache-Control':'no-store'}
    const send=(status,value)=>Response.json(value,{status,headers:responseHeaders})
    const pause=retryAfter()
    if(pause){
      responseHeaders['Retry-After']=String(pause)
      return send(429,{outcome:'rate_limited',retryAfter:pause,
        error:'Слишком много запросов. Повторите поиск через '+pause+' с. Текст вопроса сохранён в поле ввода.'})
    }
    if(method!=='POST'){
      responseHeaders.Allow='POST'
      return send(405,{error:'Нужен POST'})
    }
    const header=name=>typeof headers.get==='function'?headers.get(name):headers[name]
    if(header('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')
      return send(415,{error:'Нужен JSON'})
    if(Number(header('content-length'))>MAX_BYTES)
      return send(413,{error:'Слишком большой запрос'})
    let input
    try {
      let size=0
      const chunks=[]
      for await(const chunk of body){
        size+=chunk.byteLength
        if(size>MAX_BYTES)return send(413,{error:'Слишком большой запрос'})
        chunks.push(chunk)
      }
      input=JSON.parse(Buffer.concat(chunks).toString())
    }catch{
      return send(400,{error:'Некорректный JSON'})
    }
    if(typeof input?.question!=='string'||!input.question.trim()||
       input.question.length>MAX_LENGTH||!Number.isInteger(input.role)||!roles[input.role])
      return send(400,{error:'Проверьте роль и вопрос (до 1800 символов)'})
    try {
      const step=experimental?clarifyAnswer(input):null
      if(step)return send(step.error?400:200,step)
      return send(200,await answer(input,selectQuote,experimental))
    }catch(error){
      if(error instanceof ModelFailure){
        if(error.kind==='busy')responseHeaders['Retry-After']='2'
        return send(error.status,{outcome:error.kind,error:error.message,source:null,
          draft:makeTicket(input.question,-1,input.role)})
      }
      return send(502,{error:'Не удалось получить подтверждённый ответ. Попробуйте позже.'})
    }
  }
}
module.exports={createHandler}
