// Контракт серверного адаптера: проверяемая цитата, null или типизированная ошибка.
// Адрес и имя модели задаёт сервер, клиент не может их переопределить.
const failures = {
  busy: [503, 'Модель занята другим обращением. Повторите поиск позже или подготовьте заявку.'],
  unavailable: [503, 'Сервис ИИ недоступен. Повторите поиск позже или подготовьте заявку.'],
  timeout: [504, 'Модель не успела ответить. Повторите поиск или подготовьте заявку.'],
  invalid: [502, 'Не удалось подтвердить цитату. Ответ скрыт. Можно подготовить заявку.']
}

class ModelFailure extends Error {
  constructor(kind) {
    const [status,message] = failures[kind]
    super(message)
    this.kind = kind
    this.status = status
  }
}

function createModel(adapter) {
  if(typeof adapter !== 'function') throw new TypeError('Нужен серверный адаптер модели')
  return async (question, passage) => {
    const result = await adapter(question, {...passage})
    if(result === null) return null
    if(result?.id !== passage.id || typeof result.quote !== 'string' ||
       !passage.quote.split(/(?<=[.!?])\s+/).includes(result.quote))
      throw new ModelFailure('invalid')
    return {id:passage.id,quote:result.quote}
  }
}
module.exports={ModelFailure,createModel}
