const {ModelFailure}=require('./model.cjs')

// Один локальный процесс обслуживает только loopback. Память счётчика ограничена.
const MAX_REQUESTS=30
const WINDOW_MS=10000
const MODEL_MS=20000
const MAX_BYTES=16384
const MAX_LENGTH=1800

function createWindow(now=()=>performance.now()){
  const times=[]
  return function retryAfter(){
    const t=now()
    while(times.length && times[0]<=t-WINDOW_MS) times.shift()
    if(times.length>=MAX_REQUESTS)return Math.ceil((times[0]+WINDOW_MS-t)/1000)
    times.push(t)
    return 0
  }
}

// Этот ограничитель оборачивает только модель, а не поиск по правилам.
// Адаптер обязан прерывать работу по сигналу, как fetch в ollama.cjs.
function singleModel(adapter,timeout=MODEL_MS){
  let active=false
  return async (question,passage)=>{
    if(active)throw new ModelFailure('busy')
    active=true
    try {
      const signal=AbortSignal.timeout(timeout)
      return await adapter(question,passage,signal)
    } finally {
      active=false
    }
  }
}
module.exports={MAX_REQUESTS,WINDOW_MS,MODEL_MS,MAX_BYTES,MAX_LENGTH,createWindow,singleModel}
