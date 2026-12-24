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

module.exports={answer,clarifyAnswer,roles,makeTicket,data}
