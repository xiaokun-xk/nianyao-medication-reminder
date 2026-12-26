(() => {
const DRUGS = [
  {
    id: 'metformin',
    name: '二甲双胍',
    spec: '盐酸二甲双胍片 · 0.5g',
    category: '血糖用药',
    use: '帮助 2 型糖尿病成人控制血糖。',
    dose: '一次 1 片',
    doseDetail: '一天 2 次，早饭和晚饭时随餐吃。',
    slots: ['morning', 'evening'],
    shortNote: '随餐吃',
    notes: [
      { title: '跟着饭吃', text: '在吃饭中途或刚吃完时吃，能少刺激肠胃。' },
      { title: '拉肚子别硬扛', text: '一直呕吐、腹泻或喝不下水时，尽快联系医生。' },
      { title: '检查前主动说', text: '做增强 CT、手术之前，告诉医生正在吃这个药。' }
    ],
    stop: ['反复呕吐、腹泻，几乎喝不下水', '呼吸又深又快、特别乏力、肌肉酸痛或意识不清', '皮疹、脸唇肿胀或呼吸困难'],
    original: [
      { tag: '适应症', text: '用于单纯饮食控制及体育锻炼治疗无效的 2 型糖尿病，特别是肥胖的 2 型糖尿病。' },
      { tag: '用法用量', text: '口服，随餐服用。一次 0.5g，一日 2 次，或遵医嘱。应整片吞服。' },
      { tag: '注意事项', text: '接受血管内注射碘化造影剂者，检查前或检查时必须暂停服用。脱水、严重感染或手术等情况下应由医生评估。' },
      { tag: '不良反应', text: '常见恶心、呕吐、腹泻、腹痛和食欲不振；罕见乳酸性酸中毒，可表现为乏力、肌肉酸痛、呼吸困难及意识障碍。' }
    ]
  },
  {
    id: 'amlodipine',
    name: '氨氯地平',
    spec: '苯磺酸氨氯地平片 · 5mg',
    category: '血压用药',
    use: '帮助控制高血压，也用于部分心绞痛的治疗。',
    dose: '一次 1 片',
    doseDetail: '一天 1 次，每天早上固定时间吃。',
    slots: ['morning'],
    shortNote: '按医嘱固定时间吃',
    notes: [
      { title: '每天固定时间', text: '每天差不多同一个钟点吃，不容易漏。' },
      { title: '起身慢一点', text: '刚起床或久坐后先坐稳，再慢慢站起来。' },
      { title: '漏吃别补双倍', text: '想起来时已接近下一顿，就跳过这一次，不要一次吃两片。' }
    ],
    stop: ['晕倒，或头晕得非常厉害', '脚踝或双腿突然明显肿胀', '胸痛比以前更频繁、更严重'],
    original: [
      { tag: '适应症', text: '用于高血压的治疗，可单独应用或与其他抗高血压药联合应用；也用于慢性稳定性心绞痛的对症治疗。' },
      { tag: '用法用量', text: '口服，治疗高血压的常用剂量为一次 5mg，一日 1 次。服药时间应相对固定，或遵医嘱。' },
      { tag: '注意事项', text: '症状性低血压可能发生，特别是伴有严重主动脉瓣狭窄时。用药期间应观察头晕、晕厥及水肿。' },
      { tag: '不良反应', text: '常见水肿、头晕、潮红和心悸。极少数患者在开始用药或增加剂量后可能出现心绞痛加重。' }
    ]
  },
  {
    id: 'atorvastatin',
    name: '阿托伐他汀',
    spec: '阿托伐他汀钙片 · 20mg',
    category: '血脂用药',
    use: '帮助降低胆固醇，减少动脉里的脂质沉积。',
    dose: '一次 1 片',
    doseDetail: '一天 1 次，固定在睡前吃。',
    slots: ['bedtime'],
    shortNote: '按医嘱固定时间吃',
    notes: [
      { title: '按医嘱固定时间', text: '按医生交代的时间吃，忘了也不要第二天吃双倍。' },
      { title: '留意肌肉酸痛', text: '出现说不清的肌肉疼痛、没力气，要告诉医生。' },
      { title: '西柚汁先问药师', text: '喝西柚汁、吃新的抗生素或抗真菌药前，先问医生或药师。' }
    ],
    stop: ['肌肉疼痛或无力，同时发烧、很不舒服', '尿色变深像浓茶，或皮肤、眼白发黄', '皮疹、脸唇肿胀或呼吸困难'],
    original: [
      { tag: '适应症', text: '用于原发性高胆固醇血症及混合型高脂血症，降低总胆固醇、低密度脂蛋白胆固醇和载脂蛋白 B。' },
      { tag: '用法用量', text: '口服，常用剂量为一次 20mg，一日 1 次。可在一天内固定时间服用，本示例按医生交代排在睡前。' },
      { tag: '注意事项', text: '出现无法解释的肌肉疼痛、压痛或无力，尤其伴有不适或发热时，应及时报告。大量摄入西柚汁可增加药物暴露。' },
      { tag: '不良反应', text: '可见肌痛、关节痛、鼻咽炎及消化不良；严重肌肉损伤和肝功能异常较少见。' }
    ]
  },
  {
    id: 'acarbose',
    name: '阿卡波糖',
    spec: '阿卡波糖片 · 50mg',
    category: '血糖用药',
    use: '延缓饭后的糖分吸收，帮助控制餐后血糖。',
    dose: '一次 1 片',
    doseDetail: '一天 3 次，三餐各自第一口饭时嚼碎吃。',
    slots: ['morning', 'noon', 'evening'],
    shortNote: '第一口饭嚼',
    notes: [
      { title: '跟着第一口饭', text: '和第一口主食一起嚼碎吃，不是饭前提前吃。' },
      { title: '胀气先告诉医生', text: '开始吃时可能放屁多、肚子胀，持续不舒服就问医生。' },
      { title: '低血糖用葡萄糖', text: '与其他降糖药合用时若发生低血糖，按医生交代的用葡萄糖，不要靠白糖水。' }
    ],
    stop: ['肚子持续剧烈疼痛或明显膨胀', '皮肤、眼白发黄，或尿色像浓茶', '皮疹、脸唇肿胀或呼吸困难'],
    original: [
      { tag: '适应症', text: '配合饮食控制，用于 2 型糖尿病；与磺脲类或胰岛素合用时可改善血糖控制。' },
      { tag: '用法用量', text: '用餐前即刻整片吞服或与前几口食物一起咀嚼服用。一次 50mg，一日 3 次，或遵医嘱。' },
      { tag: '注意事项', text: '与磺脲类或胰岛素合用引起低血糖时，应使用葡萄糖纠正，不宜使用蔗糖。有明显消化和吸收障碍者应由医生评估。' },
      { tag: '不良反应', text: '常见胃肠胀气、肠鸣、腹泻和腹痛；偶见肝酶升高，个别患者出现黄疸或严重胃肠反应。' }
    ]
  },
  {
    id: 'clopidogrel',
    name: '氯吡格雷',
    spec: '硫酸氢氯吡格雷片 · 75mg',
    category: '抗血小板用药',
    use: '让血小板不那么容易聚在一起，帮助预防血栓。',
    dose: '一次 1 片',
    doseDetail: '一天 1 次，每天早上固定时间吃。',
    slots: ['morning'],
    shortNote: '按医嘱固定时间吃',
    notes: [
      { title: '别自己停药', text: '放支架后尤其重要，停不停、停多久都由开药医生决定。' },
      { title: '留意小伤口', text: '刷牙出血、鼻子出血或瘀斑变多，要告诉医生。' },
      { title: '拔牙手术先说明', text: '拔牙、胃镜或手术前，主动告诉医生正在吃这个药。' }
    ],
    stop: ['呕血、拉黑色柏油样大便或血尿', '伤口按压后仍一直流血', '突然出现大片紫斑，伴发热、意识异常或明显乏力'],
    original: [
      { tag: '适应症', text: '用于近期心肌梗死、缺血性卒中或确诊外周动脉性疾病患者，预防动脉粥样硬化血栓形成事件。' },
      { tag: '用法用量', text: '口服，一次 75mg，一日 1 次，可与食物同服或不同服。不得自行中断治疗，具体疗程遵医嘱。' },
      { tag: '注意事项', text: '治疗期间可能增加出血风险。拟行手术或牙科操作前，应由医生评估是否需要暂停；不得擅自停用。' },
      { tag: '不良反应', text: '常见鼻出血、胃肠道出血、瘀伤和注射部位出血；罕见血栓性血小板减少性紫癜及严重过敏反应。' }
    ]
  },
  {
    id: 'calcium',
    name: '碳酸钙 D3',
    spec: '碳酸钙 D3 片 · 600mg',
    category: '钙补充剂',
    use: '补充钙和维生素 D3，帮助维持骨骼健康。',
    dose: '一次 1 片',
    doseDetail: '一天 1 次，早饭时随餐吃。',
    slots: ['morning'],
    shortNote: '随餐吃',
    notes: [
      { title: '随饭一起吃', text: '吃饭时或刚吃完吃，并按药盒说明整片吞服或嚼服。' },
      { title: '别和别的药挤一起', text: '还在吃甲状腺素、铁剂或某些抗生素时，先问药师要错开多久。' },
      { title: '不用额外加量', text: '钙片、复合维生素可能成分重复，加一种之前先核对。' }
    ],
    stop: ['严重便秘、持续肚子痛', '特别口渴、尿明显增多、恶心呕吐或意识模糊', '皮疹、脸唇肿胀或呼吸困难'],
    original: [
      { tag: '适应症', text: '用于妊娠和哺乳期妇女、更年期妇女、老年人等的钙补充，并帮助防治骨质疏松症。' },
      { tag: '用法用量', text: '口服，一次 1 片，一日 1 次，随餐服用，或遵医嘱。具体服用方式按所购剂型说明。' },
      { tag: '注意事项', text: '与洋地黄类、四环素类、喹诺酮类、铁剂或左甲状腺素等合用时可能发生相互作用，应咨询医师或药师。' },
      { tag: '不良反应', text: '可见嗳气、便秘、腹胀；长期大量服用或敏感人群可能出现高钙血症，表现为口渴、多尿、恶心及意识改变。' }
    ]
  },
  {
    id: 'aspirin',
    name: '阿司匹林',
    spec: '阿司匹林肠溶片 · 100mg',
    category: '抗血小板用药',
    use: '让血小板不那么容易聚在一起，按医嘱帮助预防血栓。',
    dose: '一次 1 片',
    doseDetail: '一天 1 次，早饭后按医生交代吃，整片吞，不嚼碎。',
    slots: ['morning'],
    shortNote: '整片吞，餐时安排按医嘱',
    notes: [
      { title: '肠溶片别嚼碎', text: '用温水整片吞下，不掰开、不磨粉。' },
      { title: '留意出血', text: '牙龈、鼻子经常出血，或身上瘀斑变多，要告诉医生。' },
      { title: '别和止痛药叠着吃', text: '布洛芬等止痛药可能相互影响，合用前先问医生或药师。' }
    ],
    stop: ['呕血、拉黑色柏油样大便或血尿', '伤口按压后仍一直流血', '皮疹、脸唇肿胀、喘鸣或呼吸困难'],
    original: [
      { tag: '适应症', text: '按医嘱用于降低急性心肌梗死疑似患者的发病风险，预防心肌梗死复发及脑卒中复发等血栓相关事件。' },
      { tag: '用法用量', text: '口服，肠溶片应整片吞服，不可嚼碎或掰开。一次 100mg，一日 1 次，具体服药时间及疗程遵医嘱。' },
      { tag: '注意事项', text: '与布洛芬等非甾体抗炎药合用可能增加胃肠道出血风险，并可能干扰低剂量阿司匹林的抗血小板作用。' },
      { tag: '不良反应', text: '常见消化不良、胃肠道不适和出血倾向；严重胃肠道出血、支气管痉挛及过敏反应较少见。' }
    ]
  },
  {
    id: 'ibuprofen',
    name: '布洛芬',
    spec: '布洛芬缓释胶囊 · 0.3g',
    category: '止痛退烧药',
    use: '帮助缓解疼痛和退烧，缓释胶囊要整粒吞。',
    dose: '一次 1 粒',
    doseDetail: '一天 2 次，早、晚饭后吃，整粒吞，不打开。',
    slots: ['morning', 'evening'],
    shortNote: '饭后整粒吞',
    notes: [
      { title: '不长期连着用', text: '止痛或退烧仍不见好，不要自己加量或延长天数，去问医生。' },
      { title: '别和其他止痛药叠加', text: '感冒药里可能也有同类成分，吃之前把药盒给药师核对。' },
      { title: '喝不下水要留意', text: '呕吐、腹泻、进食差或脱水时，先别自行吃，尽快问医生。' }
    ],
    stop: ['呕血、拉黑色柏油样大便或胃部剧烈疼痛', '胸痛、突然气短、一侧肢体无力或说话不清', '尿量明显减少、双腿突然水肿，或出现呼吸困难'],
    original: [
      { tag: '适应症', text: '用于缓解轻至中度疼痛，如头痛、关节痛、偏头痛、牙痛、肌肉痛、神经痛、痛经，也用于普通感冒或流行性感冒引起的发热。' },
      { tag: '用法用量', text: '口服，成人一次 0.3g，一日 2 次，餐后服用。缓释胶囊应整粒吞服，不得打开、咀嚼或溶解。' },
      { tag: '注意事项', text: '避免与其他非甾体抗炎药合用。脱水、肾功能不全、心血管疾病或正在服用阿司匹林者，使用前应咨询医师或药师。' },
      { tag: '不良反应', text: '可见恶心、胃部不适、头晕和水肿；严重胃肠道出血、心肌梗死、卒中、肾损伤及过敏反应较少见。' }
    ]
  }
];

const CONFLICTS = [
  {
    pair: ['aspirin', 'ibuprofen'],
    level: 'high',
    title: '阿司匹林和布洛芬，先别自行放在同一顿吃',
    why: '布洛芬会影响阿司匹林保护心脏的作用，两种药叠在一起还会增加胃肠道出血风险。',
    risk: '可能出现胃痛、黑便、呕血等出血问题，也可能让阿司匹林该起的作用打折。',
    action: '你可以这样处理：今天带上两盒药，问开药医生或药师是否确有需要同时用、时间怎么安排。出现黑便或呕血，立即去医院。'
  },
  {
    pair: ['ibuprofen', 'metformin'],
    level: 'caution',
    title: '布洛芬和二甲双胍一起吃，要留意肾脏负担',
    why: '布洛芬在脱水、进食差或肾功能不好时，可能增加肾脏负担；二甲双胍在这种情况下也需要医生重新评估。',
    risk: '可能出现尿量明显减少、腿肿、特别乏力等异常，不能硬扛。',
    action: '你可以这样处理：如果正在呕吐、腹泻、发烧或喝不下水，先别自行吃布洛芬，当天联系医生；同时按医生交代处理二甲双胍，不要自己改量。'
  }
];

const SLOT_ORDER = ['morning', 'noon', 'evening', 'bedtime'];
const SLOT_META = {
  morning: { name: '早上', defaultTime: '07:00', hint: '服法请看每盒药的说明' },
  noon: { name: '中午', defaultTime: '12:00', hint: '服法请看每盒药的说明' },
  evening: { name: '晚上', defaultTime: '18:00', hint: '服法请看每盒药的说明' },
  bedtime: { name: '睡前', defaultTime: '22:00', hint: '服法请看每盒药的说明' }
};

const STORAGE_KEY = 'nianyao-state-v1';
const DEFAULT_STATE = {
  meds: [],
  customDrugs: {},
  photos: {},
  recordings: {},
  fontSize: 'large',
  times: { morning: '07:00', noon: '12:00', evening: '18:00', bedtime: '22:00' },
  extraTimes: {},
  medicationTimes: {},
  stock: {},
  taken: {}
};

function getAllDrugs(state = loadState()) {
  return [...DRUGS, ...Object.values(state.customDrugs || {})];
}

function getDrug(id, state) {
  const preset = DRUGS.find(drug => drug.id === id);
  if (preset) return preset;
  return (state || loadState()).customDrugs?.[id];
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    const state = {
      ...structuredClone(DEFAULT_STATE),
      ...saved,
      customDrugs: saved.customDrugs || {},
      times: { ...DEFAULT_STATE.times, ...(saved.times || {}) },
      taken: saved.taken || {},
      photos: saved.photos || {},
      recordings: saved.recordings || {},
      extraTimes: saved.extraTimes || {},
      medicationTimes: saved.medicationTimes || {},
      stock: saved.stock || {},
      meds: []
    };
    state.meds = Array.isArray(saved.meds) ? saved.meds.filter(id => getDrug(id, state)) : [];
    migrateTaken(state);
    return state;
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

function migrateTaken(state) {
  const schedule = getSchedule(state);
  Object.values(state.taken).forEach(records => {
    Object.entries(records || {}).forEach(([slot, record]) => {
      if (typeof record !== 'string') return;
      const item = schedule.find(entry => entry.slot === slot);
      records[slot] = { at: record, drugIds: (item ? item.drugs : DRUGS.filter(drug => state.meds.includes(drug.id))).filter(drug => !drug.custom).map(drug => drug.id) };
    });
  });
  Object.values(state.customDrugs).forEach(drug => {
    if (drug.timeIds) return;
    drug.timeIds = {};
    (state.extraTimes[drug.id] || []).forEach(time => {
      const key = `dose-${drug.id}-${time.replace(':', '')}`;
      drug.timeIds[time] = key;
      const oldSlot = SLOT_ORDER.find(slot => state.times[slot] === time) || `custom-${time.replace(':', '')}`;
      Object.values(state.taken).forEach(records => {
        const record = records[oldSlot];
        if (!records[key] && record?.drugIds?.includes(drug.id)) {
          const at = getTakenAt(record, drug.id);
          records[key] = { at, drugIds: [drug.id], atByDrug: { [drug.id]: at } };
        }
      });
    });
  });
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  window.dispatchEvent(new CustomEvent('nianyao:change', { detail: state }));
}

function updateState(updater) {
  const state = loadState();
  updater(state);
  saveState(state);
  return state;
}

function getSchedule(state = loadState()) {
  const items = SLOT_ORDER.map(slot => ({
    slot,
    ...SLOT_META[slot],
    time: state.times[slot],
    drugs: state.meds.map(id => getDrug(id, state)).filter(drug => drug && drug.slots.includes(slot) && !state.medicationTimes?.[drug.id])
  }));
  state.meds.forEach(id => {
    const drug = getDrug(id, state);
    if (!drug.custom && state.medicationTimes?.[id]) return;
    (state.extraTimes[id] || []).forEach(time => {
      if (!drug || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return;
      if (drug.custom) {
        items.push({ slot: drug.timeIds?.[time] || `dose-${drug.id}-${time.replace(':', '')}`, name: '自定义', hint: '家人按医嘱设置', time, drugs: [drug] });
        return;
      }
      let item = items.find(entry => entry.time === time);
      if (!item) {
        item = { slot: `custom-${time.replace(':', '')}`, name: '加次', hint: '医生交代的时间', time, drugs: [] };
        items.push(item);
      }
      if (!item.drugs.includes(drug)) item.drugs.push(drug);
    });
  });
  state.meds.forEach(id => {
    const drug = getDrug(id, state);
    if (drug.custom) return;
    (state.medicationTimes?.[id] || []).forEach(({ slot, time }) => {
      items.push({ slot, time, name: '单独设置', hint: '家人按医嘱设置', drugs: [drug] });
    });
  });
  return items.filter(item => item.drugs.length).sort((a, b) => minutesOf(a.time) - minutesOf(b.time));
}

function getDoseDetail(drug, state = loadState()) {
  if (!state.meds.includes(drug.id)) return drug.doseDetail;
  const times = getSchedule(state).filter(item => item.drugs.some(med => med.id === drug.id)).map(item => item.time);
  return `每天 ${times.length} 次，提醒时间：${times.join('、')}。${drug.custom ? '具体服法以家人录入的医嘱为准。' : `${drug.shortNote}。预置药为演示，实际服法请核对医嘱。`}`;
}

function getConflicts(state = loadState()) {
  return CONFLICTS.filter(conflict => conflict.pair.every(id => state.meds.includes(id)));
}

function todayKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function minutesOf(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function totalDoses(state = loadState()) {
  return state.meds.map(id => getDrug(id, state)).filter(Boolean).reduce((sum, drug) => {
    const doses = !drug.custom && state.medicationTimes?.[drug.id];
    return sum + (doses ? doses.length : drug.slots.length + (state.extraTimes[drug.id] || []).length);
  }, 0);
}

function stockUnit(drug) {
  return drug.custom ? drug.unit : drug.dose.includes('粒') ? '粒' : '片';
}

function getTakenAt(record, drugId) {
  if (typeof record === 'string') return record;
  if (drugId && !isDrugTaken(record, drugId)) return '';
  return (drugId && record?.atByDrug?.[drugId]) || record?.at || '';
}

function isDrugTaken(record, drugId) {
  if (!record) return false;
  if (typeof record === 'string') return true;
  return Array.isArray(record.drugIds) && record.drugIds.includes(drugId);
}

function isSlotComplete(item, record) {
  return item.drugs.length > 0 && item.drugs.every(drug => isDrugTaken(record, drug.id));
}

function roundAmount(value) {
  return Math.round(value * 10000) / 10000;
}

function recordTaken(state, slot, date = new Date()) {
  const today = todayKey(date);
  state.taken[today] = state.taken[today] || {};
  const item = getSchedule(state).find(entry => entry.slot === slot);
  const empty = { stockEvents: [], takenDrugs: [] };
  if (!item) return empty;
  const existing = state.taken[today][slot];
  const previousIds = existing && typeof existing === 'object' && Array.isArray(existing.drugIds)
    ? existing.drugIds
    : existing ? item.drugs.map(drug => drug.id) : [];
  const takenDrugs = item.drugs.filter(drug => !previousIds.includes(drug.id));
  if (!takenDrugs.length) return empty;
  const at = date.toISOString();
  const atByDrug = Object.fromEntries(previousIds.map(id => [id, getTakenAt(existing, id)]));
  takenDrugs.forEach(drug => { atByDrug[drug.id] = at; });
  state.taken[today][slot] = {
    at,
    drugIds: [...new Set([...previousIds, ...takenDrugs.map(drug => drug.id)])],
    atByDrug
  };
  const stockEvents = [];
  takenDrugs.forEach(drug => {
    const stock = state.stock[drug.id];
    if (!stock || stock.remaining === null || stock.remaining === undefined || stock.remaining === '') return;
    const previous = Number(stock.remaining);
    const amount = drug.custom ? Number(drug.doseAmount) : 1;
    if (!Number.isFinite(previous) || !Number.isFinite(amount) || amount <= 0) return;
    const remaining = Math.max(0, roundAmount(previous - amount));
    const threshold = Number(stock.threshold ?? 5);
    stock.remaining = remaining;
    if (previous > 0 && remaining === 0) stockEvents.push({ type: 'out_of_stock', drug, previous, remaining, threshold });
    else if (previous > threshold && remaining <= threshold) stockEvents.push({ type: 'stock_low', drug, previous, remaining, threshold });
  });
  const dates = Object.keys(state.taken).sort().slice(-14);
  state.taken = Object.fromEntries(dates.map(day => [day, state.taken[day]]));
  return { stockEvents, takenDrugs };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}

window.NianYao = {
  DRUGS,
  CONFLICTS,
  SLOT_ORDER,
  SLOT_META,
  loadState,
  saveState,
  updateState,
  getAllDrugs,
  getDrug,
  getDoseDetail,
  getSchedule,
  getConflicts,
  todayKey,
  minutesOf,
  totalDoses,
  stockUnit,
  getTakenAt,
  isDrugTaken,
  isSlotComplete,
  recordTaken,
  escapeHtml
};
})();
