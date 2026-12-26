(() => {
const LOG_KEY = 'nianyao-wechat-demo-log-v1';
let warnedSaveFailure = false;
const TYPE_NAMES = {
  due: '到点提醒',
  taken: '已吃回执',
  missed: '未吃提醒',
  stock_low: '低药量提醒',
  out_of_stock: '药量用完提醒'
};

function list() {
  try {
    const events = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
    return Array.isArray(events) ? events : [];
  } catch {
    return [];
  }
}

function send(type, payload, dedupeKey = '') {
  const events = list();
  if (dedupeKey) {
    const existing = events.find(event => event.dedupeKey === dedupeKey);
    if (existing) return Promise.resolve({ code: 0, demo: true, saved: true, duplicated: true, data: existing });
  }
  const event = {
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    type,
    title: TYPE_NAMES[type] || '子女提醒',
    recipient: '女儿（演示）',
    payload,
    dedupeKey,
    receivedAt: new Date().toISOString(),
    status: 'demo_received'
  };
  const updated = [event, ...events].slice(0, 12);
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(updated));
  } catch {
    const result = { code: 1, demo: true, saved: false, message: '本机演示通知未保存，不影响服药记录与大屏提醒。' };
    if (!warnedSaveFailure) {
      warnedSaveFailure = true;
      window.dispatchEvent(new CustomEvent('wechat-demo:error', { detail: result }));
    }
    return Promise.resolve(result);
  }
  window.dispatchEvent(new CustomEvent('wechat-demo:change'));
  return Promise.resolve({ code: 0, demo: true, saved: true, message: '演示接口已接收，未发送微信', data: event });
}

function medicationPayload(item) {
  return {
    slot: item.slot,
    slotName: item.name,
    scheduledTime: item.time,
    medications: item.drugs.map(drug => ({ id: drug.id, name: drug.name, dose: drug.dose, note: drug.shortNote }))
  };
}

function sendDoseDue(item, dateKey, force = false) {
  return send('due', { ...medicationPayload(item), status: 'due' }, force ? '' : `${dateKey}:${item.slot}:due`);
}

function sendTaken(item, takenAt, dateKey) {
  return send('taken', { ...medicationPayload(item), status: 'taken', takenAt }, `${dateKey}:${item.slot}:taken:${item.drugs.map(drug => drug.id).sort().join(',')}:${takenAt}`);
}

function sendMissed(item, dateKey) {
  return send('missed', { ...medicationPayload(item), status: 'missed', message: '超过 30 分钟仍未收到已吃回执' }, `${dateKey}:${item.slot}:missed`);
}

function sendStockEvents(events, dateKey) {
  events.forEach(event => {
    send(event.type, {
      medicationId: event.drug.id,
      medicationName: event.drug.name,
      remaining: event.remaining,
      threshold: event.threshold,
      unit: window.NianYao.stockUnit(event.drug),
      status: event.type
    }, `${dateKey}:${event.drug.id}:${event.type}`);
  });
}

window.NianYaoWeChatDemo = { LOG_KEY, send, list, sendDoseDue, sendTaken, sendMissed, sendStockEvents };
})();
