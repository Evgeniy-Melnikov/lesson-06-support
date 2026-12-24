// Только серверные настройки. Не подставляем содержимое окружения в ошибки.
function localModel(env=process.env){
  const model=env.KVAN_LOCAL_MODEL??'qwen3:1.7b'
  if(!['qwen3:1.7b','qwen3:0.6b'].includes(model))
    throw Error('Недопустимое значение KVAN_LOCAL_MODEL')
  return model
}
function hostedMode(env=process.env){
  const mode=env.KVAN_HOSTED_MODE??'rules'
  return mode==='rules'?'rules':'disabled'
}
module.exports={localModel,hostedMode}
