// Варианты задаёт сервер. Браузер возвращает только код выбранного ответа.
const {normalizeQuery,unrelated,splitTopics}=require('./intent.cjs')
function clarify(question) {
  const q = normalizeQuery(question)
  if (unrelated(q)) return {unsupported:true}
  const other = {code:'other', label:'Другая проблема', details:'Опишите, что хотели сделать и на каком шаге возникла проблема.'}
  const launch = {code:'launch', label:'Не запускается 1С', recipient:1,
    details:'Какая база 1С не открывается? Что появляется на экране при запуске?'}
  const prompt = (title, ...options) => ({title, options:[...options,other]})
  const topics = splitTopics(question,launch)
  if (topics.length>1) return {...prompt('В обращении несколько тем. С какой начнём?',...topics),multiple:true}
  const vpn = {code:'IT-VPN',label:'Не подключается VPN'}
  const folder = {code:'IT-ACCESS',label:'Нет доступа к общей папке'}
  const desktop = {code:'desktop',label:'Зависает компьютер',recipient:0,
    details:'Когда началось зависание? Реагирует ли компьютер на клавиатуру и мышь?'}
  const incident = /не работа|не подключ|не открыв|не запуска|не печата|не могу|не может|не уда|завис|нет доступа|не вход|не заход/
  if (incident.test(q) && !/что провер|кому сообщ|что записа|как |где |кто |когда /.test(q)) {
    if (/vpn|впн/.test(q)) return {direct:vpn}
    if (/папк/.test(q)) return {direct:folder}
    if (/принтер/.test(q)) return {direct:{code:'IT-PRINT',label:'Не печатает принтер'}}
    if (/компьютер/.test(q) && /завис/.test(q) && !/1[сc]/.test(q)) return {direct:desktop}
  }
  if (/vpn|впн|папк|принтер|печат|сверк|платеж|счет|закры.{0,18}месяц|обнов|провести|проводит|реализац|релиз|(?:^| )акт(?:а|ы|ов)?(?: |$|[?.])/.test(q)) return null
  if (/1[сc]/.test(q)) {
    if (/не запуска|не открыв|не (?:могу|могут) (?:войти|зайти)|завис/.test(q)) return {direct:launch}
    if (/ошиб|не работа|проблем|помог|сбой/.test(q))
      return prompt('На каком этапе возникла проблема в 1С?',launch,
        {code:'1C-DOC',label:'Не проводится документ'},
        {code:'1C-MONTH',label:'Не закрывается месяц'},
        {code:'1C-UPDATE',label:'Возникла проблема с обновлением'})
    return null
  }
  if (/нужен бухгалтер|вопрос (?:к бухгалтеру|по бухгалтерии)|проблема с документами/.test(q))
    return prompt('Что нужно уточнить у бухгалтера?',
      {code:'ACC-ACT',label:'Нужна копия акта'},
      {code:'ACC-INVOICE',label:'Нужен счёт на оплату'},
      {code:'ACC-PAYMENT',label:'Нужно сверить платёж'})
  if (/все (?:опять )?(?:завис|повис|висит|сломал|тормоз|не работа)|ничего не (?:открыва|работа|запуска)|работать невозможно|не (?:могут|получается|удается) (?:войти|зайти|подключиться)|не пускает|не заходит|не входит/.test(q))
    return prompt('Что именно не работает?',desktop,launch,vpn,folder)
  if (/(из дома|на дому|удаленк|удаленно|удаленный доступ|не могу (?:войти|зайти|подключиться))/.test(q)
      && /не могу|не работа|нет доступа|не получа|не выходит|не уда|помог|проблем|не заходит|не подключ/.test(q))
    return prompt('С чем возникла проблема?',vpn,launch,folder)
  return null
}
const scopes = [
  {code:'one',label:'Только у меня'},
  {code:'some',label:'У нескольких сотрудников'},
  {code:'all',label:'У всего отдела или у всех'},
  {code:'unknown',label:'Пока не знаю'}
]

function scopeFor(question, option, requested) {
  if (!['IT-VPN','IT-ACCESS','IT-PRINT','launch','desktop'].includes(option.code)) {
    return requested === undefined ? {} : {invalid:true}
  }
  const q = question.toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ')
  const hints = [
    /у меня одного|у меня одной|только (?:у )?(?:меня|я)|на одном компьютере|у одного сотрудника/,
    /у двух|у нескольких|несколько (?:коллег|сотрудни)|у двоих|у троих|(?:девочки из бухгалтерии|коллеги) не могут/,
    /весь отдел|всего отдела|всем отделом|у всех|все сотрудники|вся бухгалтерия/
  ]
  const hits = scopes.filter((_,i)=>hints[i]?.test(q))
  if (hits.length===1 && !/не у всех|не только|ли у всех|или у всех|у всех ли|не знаю|не уверен/.test(q)) {
    return requested === undefined ? {value:hits[0], inferred:true} : {invalid:true}
  }
  if (requested === undefined) return {clarification:{
    stage:'scope', title:option.label+' · У кого возникла проблема?', options:scopes
  }}
  const value = scopes.find(s=>s.code===requested)
  return value ? {value} : {invalid:true}
}
module.exports={clarify,scopeFor}
