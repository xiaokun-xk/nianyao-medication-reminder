(() => {
const {
  DRUGS,
  loadState,
  updateState,
  getAllDrugs,
  getDrug,
  getDoseDetail,
  getSchedule,
  getConflicts,
  todayKey,
  totalDoses,
  stockUnit,
  getTakenAt,
  isDrugTaken,
  isSlotComplete,
  recordTaken,
  escapeHtml
} = window.NianYao;

const app = document.querySelector('#app');
const cameraInput = document.querySelector('#camera-input');
const photoModal = document.querySelector('#photo-modal');
let toastTimer;
let recognitionTimer;
let activeSpeechId = null;
let speechToken = 0;
let mediaRecorder = null;
let recordingStream = null;
let recordingChunks = [];
let recordingTimer = null;
let recordingDrugId = null;
let recordingSeconds = 0;
let recordingRequestToken = 0;
let audioPlayer = null;
let activeAudioId = null;
const MAX_RECORDING_SECONDS = 60;
const schedulePanels = new Set();
const medicationTimeDrafts = new Map();
const stockConflictMessage = '这项药量已在另一页更新，未保存的输入没有覆盖最新数据。请核对后重新填写。';
let rendering = false;
let renderedDay = todayKey();
let formReturnFocus = null;
let formInertElements = [];
let notificationWarning = '';

function icon(name, className = '') {
  return `<svg class="${className}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function currentRoute() {
  const route = location.hash.replace(/^#\/?/, '');
  if (route.startsWith('drug/')) {
    const id = route.split('/')[1];
    return getDrug(id) ? { name: 'drug', id } : { name: 'home' };
  }
  if (route === 'schedule') return { name: 'schedule' };
  if (route === 'manage') return { name: 'manage' };
  if (route.startsWith('manage/')) {
    const id = route.split('/')[1];
    return loadState().meds.includes(id) ? { name: 'manage', id } : { name: 'manage' };
  }
  return { name: 'home' };
}

function navigate(route) {
  const hash = route === 'home' ? '#/' : `#${route}`;
  if (location.hash === hash) render();
  else location.hash = hash;
}

function showToast(message) {
  const toast = document.querySelector('#toast');
  clearTimeout(toastTimer);
  toast.textContent = notificationWarning ? `${message} ${notificationWarning}` : message;
  notificationWarning = '';
  toast.classList.add('show');
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}

function drugSymbol() {
  return `<span class="drug-symbol">${icon('pill')}</span>`;
}

const medicinePicker = document.querySelector('#medicine-picker');
let detailBackRoute = null;
let openDetailManagement = false;

function renderPickerResults() {
  const query = document.querySelector('#medicine-picker-search').value.trim().toLowerCase();
  const matches = getAllDrugs(loadState()).filter(drug => `${drug.name}${drug.spec}${drug.category}`.toLowerCase().includes(query));
  document.querySelector('#medicine-picker-count').textContent = query ? `找到 ${matches.length} 种药` : '常见药与已录入药品';
  document.querySelector('#medicine-picker-results').innerHTML = matches.length ? matches.map(drugRow).join('') : '<div class="empty-search"><p>没有找到这盒药</p><p>换个药名试试，或在下方手动录入。</p></div>';
}

function openMedicinePicker() {
  stopSpeech();
  stopAudio();
  document.querySelector('#medicine-picker-search').value = '';
  renderPickerResults();
  medicinePicker.showModal();
  document.querySelector('#medicine-picker-search').focus();
}

const drugFormModal = document.querySelector('#drug-form-modal');
let drugFormDraft = null;

function openDrugForm(id = '') {
  medicinePicker.close();
  const state = loadState();
  const existing = id ? state.customDrugs[id] : null;
  if (id && !existing) {
    showToast('没有找到这盒自定义药品。');
    return;
  }
  closeDrugForm();
  formReturnFocus = document.activeElement;
  rememberMedicationTimeDraft();
  stopSpeech();
  stopAudio();
  stopRecording();
  drugFormDraft = {
    photo: state.photos[id] || null,
    recording: state.recordings[id] || null,
    photoChanged: false,
    recordingChanged: false,
    photoPending: false,
    recordingSession: null,
    photoStatus: state.photos[id] ? '已保存的药盒图片，可更换或移除。' : '选择药盒照片，不会自动识别药名或剂量。',
    recordingStatus: state.recordings[id] ? '已保存的家人录音，可以试听或重录。' : '最长 1 分钟，可以用方言说清怎么吃、什么时候吃。'
  };
  const form = document.querySelector('#drug-form');
  form.reset();
  document.querySelector('#drug-form-id').value = id;
  document.querySelector('#drug-form-title').textContent = existing ? '编辑家里的药' : '添加家里的药';
  document.querySelector('#drug-form-submit').textContent = existing ? '保存修改' : '保存并加入药单';
  document.querySelector('#drug-name').value = existing?.name || '';
  document.querySelector('#drug-spec').value = existing?.spec === '规格未填写' ? '' : existing?.spec || '';
  document.querySelector('#drug-amount').value = existing?.doseAmount ?? '';
  document.querySelector('#drug-unit').value = existing?.unit || '片';
  document.querySelector('#drug-note').value = existing?.note || '';
  document.querySelector('#drug-form-error').textContent = '';
  const list = document.querySelector('#drug-time-list');
  list.innerHTML = '';
  const times = existing ? state.extraTimes[id] || [] : [];
  (times.length ? times : ['']).forEach(time => addFormTimeRow(time, existing?.timeIds?.[time]));
  drugFormModal.hidden = false;
  formInertElements = [...document.body.children].filter(element => element !== drugFormModal && element instanceof HTMLElement && !element.inert);
  formInertElements.forEach(element => { element.inert = true; });
  renderFormMedia();
  document.body.style.overflow = 'hidden';
  document.querySelector('#drug-name').focus();
}

function closeDrugForm() {
  const draft = drugFormDraft;
  drugFormDraft = null;
  stopFormRecording(draft);
  const audio = document.querySelector('#drug-form-record-preview');
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  document.querySelector('#drug-form-photo-preview').removeAttribute('src');
  document.querySelector('#drug-form-photo-input').value = '';
  drugFormModal.hidden = true;
  formInertElements.forEach(element => { element.inert = false; });
  formInertElements = [];
  document.body.style.overflow = '';
  if (draft) {
    const trigger = formReturnFocus?.isConnected && formReturnFocus.getClientRects().length ? formReturnFocus : document.querySelector('#app [data-action="open-medicine-picker"], #app [data-action="edit-drug"], .main-nav [aria-current="page"]');
    trigger?.focus();
  }
  formReturnFocus = null;
}

function renderFormMedia() {
  const draft = drugFormDraft;
  if (!draft) return;
  const photo = document.querySelector('#drug-form-photo-preview');
  photo.hidden = !draft.photo;
  if (draft.photo) photo.src = draft.photo;
  else photo.removeAttribute('src');
  const choose = document.querySelector('[data-action="choose-form-photo"]');
  choose.disabled = draft.photoPending;
  choose.querySelector('span').textContent = draft.photoPending ? '正在处理图片…' : draft.photo ? '更换图片' : '添加图片';
  const removePhoto = document.querySelector('[data-action="remove-form-photo"]');
  removePhoto.hidden = !draft.photo;
  removePhoto.disabled = draft.photoPending;
  document.querySelector('#drug-form-photo-status').textContent = draft.photoStatus;
  const session = draft.recordingSession;
  const recording = session?.recorder?.state === 'recording';
  const button = document.querySelector('[data-action="record-form"]');
  button.disabled = !!session && !recording;
  button.classList.toggle('recording', recording);
  button.innerHTML = `${icon(recording ? 'stop' : 'mic')}<span>${recording ? '停止录音' : session ? '正在准备…' : draft.recording ? '重新录一句' : '录一句'}</span>`;
  const removeRecording = document.querySelector('[data-action="remove-form-recording"]');
  removeRecording.hidden = !draft.recording;
  removeRecording.disabled = !!session;
  document.querySelector('#drug-form-record-status').textContent = draft.recordingStatus;
  const audio = document.querySelector('#drug-form-record-preview');
  audio.hidden = !draft.recording || !!session;
  if (audio.getAttribute('src') !== (draft.recording?.data || null)) {
    audio.pause();
    if (draft.recording) audio.src = draft.recording.data;
    else audio.removeAttribute('src');
    audio.load();
  }
  document.querySelector('#drug-form-submit').disabled = draft.photoPending || !!session;
}

async function selectFormPhoto(file) {
  const draft = drugFormDraft;
  if (!draft || !file || draft.photoPending) return;
  if (file.type && !file.type.startsWith('image/')) {
    draft.photoStatus = '请选择图片文件，原图片没有改变。';
    renderFormMedia();
    return;
  }
  draft.photoPending = true;
  draft.photoStatus = '正在处理图片，请稍等…';
  renderFormMedia();
  try {
    const photo = await compressPhoto(file);
    if (drugFormDraft !== draft) return;
    draft.photo = photo;
    draft.photoChanged = true;
    draft.photoStatus = '图片已选好，保存药品后生效。';
  } catch {
    if (drugFormDraft === draft) draft.photoStatus = '图片无法读取，请换一张。原图片没有改变。';
  } finally {
    if (drugFormDraft === draft) {
      draft.photoPending = false;
      renderFormMedia();
    }
  }
}

function stopFormRecording(draft = drugFormDraft) {
  const session = draft?.recordingSession;
  if (!session) return;
  clearInterval(session.timer);
  if (session.recorder?.state === 'recording') session.recorder.stop();
  session.stream?.getTracks().forEach(track => track.stop());
}

async function toggleFormRecording() {
  const draft = drugFormDraft;
  if (!draft) return;
  if (draft.recordingSession) {
    draft.recordingStatus = '正在整理录音，请稍等…';
    stopFormRecording(draft);
    renderFormMedia();
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    draft.recordingStatus = '这个浏览器不能录音，请使用新版浏览器并通过 HTTPS 或本机预览打开。';
    renderFormMedia();
    return;
  }
  document.querySelector('#drug-form-record-preview').pause();
  const session = { chunks: [], stream: null, recorder: null, timer: null, failed: false };
  draft.recordingSession = session;
  draft.recordingStatus = '请允许使用麦克风，允许后开始录音。';
  renderFormMedia();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (drugFormDraft !== draft) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    session.stream = stream;
    const recorder = new MediaRecorder(stream);
    session.recorder = recorder;
    recorder.addEventListener('dataavailable', event => {
      if (event.data.size) session.chunks.push(event.data);
    });
    recorder.addEventListener('error', () => {
      session.failed = true;
      stopFormRecording(draft);
      if (drugFormDraft !== draft) return;
      draft.recordingSession = null;
      draft.recordingStatus = '录音中断，请重新录制。原录音没有改变。';
      renderFormMedia();
    });
    recorder.addEventListener('stop', () => {
      clearInterval(session.timer);
      stream.getTracks().forEach(track => track.stop());
      if (drugFormDraft !== draft || session.failed) return;
      const blob = new Blob(session.chunks, { type: recorder.mimeType || 'audio/webm' });
      const finish = recording => {
        if (drugFormDraft !== draft) return;
        if (recording) {
          draft.recording = recording;
          draft.recordingChanged = true;
        }
        draft.recordingSession = null;
        draft.recordingStatus = recording ? '录好了，可以先试听，保存药品后生效。' : '没有读到有效录音，请再试一次。原录音没有改变。';
        renderFormMedia();
      };
      if (!blob.size) {
        finish(null);
        return;
      }
      draft.recordingStatus = '正在整理录音，请稍等…';
      renderFormMedia();
      const reader = new FileReader();
      reader.onload = () => finish({ data: reader.result, createdAt: new Date().toISOString() });
      reader.onerror = () => finish(null);
      reader.readAsDataURL(blob);
    });
    recorder.start();
    const startedAt = Date.now();
    draft.recordingStatus = '正在录音，最多 60 秒，点“停止录音”完成。';
    renderFormMedia();
    session.timer = setInterval(() => {
      const seconds = Math.floor((Date.now() - startedAt) / 1000);
      if (seconds >= MAX_RECORDING_SECONDS) {
        draft.recordingStatus = '已到 1 分钟，正在整理录音…';
        stopFormRecording(draft);
      } else draft.recordingStatus = `正在录音 · ${seconds} 秒，还可录 ${MAX_RECORDING_SECONDS - seconds} 秒。`;
      renderFormMedia();
    }, 1000);
  } catch {
    stopFormRecording(draft);
    if (drugFormDraft !== draft) return;
    draft.recordingSession = null;
    draft.recordingStatus = '没有打开麦克风。请检查浏览器麦克风权限和设备后重试，原录音没有改变。';
    renderFormMedia();
  }
}

function addFormTimeRow(value = '', slotId = '') {
  const row = document.createElement('div');
  row.className = 'form-time-row';
  const input = document.createElement('input');
  input.type = 'time';
  input.required = true;
  input.value = value;
  input.dataset.slotId = slotId || `dose-${crypto.randomUUID()}`;
  input.setAttribute('aria-label', '服药时间');
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.dataset.action = 'remove-form-time';
  remove.setAttribute('aria-label', '删除这个时间');
  remove.innerHTML = icon('close');
  row.append(input, remove);
  document.querySelector('#drug-time-list').append(row);
}

function setFormError(message) {
  document.querySelector('#drug-form-error').textContent = message;
}

function saveCustomDrug(event) {
  event.preventDefault();
  const draft = drugFormDraft;
  if (!draft) return;
  if (draft.photoPending || draft.recordingSession) {
    setFormError('请先完成图片处理或停止录音，再保存药品。');
    return;
  }
  const id = document.querySelector('#drug-form-id').value;
  const name = document.querySelector('#drug-name').value.trim();
  const specInput = document.querySelector('#drug-spec').value.trim();
  const amount = Number(document.querySelector('#drug-amount').value);
  const unit = document.querySelector('#drug-unit').value;
  const note = document.querySelector('#drug-note').value.trim();
  const timeInputs = [...document.querySelectorAll('#drug-time-list input')];
  const times = timeInputs.map(input => input.value.trim());
  if (!name) {
    setFormError('请填写药品名称。');
    return;
  }
  if (name.length > 80 || specInput.length > 120 || note.length > 500) {
    setFormError('药名最多 80 字，规格最多 120 字，医嘱备注最多 500 字。');
    return;
  }
  if (!Number.isFinite(amount) || amount <= 0 || Number(amount.toFixed(4)) !== amount) {
    setFormError('每次用量必须大于 0，支持最多四位小数，例如 0.5。');
    return;
  }
  if (!['片', '粒', '袋', '毫升', '滴', '支', '包'].includes(unit)) {
    setFormError('请选择用量单位。');
    return;
  }
  if (!times.length || times.some(time => !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))) {
    setFormError('请至少填写一个有效的服药时间。');
    return;
  }
  if (new Set(times).size !== times.length) {
    setFormError('服药时间不能重复，请删除或修改重复时间。');
    return;
  }
  const sortedTimes = [...times].sort();
  const state = loadState();
  if (getAllDrugs(state).some(drug => drug.id !== id && drug.name.trim().toLowerCase() === name.toLowerCase())) {
    setFormError('已经有同名药品，请在名称后加上厂家或规格，避免覆盖其他药。');
    return;
  }
  const existing = id ? state.customDrugs[id] : null;
  if (id && !existing) {
    setFormError('这盒药不存在，保存没有完成，请重新打开表单。');
    return;
  }
  const remaining = state.stock[id]?.remaining;
  if (existing && existing.unit !== unit && remaining !== undefined && remaining !== null && remaining !== '') {
    setFormError('这盒药已有库存。请先在“剩余药量”中清空数量，再修改单位，避免把片数当成毫升等其他单位。');
    return;
  }
  const drugId = id || `user-${crypto.randomUUID()}`;
  const timeIds = Object.fromEntries(timeInputs.map(input => [input.value, input.dataset.slotId]));
  const doseText = `一次 ${amount} ${unit}`;
  const record = {
    ...(existing || {}),
    id: drugId,
    custom: true,
    name,
    spec: specInput || '规格未填写',
    category: '自定义药品',
    use: '家人按医嘱录入。',
    doseAmount: amount,
    unit,
    dose: doseText,
    doseDetail: `每天 ${sortedTimes.length} 次，具体时间见每日药单。`,
    slots: [],
    times: sortedTimes,
    timeIds,
    shortNote: note || '按医嘱',
    note,
    notes: [
      { title: '家人按医嘱录入', text: note || '剂量和时间由家人按照医生或药师的交代填写。' },
      { title: '尚未进行相互作用检查', text: '自定义药品尚未进行相互作用检查，请医生或药师核对。' }
    ],
    stop: [],
    original: [],
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  try {
    updateState(current => {
      current.customDrugs[drugId] = record;
      current.extraTimes[drugId] = sortedTimes;
      if (draft.photoChanged) {
        if (draft.photo) current.photos[drugId] = draft.photo;
        else delete current.photos[drugId];
      }
      if (draft.recordingChanged) {
        if (draft.recording) current.recordings[drugId] = draft.recording;
        else delete current.recordings[drugId];
      }
      if (!current.meds.includes(drugId)) current.meds.push(drugId);
    });
  } catch {
    setFormError('保存失败，可能是本机存储空间不足。已填写的内容仍在，请释放空间后重试。');
    return;
  }
  closeDrugForm();
  if (currentRoute().name === 'manage' && currentRoute().id === drugId) render({ preserveScroll: true });
  else navigate(`drug/${drugId}`);
  showToast(existing ? '药品和图片、录音修改已保存，库存与服药记录保留。' : '药品已加入药单，选好的图片和录音也已保存。');
}

function renderHome() {
  app.innerHTML = `
    <section class="hero">
      <div class="hero-copy">
        <div class="eyebrow" style="color:#d8e9df">给爸妈的适老化用药助手</div>
        <h1>一个简便的<em>吃药提醒助手</em></h1>
        <p>把药盒上的小字放大，把一天的药排清楚。看不清可以听，记不住有大屏提醒。</p>
        <div class="hero-actions">
          <button class="btn btn-amber" data-action="demo-camera">${icon('camera')}拍下药盒 · 演示</button>
          <button class="btn btn-secondary" data-action="open-custom-drug">${icon('plus')}添加家里的药</button>
          <button class="btn btn-secondary" data-drug="metformin">先看一个例子${icon('arrow')}</button>
          <span class="demo-note">预置示例，不进行药盒识别；剂量与时间以医嘱为准。</span>
        </div>
      </div>
    </section>

    <section class="section-block medicine-cabinet" aria-labelledby="cabinet-title">
      <div class="cabinet-top">
        <div><h2 id="cabinet-title">家里的常见药</h2><p>点一下药名，就能看到完整的大字说明</p></div>
        <label class="search-box">${icon('search')}<input id="drug-search" type="search" placeholder="输入药名找一找" aria-label="搜索药品"></label>
      </div>
      <div class="drug-list" id="drug-list">
        ${getAllDrugs(loadState()).map(drugRow).join('')}
      </div>
    </section>

    <section class="home-help" aria-label="使用步骤">
      <div class="help-item"><span class="help-number">1</span><div><strong>找到这盒药</strong><p>从常见药里选</p></div></div>
      <div class="help-item"><span class="help-number">2</span><div><strong>看清，也能听清</strong><p>怎么吃、注意什么，都整理好了</p></div></div>
      <div class="help-item"><span class="help-number">3</span><div><strong>排成一天的药单</strong><p>加入药单，到点在大屏上提醒</p></div></div>
    </section>`;
}

function renderScheduleWarnings(state) {
  const conflicts = getConflicts(state);
  return `${conflicts.length ? `<div class="conflict-stack no-print">${conflicts.map(conflict => `
    <section class="conflict-card ${conflict.level}" role="alert">
      <div class="conflict-title">${icon('alert')}<h2>${conflict.title}</h2></div>
      <div class="conflict-body"><p><strong>为什么不能一起吃：</strong>${conflict.why}</p><p><strong>会出什么问题：</strong>${conflict.risk}</p><p class="conflict-action">${conflict.action}</p></div>
    </section>`).join('')}</div>` : ''}
    ${state.meds.some(id => getDrug(id, state)?.custom) ? '<p class="custom-check-warning no-print">自定义药品由家人按医嘱填写，尚未进行相互作用检查，请医生或药师核对。</p>' : ''}`;
}

function renderManage() {
  const state = loadState();
  const count = state.meds.length;
  app.innerHTML = `
    <div class="page-heading"><div><h1>家人管理</h1><p>把药单准备好，日常吃药更省心。</p></div><button class="btn btn-primary" data-action="open-medicine-picker" aria-haspopup="dialog" aria-controls="medicine-picker">${icon('plus')}添加药品</button></div>
    <section class="manage-medications" aria-labelledby="managed-drugs-title">
      <div class="section-heading"><h2 id="managed-drugs-title">药单里的 ${count} 种药</h2><button class="text-button" data-route="schedule">查看与导出药单 ${icon('arrow')}</button></div>
      ${count ? `<div class="drug-list">${state.meds.map(id => drugRow(getDrug(id, state), true)).join('')}</div><p class="local-note">点开一盒药，直接修改它的服药时间和剩余药量。</p>` : '<p class="panel-empty">还没有药品。先按医嘱添加，不会自动套用示例剂量。</p>'}
    </section>
    <details class="demo-tools" ${schedulePanels.has('wechat') ? 'open' : ''}><summary>演示与使用说明</summary><div>
      <p>子女提醒仅演示通知流程，不会真实发送微信。</p>
      <div class="schedule-toolbar"><button class="btn btn-secondary btn-small" data-action="toggle-wechat" aria-controls="wechat-panel" aria-expanded="${schedulePanels.has('wechat')}" ${count ? '' : 'disabled'}>子女提醒 · 演示</button><a class="btn btn-secondary btn-small" href="tv.html" target="_blank" rel="noopener">${icon('tv')}打开本机大屏</a></div>
      <section class="wechat-panel" id="wechat-panel" ${schedulePanels.has('wechat') ? '' : 'hidden'}>${renderWechatPanel()}</section>
      <p class="local-note">本机大屏需保持页面打开、设备唤醒并开启声音。手机与另一台电视不会自动同步。</p>
    </div></details>`;
}

function drugRow(drug, managing = false) {
  return `<button class="drug-row" ${managing === true ? `data-route="manage/${drug.id}"` : `data-drug="${drug.id}"`} data-search="${escapeHtml(`${drug.name}${drug.spec}${drug.category}`)}">
    ${drugSymbol()}<span><span class="drug-row-name">${escapeHtml(drug.name)}${drug.custom ? '<span class="custom-tag">自定义</span>' : ''}</span><span class="drug-row-spec">${escapeHtml(drug.spec)}</span></span>${icon('arrow')}
  </button>`;
}

function medicationScheduleKey(id, state) {
  const drug = getDrug(id, state);
  return JSON.stringify({ dose: drug?.dose, doses: getSchedule(state).filter(item => item.drugs.some(med => med.id === id)).map(({ slot, time }) => ({ slot, time })) });
}

function rememberMedicationTimeDraft() {
  const form = document.querySelector('#medication-time-form');
  if (!form) return;
  const rows = [...form.querySelectorAll('input[type="time"]')].map(input => ({ time: input.value, slot: input.dataset.slotId, sourceSlot: input.dataset.sourceSlot }));
  const changed = JSON.stringify(rows) !== form.dataset.originalRows;
  document.querySelector('#medication-draft-note').hidden = !changed;
  if (changed) medicationTimeDrafts.set(form.dataset.id, { rows, originalRows: form.dataset.originalRows, savedSchedule: form.dataset.savedSchedule });
  else medicationTimeDrafts.delete(form.dataset.id);
}

function renderMedicationManage(id) {
  const state = loadState();
  const drug = getDrug(id, state);
  const doses = getSchedule(state).filter(item => item.drugs.some(med => med.id === id));
  const draft = medicationTimeDrafts.get(id);
  const independent = drug.custom || state.medicationTimes[id];
  const savedRows = doses.map(item => ({ time: item.time, slot: independent ? item.slot : `dose-${id}-${item.slot}`, sourceSlot: independent ? '' : item.slot }));
  app.innerHTML = `
    <div class="medication-manage no-print">
      <button class="back-button" data-route="manage">${icon('back')}返回家人管理</button>
      <div class="page-heading medication-heading"><div><h1>${escapeHtml(drug.name)}</h1><p>${escapeHtml(drug.spec)} · ${escapeHtml(drug.dose)}</p></div><button class="text-button" data-drug="${id}">查看药品说明 ${icon('arrow')}</button></div>
      <div class="medication-settings">
        <section class="time-settings" aria-labelledby="medication-time-title">
          <h2 id="medication-time-title">服药时间</h2><p>只调整这盒药，不影响其他药品。请按医嘱填写时间与次数，剂量不会自动改变。</p>
          <form id="medication-time-form" data-id="${id}" novalidate>
            <p class="medication-save-note" id="medication-draft-note" ${draft ? '' : 'hidden'}>时间尚未保存，离开本页后返回会保留；点“取消修改”放弃草稿。</p>
            <div class="medication-time-list" id="medication-time-list"></div>
            <button type="button" class="text-button" data-action="add-medication-time">${icon('plus')}添加时间</button>
            <p class="medication-time-error" id="medication-time-error" role="alert"></p>
            <div class="medication-time-actions"><button type="submit" class="btn btn-primary btn-small">保存时间</button><button type="button" class="text-button" data-action="reset-medication-times">取消修改</button></div>
          </form>
        </section>
        <section class="stock-settings" aria-labelledby="medication-stock-title">
          <h2 id="medication-stock-title">剩余药量</h2><p>确认吃过后，按已记录剂量扣减；重复确认不会重复扣减。</p>
          <div class="stock-list">${renderStockEditor(id, state)}</div>
          <p class="medication-save-note">药量修改后自动保存，仅保存在这台设备上。</p>
        </section>
      </div>
      <div class="medication-more">${drug.custom ? `<button class="btn btn-secondary btn-small" data-action="edit-drug" data-id="${id}">${icon('settings')}编辑药品资料</button>` : ''}<button class="btn btn-secondary btn-small" data-action="manage-drug-media" data-id="${id}">${icon('camera')}药盒照片与家人录音</button></div>
      <section class="remove-med-section"><p>移出仅停止本机药单提醒，不是停药建议；照片、录音和历史记录仍保留。</p><button class="btn btn-danger-soft btn-small" data-action="remove-med" data-id="${id}">移出药单</button></section>
    </div>`;
  const form = document.querySelector('#medication-time-form');
  form.dataset.originalRows = draft?.originalRows || JSON.stringify(savedRows);
  form.dataset.savedSchedule = draft?.savedSchedule || medicationScheduleKey(id, state);
  (draft?.rows || savedRows).forEach(row => addMedicationTimeRow(row.time, row.slot, row.sourceSlot));
  if (draft && draft.savedSchedule !== medicationScheduleKey(id, state)) {
    document.querySelector('#medication-time-error').textContent = '这盒药的安排已在别处修改，草稿仍保留。请先取消修改，核对最新安排后重新填写。';
  }
}

function addMedicationTimeRow(time = '', slot = `dose-${crypto.randomUUID()}`, sourceSlot = '') {
  const row = document.createElement('div');
  row.className = 'medication-time-row';
  row.innerHTML = `<label class="time-field">服药时间<input type="time" value="${escapeHtml(time)}" data-slot-id="${escapeHtml(slot)}" data-source-slot="${escapeHtml(sourceSlot)}" required></label><button type="button" data-action="remove-medication-time" aria-label="删除这个时间">${icon('close')}</button>`;
  document.querySelector('#medication-time-list').append(row);
}

function saveMedicationTimes(event) {
  event.preventDefault();
  const id = event.target.dataset.id;
  const inputs = [...event.target.querySelectorAll('input[type="time"]')];
  const times = inputs.map(input => input.value);
  const error = document.querySelector('#medication-time-error');
  if (!times.length || times.some(time => !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))) {
    error.textContent = '请至少填写一个有效的服药时间。';
    return;
  }
  if (new Set(times).size !== times.length) {
    error.textContent = '服药时间不能重复，请修改后再保存。';
    return;
  }
  const latest = loadState();
  if (!latest.meds.includes(id) || event.target.dataset.savedSchedule !== medicationScheduleKey(id, latest)) {
    error.textContent = '这盒药的安排已在别处修改，草稿仍保留。请先取消修改，核对最新安排后重新填写。';
    return;
  }
  try {
    updateState(state => {
      const drug = getDrug(id, state);
      if (drug.custom) {
        state.extraTimes[id] = [...times].sort();
        drug.times = state.extraTimes[id];
        drug.timeIds = Object.fromEntries(inputs.map(input => [input.value, input.dataset.slotId]));
        drug.doseDetail = `每天 ${times.length} 次，具体时间见每日药单。`;
        drug.updatedAt = new Date().toISOString();
      } else {
        state.medicationTimes[id] = inputs.map(input => ({ slot: input.dataset.slotId, time: input.value })).sort((a, b) => a.time.localeCompare(b.time));
        // 公共时段拆为单药时段时，保留这盒药的已吃记录，避免再次扣量。
        inputs.forEach(input => {
          const { sourceSlot, slotId } = input.dataset;
          if (!sourceSlot) return;
          Object.values(state.taken).forEach(records => {
            const record = records[sourceSlot];
            if (isDrugTaken(record, id) && !records[slotId]) {
              const at = getTakenAt(record, id);
              records[slotId] = { at, drugIds: [id], atByDrug: { [id]: at } };
            }
          });
        });
      }
    });
  } catch {
    error.textContent = '时间未能保存，已填写内容仍在。请检查本机存储空间后重试。';
    return;
  }
  medicationTimeDrafts.delete(id);
  render({ preserveScroll: true, discardTimeDraft: true });
  showToast('这盒药的时间已保存，其他药品的时间和已吃记录不变；若录音或医嘱备注提到旧时间，请一并核对。');
}

function renderStockEditor(id, state) {
  const drug = getDrug(id);
  const stock = state.stock[id] || {};
  const remaining = stock.remaining ?? '';
  const threshold = stock.threshold ?? 5;
  const unit = stockUnit(drug);
  let status = '还没有设置剩余数量';
  let statusClass = '';
  if (remaining !== '') {
    status = Number(remaining) === 0 ? `已经没有余量，请先问医生或药师` : Number(remaining) <= Number(threshold) ? `只剩 ${remaining} ${unit}，该准备药了` : `还剩 ${remaining} ${unit}`;
    statusClass = Number(remaining) <= Number(threshold) ? 'low' : '';
  }
  return `<div class="stock-row">
    <div class="stock-name"><strong>${escapeHtml(drug.name)}</strong><span class="stock-status ${statusClass}">${escapeHtml(status)}</span></div>
    <label>现在剩多少<input type="number" min="0" step="any" value="${remaining}" placeholder="未设置" data-stock-id="${id}" data-stock-field="remaining"><span>${escapeHtml(unit)}</span></label>
    <label>剩多少时提醒<input type="number" min="0" step="any" value="${threshold}" data-stock-id="${id}" data-stock-field="threshold"><span>${escapeHtml(unit)}</span></label>
  </div>`;
}

function stockBadge(drug, state) {
  const stock = state.stock[drug.id];
  if (!stock || stock.remaining === null || stock.remaining === undefined || stock.remaining === '') return '';
  const threshold = Number(stock.threshold ?? 5);
  const low = Number(stock.remaining) <= threshold;
  return `<span class="stock-line ${low ? 'low' : ''}">${Number(stock.remaining) === 0 ? '没有余量了' : `还剩 ${stock.remaining} ${escapeHtml(stockUnit(drug))}`}</span>`;
}

function renderDetail(id) {
  const drug = getDrug(id);
  const state = loadState();
  const inList = state.meds.includes(id);
  const photo = state.photos[id];
  const recording = state.recordings[id];
  const managementOpen = openDetailManagement || document.querySelector('#detail-management')?.open;
  openDetailManagement = false;
  const backRoute = detailBackRoute || (inList ? 'schedule' : 'home');
  const backLabel = backRoute.startsWith('manage') ? '返回家人管理' : { home: '返回首页', schedule: '返回完整药单' }[backRoute];
  app.innerHTML = `
    <button class="back-button no-print" data-route="${backRoute}">${icon('back')}${backLabel}</button>
    <div class="detail-grid">
      <article class="detail-main">
        <header class="drug-header">
          <div class="detail-identity">
            ${photo ? `<button class="detail-photo" data-action="view-photo" data-id="${id}" aria-label="放大${escapeHtml(drug.name)}药盒照片"><img src="${photo}" alt="${escapeHtml(drug.name)}的药盒照片"><span>点照片放大</span></button>` : ''}
            <div><div class="drug-label"><span class="category-chip">${escapeHtml(drug.category)}</span><span class="spec-text">${escapeHtml(drug.spec)}</span></div><h1>${escapeHtml(drug.name)}</h1><p class="drug-use">${escapeHtml(drug.use)}</p></div>
          </div>
        </header>
        <section class="dose-card" aria-labelledby="dose-title">
          <div class="section-kicker" id="dose-title">${icon('clock')}${inList ? '当前提醒安排' : drug.custom ? '家人录入的安排' : '预置用法示例 · 不是处方'}</div>
          <p class="dose-number">${escapeHtml(drug.dose)}</p>
          <p class="dose-detail">${escapeHtml(getDoseDetail(drug, state))}</p>
        </section>
        <div class="detail-actions no-print">
          <button class="btn btn-primary" data-action="read" data-id="${id}">${icon('volume')}<span>念给我听</span></button>
          ${recording ? `<button class="btn btn-secondary" data-action="play-recording" data-id="${id}">${icon('play')}<span>听家人录音</span></button>` : ''}
          ${!drug.custom ? `<button class="btn btn-secondary" data-action="toggle-original">${icon('book')}对照说明书</button>` : ''}
        </div>

        <section class="detail-card">
          <h2>${icon('alert')}吃的时候注意</h2>
          <div class="notice-list">
            ${drug.notes.map((note, index) => `<div class="notice-item"><span class="notice-index">${index + 1}</span><div><h3>${escapeHtml(note.title)}</h3><p>${escapeHtml(note.text)}</p></div></div>`).join('')}
          </div>
        </section>

        ${drug.custom ? `
          <section class="custom-boundary-card"><h2>自定义药品尚未进行相互作用检查</h2><p>请医生或药师核对。这里没有自动生成用途、说明书原文、停药信号或相互作用结论。</p></section>` : `
          <section class="stop-card" aria-labelledby="stop-title">
            <div class="stop-heading">${icon('alert')}<h2 id="stop-title">出现这些情况，先停药去医院</h2></div>
            <ul>${drug.stop.map(item => `<li>${item}</li>`).join('')}</ul>
            <p class="stop-foot">呼吸困难、意识不清、晕倒或大量出血，请立即拨打 120。</p>
          </section>
          <details class="original-card" id="original-details">
            <summary>${icon('book')}<span>这一页是根据说明书哪几句整理的<small>给家里人核对，原句都列在下面</small></span>${icon('arrow', 'summary-arrow')}</summary>
            <div class="original-content">
              <p class="original-intro">以下是本演示整理时参照的说明书原句。不同厂家、不同规格可能不一样，请以手边药盒内的说明书为准。</p>
              ${drug.original.map(quote => `<blockquote class="original-quote"><strong>【${quote.tag}】</strong><p>${quote.text}</p></blockquote>`).join('')}
            </div>
          </details>`}

        <div class="disclaimer"><strong>请记住</strong><p>${drug.custom ? '这是家人按医嘱录入的提醒，不是自动识别或医疗建议。剂量与时间由家人填写，请医生或药师核对。实际用药以医生和药品说明书为准。' : '这是一份说明书翻译，不是用药建议。它只把厂家写在说明书里的内容整理成好读的版本，不判断这个药该不该吃。吃什么药、吃多久、要不要停，一律听医生的。'}</p></div>
      </article>

      <aside class="detail-side no-print">
        <section class="side-card add-side">
          ${inList ? `<p class="added-state">${icon('check')}已在药单里</p><button class="btn btn-secondary" data-route="schedule">查看完整药单</button>` : `<h2>加入每日药单</h2><p class="side-description">请家人先核对药品、规格和医嘱。</p><button class="btn btn-primary" data-action="add-med" data-id="${id}">${icon('plus')}加入我的药单</button>`}
          ${inList ? getSchedule(state).filter(item => item.drugs.some(med => med.id === id) && isDrugTaken(state.taken[renderedDay]?.[item.slot], id)).map(item => `<p>今天 ${new Date(getTakenAt(state.taken[renderedDay][item.slot], id)).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })} 已吃（${item.time} 这次）</p>`).join('') : ''}
          <p>只保存在这台设备上</p>
        </section>
        <details class="detail-management" id="detail-management" ${managementOpen ? 'open' : ''}>
          <summary>${icon('settings')}家人管理这盒药</summary>
          <div class="detail-management-body">
            ${inList ? `<button class="btn btn-secondary" data-route="manage/${id}">${icon('clock')}修改时间与剩余药量</button>` : ''}
            ${drug.custom ? `<button class="btn btn-secondary" data-action="edit-drug" data-id="${id}">${icon('settings')}编辑药品与时间</button>` : ''}
            <section><h2>药盒照片</h2><p>${photo ? '已添加照片，点左侧药盒可以放大。' : '加上实际药盒照片，便于核对。'}</p><button class="btn btn-secondary" data-action="camera">${icon('camera')}${photo ? '更换照片' : '添加照片'}</button></section>
            <section><h2>家人录音</h2><p>用熟悉的声音或方言，说清医嘱剂量与时间。</p><button class="btn btn-secondary record-button" data-action="record" data-id="${id}">${icon('mic')}<span>${recording ? '重新录一句' : '录一句'}</span></button><p class="record-status" id="record-status" aria-live="polite">最长 1 分钟，录好后可在上方试听。</p></section>
            ${inList ? `<section class="remove-med-section"><p>移出仅停止本机药单提醒，不是停药建议；照片、录音和历史记录仍保留。</p><button class="btn btn-danger-soft" data-action="remove-med" data-id="${id}">移出药单</button></section>` : ''}
          </div>
        </details>
      </aside>
    </div>`;
}

function renderWechatLog() {
  const events = window.NianYaoWeChatDemo.list();
  if (!events.length) return '<p class="panel-empty">还没有演示通知。点上方“模拟一条到点通知”，或完成一次吃药回执。</p>';
  return events.slice(0, 6).map(event => {
    const payload = event.payload;
    const summary = payload.medicationName
      ? `${payload.medicationName} · 剩 ${payload.remaining} ${payload.unit}`
      : `${payload.slotName} ${payload.scheduledTime} · ${payload.medications?.length || 0} 种药`;
    const time = new Date(event.receivedAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
    return `<article class="wechat-event"><span class="event-type ${event.type}">${escapeHtml(event.title)}</span><div><strong>${escapeHtml(summary)}</strong><p>${escapeHtml(event.recipient)} · ${time} · 演示已接收</p></div></article>`;
  }).join('');
}

function renderWechatPanel() {
  const latest = window.NianYaoWeChatDemo.list()[0];
  const example = latest ? {
    event: `medication.${latest.type}`,
    demo: true,
    recipient: latest.recipient,
    ...latest.payload
  } : {
    event: 'medication.due',
    demo: true,
    recipient: '女儿（演示）',
    slotName: '早上',
    scheduledTime: '07:00',
    medications: [{ id: 'metformin', name: '二甲双胍', dose: '一次 1 片' }]
  };
  return `<div class="wechat-head"><div><span class="demo-badge">本机演示接口</span><h2>子女提醒接口</h2></div><button class="btn btn-primary btn-small" data-action="simulate-wechat">${icon('play')}模拟一条到点通知</button></div>
    <div class="demo-notice"><strong>这里不会真实发送微信</strong><p>只在本机生成通知记录，用来演示接口数据。演示检查依赖电视页常开；真实上线还需要微信小程序、订阅消息模板和后端定时任务。</p></div>
    <div class="event-flow"><span>到点 → 提醒儿女</span><span>吃过 → 已吃回执</span><span>超过 30 分钟 → 未吃提醒</span><span>低药量 → 备药提醒</span></div>
    <div class="interface-layout">
      <section><h3>最近演示通知</h3><div id="wechat-log" class="wechat-log">${renderWechatLog()}</div></section>
      <section><h3>请求数据示例</h3><p class="interface-note">展示地址为 <code>POST /demo/family-reminders</code>，仅说明数据结构，未部署网络接口。</p><pre>${escapeHtml(JSON.stringify(example, null, 2))}</pre></section>
    </div>`;
}

function notifyTaken(slot, takenDrugs, day) {
  if (!takenDrugs.length) return;
  const state = loadState();
  const item = getSchedule(state).find(entry => entry.slot === slot);
  const takenAt = getTakenAt(state.taken[day]?.[slot]);
  if (item && takenAt) window.NianYaoWeChatDemo.sendTaken({ ...item, drugs: takenDrugs }, takenAt, day);
}

function notifyStockEvents(events, day) {
  window.NianYaoWeChatDemo.sendStockEvents(events, day);
}

async function simulateWechatReminder() {
  const item = getSchedule()[0];
  if (!item) return;
  const result = await window.NianYaoWeChatDemo.sendDoseDue(item, todayKey(), true);
  if (result.code !== 0 || result.saved === false) {
    notificationWarning = '';
    showToast('演示通知未能保存，请检查本机存储空间；没有发送微信。');
    return;
  }
  showToast('演示接口已接收一条到点通知，没有发送微信。');
}

function renderSchedule() {
  const state = loadState();
  const schedule = getSchedule(state);
  const hasCustomDrugs = state.meds.some(id => getDrug(id, state)?.custom);
  const now = new Date();
  renderedDay = todayKey(now);
  const takenToday = state.taken[renderedDay] || {};
  const count = state.meds.length;
  const dateText = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(now);
  app.innerHTML = `
    <section id="print-area"><div class="page-heading"><div><h1>完整药单</h1><p>${dateText} · 共 ${count} 种药，一天 ${totalDoses(state)} 次</p></div>${count ? `<button class="btn btn-primary no-print" data-action="open-medicine-picker" aria-haspopup="dialog" aria-controls="medicine-picker">${icon('plus')}添加药品</button>` : ''}</div></section>
    ${renderScheduleWarnings(state)}
    <section id="schedule-print-content">
      <div class="schedule-board">
        ${count ? schedule.map(item => renderTimeSlot(item, state, takenToday)).join('') : `<div class="empty-schedule"><h2>药单还是空的</h2><p>请家人按医嘱添加药品，已有照片、录音和服药记录都会保留。</p><button class="btn btn-primary no-print" data-action="open-medicine-picker" aria-haspopup="dialog" aria-controls="medicine-picker">${icon('plus')}添加药品</button></div>`}
      </div>
      <div class="disclaimer print-disclaimer"><strong>请记住</strong><p>这张单子只排时间，不改剂量。预置药品为说明书演示，自定义药品由家人按医嘱填写。${hasCustomDrugs ? '自定义药品尚未进行相互作用检查，请医生或药师核对。' : ''}实际用药以医生交代为准，换药、停药之前请先咨询医生或药师。</p></div>
    </section>
    <details class="export-tools no-print"><summary>${icon('print')}打印或保存药单</summary><div class="schedule-toolbar"><button class="btn btn-secondary btn-small" data-action="print" ${count ? '' : 'disabled'}>${icon('print')}打印这张药单</button><button class="btn btn-secondary btn-small" data-action="export" ${count ? '' : 'disabled'}>${icon('image')}保存成图片</button></div></details>`;
}

function renderTimeSlot(item, state, takenToday, focused = false) {
  const record = takenToday[item.slot];
  const complete = isSlotComplete(item, record);
  const takenAt = getTakenAt(record);
  const takenLabel = takenAt ? new Date(takenAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
  return `<section class="time-slot ${complete ? 'slot-complete' : ''}">
    <div class="slot-time"><strong>${item.time}</strong><span>${item.name}</span><small>${item.hint}</small></div>
    <div class="slot-medicines">
      ${item.drugs.map(drug => `<article class="schedule-drug">
        <button class="schedule-thumb no-print" ${state.photos[drug.id] ? `data-action="view-photo" data-id="${drug.id}" aria-label="放大${escapeHtml(drug.name)}药盒照片"` : `data-drug="${drug.id}" aria-label="查看${escapeHtml(drug.name)}详情"`}>
          ${state.photos[drug.id] ? `<img src="${state.photos[drug.id]}" alt="${escapeHtml(drug.name)}药盒">` : `<span class="drug-placeholder" aria-hidden="true"><b>${escapeHtml(drug.name.slice(0, 1))}</b><small>未拍照</small></span>`}
        </button>
        <div class="schedule-drug-info"><h3><button class="drug-name-link" data-drug="${drug.id}">${escapeHtml(drug.name)}${icon('arrow')}</button>${isDrugTaken(record, drug.id) ? `<span class="taken-med">${new Date(getTakenAt(record, drug.id)).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })} 已吃</span>` : ''}</h3><p>${escapeHtml(drug.spec)}</p>${stockBadge(drug, state)}</div>
        <div class="schedule-dose"><strong>${escapeHtml(drug.dose)}</strong><span>${escapeHtml(drug.shortNote)}</span></div>
        ${focused ? `<div class="drug-listen no-print"><button class="text-button" data-action="${state.recordings[drug.id] ? 'play-recording' : 'read'}" data-id="${drug.id}">${icon('volume')}<span>${state.recordings[drug.id] ? '听家人录音' : '念给我听'}</span></button></div>` : ''}
      </article>`).join('')}
    </div>
    <div class="slot-receipt no-print"><button class="receipt-button ${complete ? 'done' : ''}" data-action="take" data-slot="${item.slot}" data-day="${renderedDay}" ${complete ? 'disabled' : ''}>${complete ? `${icon('check')}${takenLabel} 已吃` : `${icon('check')}这一顿吃过了`}</button></div>
  </section>`;
}

function updateChrome(route) {
  const state = loadState();
  document.querySelectorAll('.nav-link').forEach(button => {
    const active = button.dataset.route === (route.name === 'drug' ? 'manage' : route.name);
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  const navCount = document.querySelector('.nav-count');
  navCount.hidden = state.meds.length === 0;
  navCount.textContent = state.meds.length;
  document.querySelectorAll('[data-font]').forEach(button => {
    if (button.tagName === 'BUTTON') button.classList.toggle('active', button.dataset.font === state.fontSize);
  });
}

function render(options = {}) {
  if (!options.discardTimeDraft) rememberMedicationTimeDraft();
  renderedDay = todayKey();
  const scrollY = window.scrollY;
  const route = currentRoute();
  if (activeSpeechId && (route.name !== 'drug' || route.id !== activeSpeechId)) stopSpeech();
  if (recordingDrugId && (route.name !== 'drug' || route.id !== recordingDrugId)) stopRecording();
  if (audioPlayer && (route.name !== 'drug')) stopAudio();
  const stockDrafts = [...app.querySelectorAll('[data-stock-id]')].filter(input => input.value !== input.defaultValue || input.validity.badInput);
  const focusedStock = stockDrafts.find(input => input === document.activeElement);
  // 替换聚焦的数字输入框会触发原生 change，重绘期间不能把旧草稿写回库存。
  rendering = true;
  try {
    if (route.name === 'drug') renderDetail(route.id);
    else if (route.name === 'schedule') renderSchedule();
    else if (route.name === 'manage') route.id ? renderMedicationManage(route.id) : renderManage();
    else renderHome();
    for (const draft of stockDrafts) {
      const input = [...app.querySelectorAll('[data-stock-id]')].find(item => item.dataset.stockId === draft.dataset.stockId && item.dataset.stockField === draft.dataset.stockField);
      if (!input) continue;
      if (input.defaultValue === draft.defaultValue) {
        input.replaceWith(draft);
        if (draft === focusedStock) draft.focus({ preventScroll: true });
      } else {
        if (draft === focusedStock) input.focus({ preventScroll: true });
        showToast(stockConflictMessage);
      }
    }
  } finally {
    rendering = false;
  }
  updateChrome(route);
  document.title = `${route.name === 'drug' ? getDrug(route.id).name : route.name === 'schedule' ? '完整药单' : route.name === 'manage' ? '家人管理' : '首页'} · 念药`;
  if (options.preserveScroll) window.scrollTo(0, scrollY);
  else window.scrollTo(0, 0);
}

function stopSpeech() {
  speechToken += 1;
  activeSpeechId = null;
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  document.querySelectorAll('[data-action="read"]').forEach(button => {
    button.innerHTML = `${icon('volume')}<span>念给我听</span>`;
  });
}

function speakDrug(id) {
  if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
    showToast('这个浏览器不能朗读，可以试试手机自带的浏览器或 Chrome。');
    return;
  }
  if (activeSpeechId === id) {
    stopSpeech();
    return;
  }
  stopSpeech();
  stopAudio();
  const state = loadState();
  const drug = getDrug(id, state);
  const parts = [
    `${drug.name}。${drug.use}`,
    `${state.meds.includes(id) ? '当前提醒安排' : drug.custom ? '家人录入的安排' : '预置用法示例，不是处方'}。${drug.dose}。${getDoseDetail(drug, state)}`, 
    `吃的时候注意。${drug.notes.map(note => `${note.title}。${note.text}`).join('。')}`,
    drug.custom ? '自定义药品尚未进行相互作用检查，请医生或药师核对。' : `出现这些情况，先停药去医院。${drug.stop.join('。')}`
  ];
  activeSpeechId = id;
  const token = ++speechToken;
  const button = [...document.querySelectorAll('[data-action="read"]')].find(item => item.dataset.id === id);
  if (button) button.innerHTML = `${icon('stop')}<span>停一下</span>`;
  const speakPart = index => {
    if (token !== speechToken || index >= parts.length) {
      if (token === speechToken) stopSpeech();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(parts[index]);
    utterance.lang = 'zh-CN';
    utterance.rate = 0.85;
    utterance.pitch = 1;
    const chineseVoice = window.speechSynthesis.getVoices().find(voice => voice.lang.toLowerCase().startsWith('zh'));
    if (chineseVoice) utterance.voice = chineseVoice;
    utterance.onend = () => speakPart(index + 1);
    utterance.onerror = event => {
      if (event.error !== 'canceled' && event.error !== 'interrupted') showToast('这次没有读出来，请再点一次试试。');
      if (token === speechToken) stopSpeech();
    };
    window.speechSynthesis.speak(utterance);
  };
  speakPart(0);
}

async function toggleRecording(id) {
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    stopRecording();
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    setRecordStatus('这个浏览器不能录音，请用新版手机浏览器打开。');
    return;
  }
  const token = ++recordingRequestToken;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (token !== recordingRequestToken || !drugFormModal.hidden) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    recordingStream = stream;
    recordingDrugId = id;
    recordingChunks = [];
    recordingSeconds = 0;
    mediaRecorder = new MediaRecorder(recordingStream);
    mediaRecorder.addEventListener('dataavailable', event => {
      if (event.data.size) recordingChunks.push(event.data);
    });
    mediaRecorder.addEventListener('stop', saveRecording);
    mediaRecorder.start();
    updateRecordingUI();
    recordingTimer = setInterval(() => {
      recordingSeconds += 1;
      updateRecordingUI();
      if (recordingSeconds >= MAX_RECORDING_SECONDS) stopRecording();
    }, 1000);
  } catch {
    if (token !== recordingRequestToken) return;
    recordingStream?.getTracks().forEach(track => track.stop());
    recordingStream = null;
    setRecordStatus('没有打开麦克风。请在浏览器地址栏里允许麦克风，再点一次“录一句”。');
    recordingDrugId = null;
  }
}

function updateRecordingUI() {
  const button = document.querySelector('[data-action="record"]');
  if (button) {
    button.classList.add('recording');
    button.innerHTML = `${icon('stop')}<span>正在录 · ${recordingSeconds} 秒，点一下完成</span>`;
  }
  setRecordStatus(`正在听家里人说话，最多录 1 分钟（${MAX_RECORDING_SECONDS - recordingSeconds} 秒后自动停）`);
}

function stopRecording() {
  recordingRequestToken += 1;
  clearInterval(recordingTimer);
  recordingTimer = null;
  if (mediaRecorder?.state === 'recording') mediaRecorder.stop();
  else {
    recordingStream?.getTracks().forEach(track => track.stop());
    recordingDrugId = null;
  }
}

function saveRecording() {
  const id = recordingDrugId;
  const blob = new Blob(recordingChunks, { type: mediaRecorder?.mimeType || 'audio/webm' });
  recordingStream?.getTracks().forEach(track => track.stop());
  recordingStream = null;
  recordingDrugId = null;
  if (!id || !blob.size) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      updateState(state => {
        state.recordings[id] = { data: reader.result, createdAt: new Date().toISOString() };
      });
      showToast('录好了，点“听一下”就能播放。');
      render({ preserveScroll: true });
    } catch {
      setRecordStatus('这台设备的存储空间不够，录音没有保存。可以删掉旧照片后再试。');
    }
  };
  reader.readAsDataURL(blob);
}

function setRecordStatus(message) {
  const status = document.querySelector('#record-status');
  if (status) status.textContent = message;
}

function stopAudio() {
  if (audioPlayer) {
    audioPlayer.pause();
    audioPlayer = null;
  }
  activeAudioId = null;
  document.querySelectorAll('[data-action="play-recording"]').forEach(button => {
    button.innerHTML = `${icon('play')}<span>听家人录音</span>`;
  });
}

function playRecording(id) {
  if (audioPlayer && activeAudioId === id) {
    stopAudio();
    return;
  }
  stopAudio();
  stopSpeech();
  const recording = loadState().recordings[id];
  if (!recording) return;
  const player = new Audio(recording.data);
  audioPlayer = player;
  activeAudioId = id;
  const button = [...document.querySelectorAll('[data-action="play-recording"]')].find(item => item.dataset.id === id);
  if (button) button.innerHTML = `${icon('stop')}<span>停一下</span>`;
  player.onended = () => {
    if (audioPlayer === player) stopAudio();
  };
  player.play().catch(() => {
    if (audioPlayer !== player) return;
    showToast('声音没有放出来，请再点一次试试。');
    stopAudio();
  });
}

async function handlePhoto(file) {
  if (!file || currentRoute().name !== 'drug') return;
  const id = currentRoute().id;
  showToast('正在把照片存到这台设备…');
  try {
    const data = await compressPhoto(file);
    updateState(state => {
      state.photos[id] = data;
    });
    render({ preserveScroll: true });
    showToast('拍好了，药单里也会显示这张照片。');
  } catch (error) {
    showToast(error.name === 'QuotaExceededError' ? '存储空间不够，请删掉一些旧照片再拍。' : '照片没有保存，请换一张再试。');
  } finally {
    cameraInput.value = '';
  }
}

function compressPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      try {
        const maxSize = 1100;
        const scale = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.naturalWidth * scale);
        canvas.height = Math.round(image.naturalHeight * scale);
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.76));
      } catch (error) {
        reject(error);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    image.onerror = error => {
      URL.revokeObjectURL(url);
      reject(error);
    };
    image.src = url;
  });
}

function showPhoto(id) {
  const photo = loadState().photos[id];
  if (!photo) return;
  photoModal.querySelector('img').src = photo;
  photoModal.hidden = false;
  document.body.style.overflow = 'hidden';
  photoModal.querySelector('.modal-close').focus();
}

function closePhoto() {
  photoModal.hidden = true;
  photoModal.querySelector('img').removeAttribute('src');
  document.body.style.overflow = '';
}

function markTaken(slot, day) {
  const now = new Date();
  if (day !== todayKey(now)) {
    render({ preserveScroll: true });
    showToast('日期已变化，未记录旧日期的这次服药，也没有扣减药量。请核对今天的药单。');
    return;
  }
  let result = { stockEvents: [], takenDrugs: [] };
  try {
    updateState(state => {
      result = recordTaken(state, slot, now);
    });
  } catch {
    showToast('未能保存服药记录，药量没有扣减。请检查本机存储空间后重试。');
    return;
  }
  const { stockEvents, takenDrugs } = result;
  notifyTaken(slot, takenDrugs, day);
  notifyStockEvents(stockEvents, day);
  render({ preserveScroll: true });
  showToast(takenDrugs.length ? '记好了，药量已更新，这一顿不再重复提醒。' : '药单状态已更新，没有重复扣减药量。');
}

function changeFont(font) {
  updateState(state => {
    state.fontSize = font;
  });
  document.documentElement.dataset.font = font;
  updateChrome(currentRoute());
}

async function exportSchedule() {
  const state = loadState();
  if (!state.meds.length) return;
  const schedule = getSchedule(state);
  showToast('正在生成药单图片…');
  const width = 1200;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const layouts = schedule.map(item => {
    const rows = item.drugs.map(drug => {
      ctx.font = '800 34px "Microsoft YaHei", sans-serif';
      const name = canvasTextLines(ctx, drug.name, 450);
      const dose = canvasTextLines(ctx, drug.dose, 300);
      ctx.font = '24px "Microsoft YaHei", sans-serif';
      const spec = canvasTextLines(ctx, drug.spec, 780);
      const note = canvasTextLines(ctx, drug.shortNote, 780);
      const headingHeight = Math.max(name.length, dose.length) * 44;
      return { name, dose, spec, note, headingHeight, height: headingHeight + spec.length * 32 + note.length * 34 + 36 };
    });
    return { item, rows, height: Math.max(150, rows.reduce((sum, row) => sum + row.height, 0) + 36) };
  });
  const hasCustomDrugs = state.meds.some(id => getDrug(id, state)?.custom);
  const disclaimer = `这张单子只排时间，不改剂量。预置药品为说明书演示，自定义药品由家人按医嘱填写。${hasCustomDrugs ? '自定义药品尚未进行相互作用检查，请医生或药师核对。' : ''}实际用药以医生交代为准，换药、停药之前请先咨询医生或药师。`;
  ctx.font = '23px "Microsoft YaHei", sans-serif';
  const disclaimerLines = canvasTextLines(ctx, disclaimer, width - 128);
  const height = 320 + layouts.reduce((sum, layout) => sum + layout.height + 20, 0) + disclaimerLines.length * 38;
  canvas.width = width;
  canvas.height = height;
  ctx.fillStyle = '#f6f4ee';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#195b45';
  ctx.font = '800 34px "Microsoft YaHei", sans-serif';
  ctx.fillText('念药', 64, 74);
  ctx.fillStyle = '#18332b';
  ctx.font = '900 58px "Microsoft YaHei", sans-serif';
  ctx.fillText('今天，照着这张单子吃', 64, 156);
  ctx.fillStyle = '#65736d';
  ctx.font = '28px "Microsoft YaHei", sans-serif';
  const dateText = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }).format(new Date());
  ctx.fillText(`${dateText} · 共 ${state.meds.length} 种药，一天 ${totalDoses(state)} 次`, 64, 210);
  let y = 260;
  layouts.forEach(({ item, rows, height: cardHeight }) => {
    roundedRect(ctx, 48, y, width - 96, cardHeight, 24, '#ffffff');
    roundedRect(ctx, 48, y, 220, cardHeight, 24, '#e2eee7');
    ctx.fillStyle = '#195b45';
    ctx.font = '900 42px "Microsoft YaHei", sans-serif';
    ctx.fillText(item.time, 82, y + 62);
    ctx.font = '800 28px "Microsoft YaHei", sans-serif';
    ctx.fillText(item.name, 82, y + 110);
    let drugY = y + 18;
    rows.forEach((row, index) => {
      ctx.fillStyle = '#18332b';
      ctx.font = '800 34px "Microsoft YaHei", sans-serif';
      row.name.forEach((line, i) => ctx.fillText(line, 310, drugY + 38 + i * 44));
      ctx.fillStyle = '#195b45';
      ctx.textAlign = 'right';
      row.dose.forEach((line, i) => ctx.fillText(line, 1090, drugY + 38 + i * 44));
      ctx.textAlign = 'left';
      ctx.fillStyle = '#65736d';
      ctx.font = '24px "Microsoft YaHei", sans-serif';
      row.spec.forEach((line, i) => ctx.fillText(line, 310, drugY + row.headingHeight + 28 + i * 32));
      row.note.forEach((line, i) => ctx.fillText(line, 310, drugY + row.headingHeight + row.spec.length * 32 + 32 + i * 34));
      drugY += row.height;
      if (index < rows.length - 1) {
        ctx.strokeStyle = '#dedfd7';
        ctx.beginPath();
        ctx.moveTo(310, drugY);
        ctx.lineTo(1090, drugY);
        ctx.stroke();
      }
    });
    y += cardHeight + 20;
  });
  ctx.fillStyle = '#65736d';
  ctx.font = '23px "Microsoft YaHei", sans-serif';
  disclaimerLines.forEach((line, i) => ctx.fillText(line, 64, y + 28 + i * 38));
  canvas.toBlob(blob => {
    if (!blob) {
      showToast('图片没有生成，请再试一次。');
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `念药-每日药单-${todayKey()}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('图片已生成，可以发给家里人。');
  }, 'image/png');
}

function roundedRect(ctx, x, y, width, height, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fill();
}

function canvasTextLines(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const char of text) {
    if (char === '\n') {
      lines.push(line);
      line = '';
    } else if (ctx.measureText(line + char).width > maxWidth && line) {
      lines.push(line);
      line = char;
    } else line += char;
  }
  if (line) lines.push(line);
  return lines;
}

function toggleSchedulePanel(name, elementId) {
  const panel = document.querySelector(`#${elementId}`);
  if (schedulePanels.has(name)) schedulePanels.delete(name);
  else schedulePanels.add(name);
  panel.hidden = !schedulePanels.has(name);
  document.querySelector(`[aria-controls="${elementId}"]`).setAttribute('aria-expanded', String(!panel.hidden));
  if (!panel.hidden) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

document.addEventListener('click', event => {
  const routeButton = event.target.closest('[data-route]');
  if (routeButton) {
    navigate(routeButton.dataset.route);
    return;
  }
  const drugButton = event.target.closest('[data-drug]');
  if (drugButton) {
    const route = currentRoute();
    detailBackRoute = route.name === 'manage' && route.id ? `manage/${route.id}` : medicinePicker.contains(drugButton) ? route.name : null;
    medicinePicker.close();
    navigate(`drug/${drugButton.dataset.drug}`);
    return;
  }
  const fontButton = event.target.closest('button[data-font]');
  if (fontButton) {
    changeFont(fontButton.dataset.font);
    return;
  }
  const actionButton = event.target.closest('[data-action]');
  if (!actionButton) return;
  const { action, id, slot } = actionButton.dataset;
  if (action === 'open-medicine-picker') openMedicinePicker();
  else if (action === 'close-medicine-picker') medicinePicker.close();
  else if (action === 'open-custom-drug') openDrugForm();
  else if (action === 'edit-drug') openDrugForm(id);
  else if (action === 'add-form-time') addFormTimeRow();
  else if (action === 'remove-form-time') actionButton.closest('.form-time-row').remove();
  else if (action === 'cancel-drug-form') closeDrugForm();
  else if (action === 'choose-form-photo') document.querySelector('#drug-form-photo-input').click();
  else if (action === 'record-form') toggleFormRecording();
  else if (action === 'remove-form-photo' && drugFormDraft && !drugFormDraft.photoPending) {
    drugFormDraft.photo = null;
    drugFormDraft.photoChanged = true;
    drugFormDraft.photoStatus = '图片已移除，保存药品后生效。';
    renderFormMedia();
  } else if (action === 'remove-form-recording' && drugFormDraft && !drugFormDraft.recordingSession) {
    drugFormDraft.recording = null;
    drugFormDraft.recordingChanged = true;
    drugFormDraft.recordingStatus = '录音已移除，保存药品后生效。';
    renderFormMedia();
  } else if (action === 'demo-camera') {
    detailBackRoute = medicinePicker.contains(actionButton) ? currentRoute().name : null;
    medicinePicker.close();
    const overlay = document.querySelector('#recognition');
    overlay.hidden = false;
    clearTimeout(recognitionTimer);
    recognitionTimer = setTimeout(() => {
      overlay.hidden = true;
      navigate('drug/metformin');
    }, 1050);
  } else if (action === 'read') speakDrug(id);
  else if (action === 'toggle-original') {
    const details = document.querySelector('#original-details');
    details.open = true;
    details.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  else if (action === 'add-med' || action === 'remove-med') {
    if (action === 'remove-med' && !window.confirm(`要把“${getDrug(id).name}”移出本机药单吗？这不是停药建议，照片、录音和历史记录会保留。`)) return;
    try {
      updateState(state => {
        if (action === 'remove-med') state.meds = state.meds.filter(medId => medId !== id);
        else if (!state.meds.includes(id)) state.meds.push(id);
      });
    } catch {
      showToast('未能保存药单，请检查本机存储空间后重试。');
      return;
    }
    if (action === 'remove-med') medicationTimeDrafts.delete(id);
    render({ preserveScroll: true, discardTimeDraft: action === 'remove-med' });
    showToast(action === 'remove-med' ? '已移出本机药单，照片、录音和历史记录保留。' : '已加入药单，可以到“完整药单”查看和确认服药。');
  } else if (action === 'camera') cameraInput.click();
  else if (action === 'view-photo') showPhoto(id);
  else if (action === 'record') toggleRecording(id);
  else if (action === 'play-recording') playRecording(id);
  else if (action === 'print') window.print();
  else if (action === 'export') exportSchedule();
  else if (action === 'take') markTaken(slot, actionButton.dataset.day);
  else if (action === 'add-medication-time') {
    addMedicationTimeRow();
    rememberMedicationTimeDraft();
    document.querySelector('#medication-time-list .medication-time-row:last-child input').focus();
  }
  else if (action === 'remove-medication-time') {
    actionButton.closest('.medication-time-row').remove();
    rememberMedicationTimeDraft();
  }
  else if (action === 'reset-medication-times') {
    medicationTimeDrafts.delete(document.querySelector('#medication-time-form').dataset.id);
    render({ preserveScroll: true, discardTimeDraft: true });
  }
  else if (action === 'manage-drug-media') {
    detailBackRoute = `manage/${id}`;
    openDetailManagement = true;
    navigate(`drug/${id}`);
  }
  else if (action === 'toggle-wechat') toggleSchedulePanel('wechat', 'wechat-panel');
  else if (action === 'simulate-wechat') simulateWechatReminder();
});

document.querySelector('#drug-form').addEventListener('submit', saveCustomDrug);
document.addEventListener('submit', event => {
  if (event.target.id === 'medication-time-form') saveMedicationTimes(event);
});
document.querySelector('#drug-form-photo-input').addEventListener('change', event => {
  const file = event.target.files[0];
  event.target.value = '';
  selectFormPhoto(file);
});

medicinePicker.addEventListener('keydown', event => {
  if (event.key !== 'Tab') return;
  const controls = medicinePicker.querySelectorAll('button:not(:disabled), input');
  const first = controls[0];
  const last = controls[controls.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});
medicinePicker.addEventListener('click', event => {
  if (event.target !== medicinePicker) return;
  const bounds = medicinePicker.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) medicinePicker.close();
});

document.addEventListener('input', event => {
  if (event.target.closest('#medication-time-form')) {
    rememberMedicationTimeDraft();
    return;
  }
  if (event.target.id === 'medicine-picker-search') {
    renderPickerResults();
    return;
  }
  if (event.target.id !== 'drug-search') return;
  const query = event.target.value.trim().toLowerCase();
  const matches = getAllDrugs(loadState()).filter(drug => `${drug.name}${drug.spec}${drug.category}`.toLowerCase().includes(query));
  const list = document.querySelector('#drug-list');
  list.innerHTML = matches.length ? matches.map(drugRow).join('') : '<div class="empty-search"><p>没有找到这盒药，可以请家人按医嘱添加。</p><button class="btn btn-secondary" data-action="open-custom-drug">添加家里的药</button></div>';
});

function saveStockChange(event) {
  const stockId = event.target.dataset.stockId;
  if (stockId) {
    if (rendering) return;
    const field = event.target.dataset.stockField;
    const value = Number(event.target.value);
    if (event.target.validity.badInput || !Number.isFinite(value) || value < 0 || Number(value.toFixed(4)) !== value) {
      showToast('药量必须是非负数字，最多保留四位小数。');
      return;
    }
    let conflict = false;
    try {
      updateState(state => {
        const stock = { threshold: 5, ...(state.stock[stockId] || {}) };
        const savedValue = stock[field] ?? (field === 'remaining' ? '' : 5);
        if (String(savedValue) !== event.target.defaultValue) {
          conflict = true;
          throw new Error(stockConflictMessage);
        }
        if (field === 'remaining') stock.remaining = event.target.value === '' ? null : value;
        if (field === 'threshold') stock.threshold = event.target.value === '' ? 5 : value;
        state.stock[stockId] = stock;
      });
    } catch {
      if (!conflict) {
        showToast('未能保存药量，已填写内容仍在。请检查本机存储空间后重试。');
        return;
      }
    }
    const updated = document.createElement('div');
    updated.innerHTML = renderStockEditor(stockId, loadState());
    const savedInput = [...updated.querySelectorAll('[data-stock-field]')].find(input => input.dataset.stockField === field);
    event.target.value = savedInput.value;
    event.target.defaultValue = savedInput.value;
    document.querySelector('.stock-name').replaceWith(updated.querySelector('.stock-name'));
    showToast(conflict ? stockConflictMessage : '剩余药量已保存，之后会根据“吃过了”自动扣减。');
  }
}

document.addEventListener('change', saveStockChange);
document.addEventListener('focusout', event => {
  const input = event.target;
  if (input.dataset.stockId && (input.value !== input.defaultValue || input.validity.badInput)) saveStockChange(event);
});

cameraInput.addEventListener('change', () => handlePhoto(cameraInput.files[0]));
photoModal.addEventListener('click', event => {
  if (event.target.closest('.modal-close') || event.target.tagName === 'IMG' || event.target === photoModal) closePhoto();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !photoModal.hidden) closePhoto();
  if (event.key === 'Escape' && !drugFormModal.hidden) {
    event.preventDefault();
    closeDrugForm();
  }
  if (event.key === 'Tab' && !drugFormModal.hidden) {
    const controls = [...drugFormModal.querySelectorAll('button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), audio[controls]')].filter(element => element.getClientRects().length);
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (!drugFormModal.contains(document.activeElement) || (event.shiftKey && document.activeElement === first)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});
window.addEventListener('hashchange', () => {
  medicinePicker.close();
  if (currentRoute().name !== 'drug') detailBackRoute = null;
  if (!drugFormModal.hidden) closeDrugForm();
  render();
});
window.addEventListener('wechat-demo:change', () => {
  const panel = document.querySelector('#wechat-panel');
  if (panel) panel.innerHTML = renderWechatPanel();
});
window.addEventListener('storage', event => {
  if (event.key === 'nianyao-state-v1') {
    document.documentElement.dataset.font = loadState().fontSize;
    render({ preserveScroll: true });
  }
  if (event.key === window.NianYaoWeChatDemo.LOG_KEY) {
    const panel = document.querySelector('#wechat-panel');
    if (panel) panel.innerHTML = renderWechatPanel();
  }
});
window.addEventListener('wechat-demo:error', () => {
  notificationWarning = '演示通知未能保存，但不影响服药记录；请检查本机存储空间。';
});
window.addEventListener('beforeunload', event => {
  rememberMedicationTimeDraft();
  if (medicationTimeDrafts.size || drugFormDraft) {
    event.preventDefault();
    event.returnValue = '';
  }
});
window.addEventListener('pagehide', () => {
  stopFormRecording();
  stopSpeech();
  stopRecording();
  stopAudio();
});
function refreshDay() {
  if (todayKey() !== renderedDay) render({ preserveScroll: true });
}
window.addEventListener('focus', refreshDay);
window.addEventListener('pageshow', refreshDay);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshDay();
});
setInterval(refreshDay, 1000);

render();
})();
