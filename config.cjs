// Только серверные настройки. Не подставляем содержимое окружения в ошибки.
function localModel(env=process.env){
  const model=env.KVAN_LOCAL_MODEL??'qwen3:1.7b'
  if(!['qwen3:1.7b','qwen3:0.6b'].includes(model))
    throw Error('Недопустимое значение KVAN_LOCAL_MODEL')
  return model
}
function hostedMode(env=process.env){
  const mode=env.KVAN_HOSTED_MODE??'rules'
  return ['rules','gateway'].includes(mode)?mode:'disabled'
}
function gatewaySettings(env){
  const model=env.KVAN_GATEWAY_MODEL
  const key=env.AI_GATEWAY_API_KEY
  if(typeof model!=='string'||model.length>160||!/^[a-z0-9._-]+\/[a-z0-9._:-]+$/i.test(model))return null
  if(typeof key!=='string'||!key||/\s/.test(key))return null
  return {model,key}
}
module.exports={localModel,hostedMode,gatewaySettings}
