const fs = require('node:fs')
const vm = require('node:vm')
const assets = require('./assets.cjs')

// Одни и те же правила для сервера и автономного index.html.
const scripts = ['knowledge','search','ticket'].map(name =>
  fs.readFileSync(assets + '/' + name + '.js', 'utf8'))
const {data, roles, findArticle, makeTicket} = vm.runInNewContext(
  scripts.join('\n') + '\n;({data, roles, findArticle, makeTicket})')

function verifySource(article, result) {
  if (!article || result?.id !== article[5] ||
      typeof result.quote !== 'string' || !result.quote.trim() ||
      !article[3].includes(result.quote)) {
    throw new Error('Источник не подтверждён')
  }
  return {id: article[5], quote: result.quote}
}

const {MAX_BYTES,MAX_LENGTH}=require('./limits.cjs')
const {ModelFailure}=require('./model.cjs')
const {normalizeQuery} = require('./intent.cjs')
async function answer({question, role}, selectQuote, experimental=false) {
  const index = findArticle(experimental ? normalizeQuery(question) : question, experimental)
  const draft = makeTicket(question, index, role)
  const article = data[index]
  if (!article) return {outcome:'no_match',source: null, draft}
  const passage = {id: article[5], quote: article[3]}
  // Адаптер получает только вопрос и найденную статью.
  const result = selectQuote ? await selectQuote(experimental ? normalizeQuery(question) : question, passage) : passage
  if (result === null || result?.outcome === 'no_match')
    return {outcome:result === null ? 'no_answer' : 'no_match',source:null,draft:makeTicket(question,-1,role)}
  return {outcome:result.outcome || 'article',source:verifySource(article,result),draft}
}

const {clarify,scopeFor} = require('./dialog.cjs')

function clarifyAnswer(input) {
  const {question,role,choice} = input
  const flow = clarify(question)
  if (flow?.unsupported && choice===undefined && input.scope===undefined)
    return {outcome:'no_match',source:null,draft:makeTicket(question,-1,role)}
  if (input.scope !== undefined && choice === undefined && !flow?.direct)
    return {error:'Сначала выберите проблему.'}
  if (choice === undefined && !flow?.direct) {
    return flow ? {clarification:flow} : null
  }
  const option = choice === undefined ? flow.direct : flow?.options?.find(o=>o.code===choice)
  if (!option) return {error:'Уточнение не подходит к вопросу. Повторите поиск.'}
  // Не переносим масштаб одного сбоя на другую тему.
  const original = flow?.multiple ? (option.fragments?.join('\n') || option.label) : question
  const scope = scopeFor(original,option,input.scope)
  if (scope.invalid) return {error:'Проверьте выбранный масштаб сбоя.'}
  if (scope.clarification) return {clarification:scope.clarification}
  const index = data.findIndex(row=>row[5]===option.code)
  const draft = makeTicket(original,index,option.recipient ?? role)
  if (flow?.multiple) draft.multiple=true
  if (option.details) Object.assign(draft,{question:option.details,handoff:true})
  if (choice !== undefined || scope.value) draft.selection = option.label
  if (scope.value) {
    draft.scope = scope.value.label
    draft.inferred = Boolean(scope.inferred)
    if (scope.value.code==='all') draft.urgent = true
    if (option.code==='IT-VPN') draft.question = 'Когда доступ работал в последний раз? Какой текст ошибки появляется при подключении?'
    if (option.code==='IT-PRINT') draft.question = 'Какая модель принтера? Что показывает индикатор или экран?'
  }
  const article = data[index]
  return {draft,source:article ? verifySource(article,{id:option.code,quote:article[3]}) : null}
}

async function handle(req, res, selectQuote, experimental=false, retryAfter) {
  function send(status, value) {
    res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'})
    res.end(JSON.stringify(value))
  }
  const pause=retryAfter()
  if(pause){
    res.setHeader('Retry-After',String(pause))
    return send(429,{outcome:'rate_limited',retryAfter:pause,
      error:'Слишком много запросов. Повторите поиск через '+pause+' с. Текст вопроса сохранён в поле ввода.'})
  }
  if (req.method !== 'POST') return send(405, {error:'Нужен POST'})
  if (req.headers['content-type']?.split(';')[0] !== 'application/json')
    return send(415, {error:'Нужен JSON'})
  if(Number(req.headers['content-length'])>MAX_BYTES)
    return send(413,{error:'Слишком большой запрос'})
  let input
  try {
    let size = 0
    const chunks = []
    for await (const chunk of req) {
      size += chunk.length
      if (size > MAX_BYTES) return send(413, {error:'Слишком большой запрос'})
      chunks.push(chunk)
    }
    input = JSON.parse(Buffer.concat(chunks).toString())
  } catch {
    return send(400, {error:'Некорректный JSON'})
  }
  if (typeof input?.question !== 'string' || !input.question.trim() ||
      input.question.length > MAX_LENGTH || !Number.isInteger(input.role) || !roles[input.role])
    return send(400, {error:'Проверьте роль и вопрос (до 1800 символов)'})
  try {
    const step = experimental ? clarifyAnswer(input) : null
    if (step) return send(step.error ? 400 : 200,step)
    send(200, await answer(input, selectQuote, experimental))
  } catch (error) {
    if (error instanceof ModelFailure) {
      if(error.kind==='busy')res.setHeader('Retry-After','2')
      return send(error.status,{outcome:error.kind,error:error.message,source:null,
        draft:makeTicket(input.question,-1,input.role)})
    }
    send(502, {error:'Не удалось получить подтверждённый ответ. Попробуйте позже.'})
  }
}
module.exports = {handle,answer,data}
