// Варианты задаёт сервер. Браузер возвращает только код выбранного ответа.
function clarify(question) {
  const q = question.toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ')
  const other = {code:'other', label:'Другая проблема', details:'Опишите, что хотели сделать и на каком шаге возникла проблема.'}
  const launch = {code:'launch', label:'Не запускается 1С', recipient:1,
    details:'Какая база 1С не открывается? Что появляется на экране при запуске?'}
  const prompt = (title, ...options) => ({title, options:[...options,other]})
  if (/vpn|впн|папк|принтер|печат|сверк|платеж|счет|закры.{0,18}месяц|обнов|провести|проводит|реализац|релиз|(?:^| )акт(?:а|ы|ов)?(?: |$|[?.])/.test(q)) return null
  if (/1[сc]/.test(q)) {
    if (/не запуска|не открыв|не могу (?:войти|зайти)/.test(q)) return {direct:launch}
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
  if (/(из дома|на дому|удаленк|удаленно|удаленный доступ|не могу (?:войти|зайти|подключиться))/.test(q)
      && /не могу|не работа|нет доступа|не получа|не уда|помог|проблем|не заходит|не подключ/.test(q))
    return prompt('С чем возникла проблема?',
      {code:'IT-VPN',label:'Не подключается VPN'},launch,
      {code:'IT-ACCESS',label:'Нет доступа к общей папке'})
  return null
}
module.exports={clarify}
