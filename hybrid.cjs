// Порядок шаблонов соответствует порядку предложений в статье.
// Однозначный признак выбирает цитату. При нескольких совпадениях сохраняем контекст.
const cues = {
  'IT-VPN': [/перв|провер|интернет/, /запис|фиксир|сведен|врем|текст ошиб/, /сообщ|уведом|кого|кому|весь отдел|всего отдела/],
  'IT-PRINT': [/провер|бумаг|выбра|молчит/, /пробн|тестов|одну страниц/],
  'IT-ACCESS': [/руковод|чтени|с кем/, /переда|кому направ/, /парол/],
  '1C-MONTH': [/перв|операци|протокол|где|найти/, /сохран/, /перепров/],
  '1C-UPDATE': [/переда|верс|расшир|программист/, /соглас|резерв|тестир|копи|испыт/],
  '1C-DOC': [/пол[еяй]|выдел/, /дат[ау]|реквиз/, /период|блокир/],
  'ACC-ACT': [/договор|указа/, /эдо|электрон|входящ/, /повтор|(?:^|[^а-я])кто(?![а-я])|заново/],
  'ACC-INVOICE': [/указа|данные|нужн/, /кто|подготов/, /реквиз|подтверд/],
  'ACC-PAYMENT': [/назначен|с чем|сверить/, /поиск|розыск|поручен|данные/, /выписк|загруз|прикреп/]
}
function rank(question, passage) {
  const q = question.toLowerCase().replaceAll('ё','е')
  if (/патент|скидк|тариф|изобр|в каком году|сколько стоит|цен[ау]|какой парол|кто создал/.test(q)) return 'none'
  const sentences = passage.quote.split(/(?<=[.!?])\s+/)
  if (passage.id==='IT-PRINT' && /пробн.{0,8}печат|тестов.{0,8}страниц/.test(q) && !/до (?:пробн|тестов)|перед (?:пробн|тестов)/.test(q)) return sentences[1]
  const hits = cues[passage.id].flatMap((rule,i)=>rule.test(q) ? [i] : [])
  if (hits.length > 1) return 'article'
  if (!hits.length) return 'uncertain'
  return sentences[hits[0]]
}

function hybrid(model) {
  return async (question, passage) => {
    const match = rank(question, passage)
    if (match === 'none') return null
    if (match === 'article') return passage
    if (match === 'uncertain') {
      const proposed = await model(question, passage)
      return proposed ?? passage
    }
    return {id:passage.id, quote:match}
  }
}
module.exports = {hybrid,rank}
