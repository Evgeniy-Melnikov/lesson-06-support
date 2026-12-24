function makeTicket(input,index,fallbackRole){
  const article = data[index];
  const text = norm(input);
  let question = article ? article[4] : 'Какой результат нужен? Что уже пробовали? Когда нужен ответ?';
  if (index === 0 && /весь отдел|всего отдела|у всех|все сотрудники|всем отделом|только у меня/.test(text)) {
    question = 'Когда доступ работал в последний раз? Какой текст ошибки появляется при подключении?';
  }
  return {
    original: input,
    recipient: article ? group(index) : fallbackRole,
    question,
    urgent: /сроч|завтра|весь отдел/.test(text.replace(/не\s*сроч\S*/g,''))
  };
}

function formatTicket({number, topic, recipient, priority, description, answer, question, plan}) {
  const sections = [
    number + ' · ' + topic,
    'Получатель: ' + recipient + '\nПриоритет: ' + priority,
    'Обращение\n' + (description.trim() ? description : 'Описание не указано')
  ]
  if (answer && answer !== question) sections.push('Подсказка\n' + answer)
  sections.push('Что уточнить\n' + question)
  sections.push('Исполнитель, срок и дополнения\n' +
    (plan.trim() ? plan : 'Исполнитель и срок не согласованы'))
  return sections.join('\n\n').replace(/\r\n?/g, '\n')
}

// Значения разных направлений не подменяют друг друга.
const ticketFields = [
  [['service','Затронутый сервис','Какой сервис не работает?'],
   ['scope','Масштаб сбоя','Кого затронул сбой?']],
  [['configuration','Конфигурация 1С','В какой конфигурации 1С вы работаете?'],
   ['result','Текст ошибки или ожидаемый результат','Какой текст ошибки вы видите или какого результата ожидаете?']],
  [['document','Вид документа','Какой вид документа нужен?'],
   ['period','Период','За какой период нужны сведения?']]
]

function ticketReadiness({description, role, fields = {}, confirmed = false}) {
  const relevant = Number.isInteger(role) ? ticketFields[role] : undefined
  const items = [
    ['Описание', description, 'Что произошло?'],
    ['Получатель', relevant && roles[role], 'Кому адресовать заявку?'],
    ...(relevant || []).map(([id,label,ask]) => [label,fields[id],ask])
  ]
  const filled = [], missing = [], questions = []
  for (const [label,value,ask] of items) {
    if (typeof value === 'string' && value.trim()) filled.push(label)
    else { missing.push(label); questions.push(ask) }
  }
  return {filled, missing, question:questions.join(' '),
    ready:missing.length === 0 && confirmed === true}
}
