// Порядок шаблонов соответствует порядку предложений в статье.
// Однозначный признак выбирает цитату. При нескольких совпадениях сохраняем контекст.
const cues = {
  'IT-VPN': [/перв|провер|интернет|соединение.{0,18}пропал/, /запис|фиксир|сведен|врем|текст ошиб/, /сообщ|уведом|(?:^|[^а-я])(?:кого|кому)(?![а-я])|весь отдел|всего отдела/],
  'IT-PRINT': [/провер|бумаг|выбра|молчит/, /пробн|тестов|одну страниц/],
  'IT-ACCESS': [/руковод|чтени|с кем|согласует|нужны права/, /переда|кому направ/, /парол/],
  '1C-MONTH': [/перв|операци|протокол|где|найти/, /сохран/, /перепров/],
  '1C-UPDATE': [/переда|верс|расшир|программист/, /соглас|резерв|тестир|копи|испыт/],
  '1C-DOC': [/пол[еяй]|выдел/, /дат[ауые]|датой|реквиз/, /период|блокир/],
  'ACC-ACT': [/договор|указа/, /эдо|электрон|входящ/, /повтор|дубликат|экземпляр|(?:^|[^а-я])кто(?![а-я])|заново/],
  'ACC-INVOICE': [/указа|данные|нужн|нужен/, /кто|подготов/, /реквиз|подтверд/],
  'ACC-PAYMENT': [/назначен|с чем|сверить/, /поиск|розыск|поручен|данные|деньги.{0,12}не видн/, /выписк|загруз|прикреп/]
}
function rank(question, passage) {
  const q = question.toLowerCase().replaceAll('ё','е')
  if (/логотип|патент|скидк|тариф|изобр|в каком году|сколько стоит|цен[ау]|какой парол|кто создал/.test(q)) return 'none'
  const sentences = passage.quote.split(/(?<=[.!?])\s+/)
  if (passage.id==='IT-PRINT' && /пробн.{0,8}печат|тестов.{0,8}страниц/.test(q) && !/до (?:пробн|тестов)|перед (?:пробн|тестов)/.test(q)) return sentences[1]
  if (passage.id==='1C-DOC' && /не (?:провести|проводится)/.test(q) &&
      !cues[passage.id].some(rule=>rule.test(q)) && !q.includes('?')) return 'article'
  const hits = cues[passage.id].flatMap((rule,i)=>rule.test(q) ? [i] : [])
  if (hits.length > 1) return 'article'
  if (!hits.length) return 'uncertain'
  return sentences[hits[0]]
}

const {createModel}=require('./model.cjs')
function hybrid(adapter) {
  const model=createModel(adapter)
  return async (question, passage) => {
    const match = rank(question, passage)
    if (match === 'none') return {outcome:'no_match'}
    if (match === 'article') return {...passage,outcome:'ambiguous'}
    if (match === 'uncertain') {
      const proposed = await model(question, passage)
      return proposed === null ? null : {...proposed,outcome:'model_quote'}
    }
    return {id:passage.id, quote:match, outcome:'rule_quote'}
  }
}
module.exports = {hybrid,rank}
