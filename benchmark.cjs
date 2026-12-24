const {selectQuote} = require('./ollama.cjs')
const {createServer} = require('./serve-local.cjs')
const os = require('node:os')
const model='qwen3:'+(process.argv[2]||'0.6b')
if(!['qwen3:0.6b','qwen3:1.7b'].includes(model))throw Error('unknown model')
const free=()=>Math.round(os.freemem()/1048576)
let low=free()
console.log(model,'before MiB',low)
const timer=setInterval(()=>{low=Math.min(low,free())},100)
const cases = require('./cases.cjs')
let calls=0
const server=createServer((q,p)=>{calls++;return selectQuote(q,p,model)})
server.listen(0,'127.0.0.1',async()=>{
  let passed=0, first=0, index=0, times=[]
  try {
    for(const [question,id,start] of cases){
      const before=calls, time=Date.now()
      const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/answer',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question,role:0})
      })
      const {source,error}=await res.json()
      const ok=res.ok && (id ? source?.id===id && source.quote.startsWith(start) : source===null)
      if(ok) passed++
      if(++index===8)first=passed
      if(calls!==before)times.push(Date.now()-time)
      console.log(ok?'OK':'MISS',calls===before?'rules':'AI',Date.now()-time,'ms',question,source?.quote??error??'нет ответа')
      if(calls===1 && before===0) {
        const ps=await (await fetch('http://127.0.0.1:11434/api/ps')).json()
        console.log('MiB free',Math.round(os.freemem()/1048576),'model MiB',Math.round(ps.models.find(m=>m.name===model)?.size/1048576),'VRAM',ps.models[0]?.size_vram)
      }
    }
    const cold=times.shift()
    times.sort((a,b)=>a-b)
    console.log({passed,first,extra:passed-first,calls,cold,median:times[Math.floor(times.length/2)],low})
    if(passed!==cases.length)process.exitCode=1
  }finally{clearInterval(timer);server.close()}
})
