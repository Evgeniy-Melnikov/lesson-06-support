// Исправляем только текст для поиска. В заявку записывается исходный вопрос.
function normalizeQuery(text) {
  return text.toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ')
    .replace(/1\s*[cс](?![а-яa-z])/g,'1с')
    .replace(/принтр/g,'принтер').replace(/подклча/g,'подключа')
    .replace(/провдит/g,'проводит').replace(/обнавл/g,'обновл')
    .replace(/счот/g,'счет').replace(/мфу/g,'принтер')
}

function unrelated(q) {
  return /матч|забил.{0,12}гол|футбол|спектакл|театрал|гардероб|лун[аы]|получ.{0,15}паспорт|в какой стране|страна производ|сколько лет компании/.test(q)
}

// Требуем самостоятельные темы по обе стороны разделителя.
// Упоминание 1С само по себе не означает проблему с запуском.
const topics = [
  ['IT-VPN',/vpn|впн/,'Проблема с VPN'],
  ['IT-PRINT',/принтер|не печата/,'Проблема с принтером'],
  ['IT-ACCESS',/папк/,'Доступ к общей папке'],
  ['launch',/1с.{0,18}(?:не запуска|не открыв)|(?:не запуска|не открыв).{0,18}1с/,'Не запускается 1С'],
  ['1C-MONTH',/закры.{0,18}месяц|себестоим/,'Закрытие месяца'],
  ['1C-DOC',/провести|проводит|реализац/,'Проведение документа'],
  ['1C-UPDATE',/обновл|обновить|релиз/,'Обновление 1С'],
  ['ACC-ACT',/(?:^|[^а-я])акт(?:а|ы|ов|у)?(?![а-я])/,'Копия акта'],
  ['ACC-PAYMENT',/платеж|сверк|оплатил/,'Сверка платежа'],
  ['ACC-INVOICE',/(?:^|[^а-я])счет(?!чик)/,'Счёт на оплату']
]
function splitTopics(q,launch) {
  const parts=q.split(/[,;!?]|\.\s+|\s+(?:и|а еще|еще|заодно|также|плюс)\s+/)
  if(parts.length<2)return []
  const found=new Map()
  for(const part of parts){
    const topic=topics.find(([,pattern])=>pattern.test(part))
    if(!topic)continue
    const [code,,label]=topic
    found.set(code,code==='launch'?launch:{code,label})
  }
  // Это связанные детали одного обращения.
  if(found.has('1C-MONTH'))found.delete('1C-UPDATE')
  if(found.has('ACC-PAYMENT')&&!/выстав|новый счет/.test(q))found.delete('ACC-INVOICE')
  if(found.has('IT-VPN')&&found.has('IT-ACCESS')&&/через (?:vpn|впн)/.test(q))found.delete('IT-VPN')
  return [...found.values()]
}
module.exports={normalizeQuery,unrelated,splitTopics}
