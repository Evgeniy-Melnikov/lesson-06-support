// Проверки приёмки соблюдают паузу сервера. Не повторяем запросы к занятой модели.
async function postQuestion(input){
  for(let attempt=0;attempt<3;attempt++){
    const response=await fetch('http://127.0.0.1:4607/api/answer',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(input),signal:AbortSignal.timeout(25000)
    })
    if(response.status!==429 || attempt===2)return response
    const seconds=Number(response.headers.get('retry-after'))
    if(!Number.isInteger(seconds)||seconds<1||seconds>10)return response
    await response.text()
    await new Promise(resolve=>setTimeout(resolve,seconds*1000))
  }
}
module.exports={postQuestion}
