(() => {
const {
  loadState,
  updateState,
  getSchedule,
  todayKey,
  minutesOf,
  getTakenAt,
  isDrugTaken,
  isSlotComplete,
  recordTaken,
  escapeHtml
} = window.NianYao;

const idleScreen = document.querySelector('#idle-screen');
const alertScreen = document.querySelector('#alert-screen');
const nextDose = document.querySelector('#next-dose');
const completedDoses = document.querySelector('#completed-doses');
const soundToggle = document.querySelector('#sound-toggle');
const listenButton = document.querySelector('#listen-reminder');
const playbackStatus = document.querySelector('#playback-status');
let displayMode = 'idle';
let activeReminder = null;
let demoMode = false;
let audioContext = null;
let soundEnabled = false;
let soundPending = false;
let soundMuted = false;
let soundRequestToken = 0;
const activeTones = new Set();
let tvAudio = null;
let cancelPlayback = null;
let playbackToken = 0;
let playbackInProgress = false;
let toastTimer;

function icon(name) {
  return `<svg aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function showToast(message) {
  const toast = document.querySelector('#tv-toast');
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add('show');
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3000);
}

function updateClock() {
  const now = new Date();
  document.querySelector('#tv-clock').textContent = now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  document.querySelector('#tv-clock').dateTime = now.toISOString();
  document.querySelector('#tv-date').textContent = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }).format(now);
}

function groupDoses(items, dateKey) {
  if (!items.length) return null;
  const time = items[0].time;
  const grouped = items.filter(item => item.time === time).map(item => ({ ...item, drugs: item.drugs.map(drug => ({ ...drug })) }));
  return {
    dateKey,
    time,
    name: [...new Set(grouped.map(item => item.name))].join(' / '),
    hint: '按每盒药的服法',
    items: grouped,
    drugs: grouped.flatMap(item => item.drugs)
  };
}

function sameDose(left, right) {
  const signature = dose => JSON.stringify([dose.dateKey, dose.time, dose.items.map(item => [
    item.slot, item.time, item.name, item.hint,
    item.drugs.map(drug => [drug.id, drug.name, drug.spec, drug.dose, drug.shortNote, drug.custom, drug.doseAmount, drug.unit])
  ])]);
  return Boolean(left && right && signature(left) === signature(right));
}

function pendingDoses(state, schedule, dateKey) {
  const taken = state.taken[dateKey] || {};
  return schedule.map(item => ({ ...item, drugs: item.drugs.filter(drug => !isDrugTaken(taken[item.slot], drug.id)) }))
    .filter(item => item.drugs.length)
    .sort((a, b) => minutesOf(a.time) - minutesOf(b.time));
}

function getNextDose(state, schedule, now = new Date()) {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const dateKey = todayKey(now);
  const future = pendingDoses(state, schedule, dateKey).filter(item => minutesOf(item.time) > currentMinutes);
  if (future.length) return { item: groupDoses(future, dateKey), dayLabel: '今天' };
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const sorted = [...schedule].sort((a, b) => minutesOf(a.time) - minutesOf(b.time));
  return sorted.length ? { item: groupDoses(sorted, todayKey(tomorrow)), dayLabel: '明天' } : null;
}

function medicineCard(drug, state) {
  return `<article class="tv-med-card">
    <span class="tv-med-photo">${state.photos[drug.id] ? `<img src="${state.photos[drug.id]}" alt="${escapeHtml(drug.name)}药盒">` : `<span class="drug-placeholder" aria-hidden="true"><b>${escapeHtml(drug.name.slice(0, 1))}</b><small>未拍照</small></span>`}</span>
    <div class="tv-med-info"><h2>${escapeHtml(drug.name)}</h2><p>${escapeHtml(drug.spec)}</p></div>
    <div class="tv-med-dose"><strong>${escapeHtml(drug.dose)}</strong><span>${escapeHtml(drug.shortNote)}</span></div>
  </article>`;
}

function renderIdle() {
  displayMode = 'idle';
  activeReminder = null;
  alertScreen.hidden = true;
  idleScreen.hidden = false;
  const state = loadState();
  const schedule = getSchedule(state);
  const takenToday = state.taken[todayKey()] || {};
  const next = getNextDose(state, schedule);
  if (!schedule.length) {
    nextDose.innerHTML = `<div class="empty-next"><h1>还没有安排药</h1><p>在本机浏览器的「家人管理」安排药单，再回到这里查看提醒。</p><a href="index.html#manage">去家人管理</a></div>`;
  } else if (schedule.every(item => isSlotComplete(item, takenToday[item.slot]))) {
    nextDose.innerHTML = `<div class="all-done"><h1>今天的药都吃完了</h1><p>好好休息，明天这里会接着提醒。</p></div>`;
  } else if (next) {
    nextDose.innerHTML = `<div class="next-label">${icon('clock')}下一次吃药</div>
      <div class="next-heading"><h1>${next.item.time}</h1><span>${next.dayLabel} · ${next.item.name} · ${next.item.drugs.length} 种药</span></div>
      <div class="tv-med-list">${next.item.drugs.map(drug => medicineCard(drug, state)).join('')}</div>`;
  }
  const completed = schedule.flatMap(item => item.drugs.filter(drug => isDrugTaken(takenToday[item.slot], drug.id)).map(drug => ({ drug, record: takenToday[item.slot] })));
  completedDoses.innerHTML = completed.length ? `<span class="completed-title">今天已经吃过</span>${completed.map(({ drug, record }) => {
    const time = new Date(getTakenAt(record, drug.id)).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    return `<span class="completed-chip">${icon('check')}${escapeHtml(drug.name)} ${time} 已吃</span>`;
  }).join('')}` : '';
}

function getActiveDose(state = loadState(), now = new Date()) {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const dateKey = todayKey(now);
  const items = pendingDoses(state, getSchedule(state), dateKey).filter(entry => {
    const start = minutesOf(entry.time);
    return currentMinutes >= start && currentMinutes < start + 30;
  });
  return groupDoses(items, dateKey);
}

function notifyMissedDoses(state, now) {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const dateKey = todayKey(now);
  pendingDoses(state, getSchedule(state), dateKey).forEach(item => {
    if (currentMinutes >= minutesOf(item.time) + 30) window.NianYaoWeChatDemo.sendMissed(item, dateKey);
  });
}

function checkReminder(refresh = false) {
  const now = new Date();
  const state = loadState();
  const active = getActiveDose(state, now);
  const dateChanged = !demoMode && activeReminder && activeReminder.dateKey !== todayKey(now);
  if (demoMode && !active) return;
  const wasDemo = demoMode;
  if (wasDemo) {
    stopPlayback();
    demoMode = false;
    showToast('正式提醒优先，演示已停止，未记录演示服药。');
  }
  notifyMissedDoses(state, now);
  if (active) {
    if (refresh || wasDemo || displayMode !== 'alert' || !sameDose(activeReminder, active)) enterAlert(active, false, false);
  } else if (displayMode === 'alert') {
    stopPlayback();
    renderIdle();
  } else {
    renderIdle();
  }
  if (dateChanged) showToast('日期已变更，已刷新今天的提醒，请核对后再确认。');
}

function enterAlert(item, demo = false, userInitiated = false) {
  displayMode = 'alert';
  activeReminder = item;
  demoMode = demo;
  idleScreen.hidden = true;
  alertScreen.hidden = false;
  document.querySelector('#alert-slot-name').textContent = `${item.name} · ${item.time}`;
  document.querySelector('#alert-time').textContent = `${item.hint}，一共 ${item.drugs.length} 种药。吃完点一下“这一顿吃过了”。`;
  const state = loadState();
  document.querySelector('#alert-medicines').innerHTML = item.drugs.map(drug => `<article class="alert-med">
    <span class="tv-med-photo">${state.photos[drug.id] ? `<img src="${state.photos[drug.id]}" alt="${escapeHtml(drug.name)}药盒">` : `<span class="drug-placeholder" aria-hidden="true"><b>${escapeHtml(drug.name.slice(0, 1))}</b><small>未拍照</small></span>`}</span>
    <div class="alert-med-info"><h2>${escapeHtml(drug.name)}</h2>${drug.spec ? `<p class="alert-med-spec">${escapeHtml(drug.spec)}</p>` : ''}</div>
    <div class="alert-med-directions"><strong>${escapeHtml(drug.dose)}</strong><p>${escapeHtml(drug.shortNote)}</p></div>
  </article>`).join('');
  document.querySelector('#exit-demo').hidden = !demo;
  document.querySelector('#demo-mode-note').hidden = !demo;
  document.querySelector('#mark-taken').innerHTML = `${icon('check')}<span>这一顿吃过了${demo ? '<small>仅结束演示</small>' : ''}</span>`;
  playbackStatus.textContent = '';
  if (!demo) item.items.forEach(entry => window.NianYaoWeChatDemo.sendDoseDue(entry, item.dateKey));
  playReminderSequence(item, userInitiated);
}

function renderSoundToggle() {
  soundToggle.classList.toggle('enabled', soundEnabled);
  soundToggle.setAttribute('aria-pressed', String(soundEnabled));
  soundToggle.querySelector('span').textContent = soundPending ? '开启中 · 取消' : soundEnabled ? '声音已开 · 关闭' : '声音已关 · 开启';
}

async function enableSound(playTest = false) {
  if (soundMuted) return false;
  const token = ++soundRequestToken;
  soundPending = true;
  renderSoundToggle();
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      showToast('这个浏览器不能播放提示音，请换新版浏览器。');
      return false;
    }
    audioContext = audioContext || new AudioContextClass();
    await audioContext.resume();
    if (token !== soundRequestToken) return false;
    soundEnabled = audioContext.state === 'running';
    if (soundEnabled && playTest) playTone(audioContext.currentTime, 660, .12);
    return soundEnabled;
  } catch {
    if (token !== soundRequestToken) return false;
    soundEnabled = false;
    showToast('声音还没打开，请再点一次右上角的开声音。');
    return false;
  } finally {
    if (token === soundRequestToken) {
      soundPending = false;
      renderSoundToggle();
    }
  }
}

function toggleSound() {
  if (soundEnabled || soundPending) {
    soundRequestToken += 1;
    soundEnabled = false;
    soundPending = false;
    soundMuted = true;
    stopPlayback();
    renderSoundToggle();
    playbackStatus.textContent = '声音已关闭，大屏文字提醒仍会显示。';
    showToast('声音已关闭，大屏文字提醒仍会显示。');
  } else {
    soundMuted = false;
    enableSound(true);
  }
}

function playTone(start, frequency, duration) {
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.24, start + .025);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  const tone = { oscillator, gain };
  activeTones.add(tone);
  oscillator.onended = () => {
    oscillator.disconnect();
    gain.disconnect();
    activeTones.delete(tone);
  };
  oscillator.start(start);
  oscillator.stop(start + duration + .03);
}

async function playBeeps() {
  if (!soundEnabled || !audioContext || audioContext.state !== 'running') return false;
  const start = audioContext.currentTime + .05;
  playTone(start, 660, .18);
  playTone(start + .45, 660, .18);
  playTone(start + .9, 880, .24);
  await wait(1400);
  return true;
}

function wait(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

async function playReminderSequence(item, userInitiated = false) {
  stopPlayback();
  const token = playbackToken;
  if (soundMuted) {
    playbackStatus.textContent = '声音已关闭，需要收听请先点右上角开启声音。';
    return;
  }
  playbackInProgress = true;
  setListenButton(true);
  let completed = false;
  try {
    await enableSound(false);
    if (token !== playbackToken) return;
    if (!soundEnabled) {
      playbackStatus.textContent = '浏览器拦住了自动声音，请先点右上角“开声音”，再点“听提醒”。';
      return;
    }
    playbackStatus.textContent = '先听三声提示音，接着是吃药提醒。';
    const beepsPlayed = await playBeeps();
    if (token !== playbackToken) return;
    if (!beepsPlayed) {
      playbackStatus.textContent = '提示音未能播放，请再点一次“听提醒”。';
      return;
    }
    const state = loadState();
    for (const drug of item.drugs) {
      if (token !== playbackToken) return;
      const recording = state.recordings[drug.id];
      let played;
      if (recording?.data) {
        playbackStatus.textContent = `正在播放家人录音：${drug.name}`;
        played = await playAudioData(recording.data, token);
      } else {
        playbackStatus.textContent = `正在读：${drug.name}，${drug.dose}`;
        played = await speakText(`该吃${drug.name}了。${drug.dose}。${drug.shortNote}。`, token);
      }
      if (token !== playbackToken) return;
      if (!played) {
        playbackStatus.textContent = recording?.data ? '录音没有放出来，请再点一次“听提醒”。' : '未能朗读提醒，请再点一次“听提醒”重试。';
        return;
      }
    }
    completed = true;
  } catch {
    if (token === playbackToken) playbackStatus.textContent = '声音未能播放，请再点一次“听提醒”重试。';
  } finally {
    if (token === playbackToken) {
      playbackInProgress = false;
      setListenButton(false);
      if (completed) playbackStatus.textContent = '提醒播完了。吃过后，点“这一顿吃过了”。';
    }
  }
}

function playAudioData(data, token) {
  return new Promise(resolve => {
    if (token !== playbackToken) {
      resolve(false);
      return;
    }
    const audio = new Audio(data);
    tvAudio = audio;
    const finish = result => {
      audio.onended = null;
      audio.onerror = null;
      if (tvAudio === audio) tvAudio = null;
      if (cancelPlayback === cancel) cancelPlayback = null;
      resolve(result && token === playbackToken);
    };
    const cancel = () => finish(false);
    cancelPlayback = cancel;
    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);
    try {
      audio.play().catch(() => finish(false));
    } catch {
      finish(false);
    }
  });
}

function speakText(text, token) {
  return new Promise(resolve => {
    if (!window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function' || token !== playbackToken) {
      resolve(false);
      return;
    }
    let utterance;
    const finish = result => {
      if (utterance) {
        utterance.onend = null;
        utterance.onerror = null;
      }
      if (cancelPlayback === cancel) cancelPlayback = null;
      resolve(result && token === playbackToken);
    };
    const cancel = () => finish(false);
    try {
      utterance = new window.SpeechSynthesisUtterance(text);
      utterance.lang = 'zh-CN';
      utterance.rate = .85;
      const voice = window.speechSynthesis.getVoices().find(item => item.lang.toLowerCase().startsWith('zh'));
      if (voice) utterance.voice = voice;
      utterance.onend = () => finish(true);
      utterance.onerror = () => finish(false);
      cancelPlayback = cancel;
      window.speechSynthesis.speak(utterance);
    } catch {
      finish(false);
    }
  });
}

function setListenButton(playing) {
  listenButton.innerHTML = playing ? `${icon('stop')}<span>停止声音</span>` : `${icon('volume')}<span>听提醒</span>`;
}

function stopPlayback() {
  playbackToken += 1;
  playbackInProgress = false;
  activeTones.forEach(({ oscillator, gain }) => {
    oscillator.stop();
    gain.disconnect();
  });
  activeTones.clear();
  if (tvAudio) {
    tvAudio.pause();
    tvAudio = null;
  }
  if (cancelPlayback) cancelPlayback();
  if (window.speechSynthesis) window.speechSynthesis.cancel();
  setListenButton(false);
}

function refreshReminder(message) {
  stopPlayback();
  updateClock();
  renderIdle();
  checkReminder();
  showToast(message);
}

function markTaken() {
  if (!activeReminder) return;
  if (demoMode) {
    stopPlayback();
    demoMode = false;
    renderIdle();
    showToast('演示已结束，真实药量和服药记录没有改变。');
    checkReminder();
    return;
  }
  const shown = activeReminder;
  const dateMessage = '日期已变更，旧提醒未确认；已刷新今天的提醒，请重新核对。';
  if (shown.dateKey !== todayKey()) {
    refreshReminder(dateMessage);
    return;
  }
  const receipts = [];
  const stockEvents = [];
  let refusal = '';
  try {
    updateState(state => {
      const now = new Date();
      if (shown.dateKey !== todayKey(now)) refusal = dateMessage;
      const current = getActiveDose(state, now);
      if (!refusal && !sameDose(shown, current)) refusal = '待服药单或提醒时间已变化，本次未确认；已刷新，请核对屏幕后再点。';
      if (refusal) throw new Error(refusal);
      current.items.forEach(item => {
        const result = recordTaken(state, item.slot, now);
        stockEvents.push(...result.stockEvents);
        const takenAt = getTakenAt(state.taken[shown.dateKey]?.[item.slot]);
        if (takenAt && result.takenDrugs.length) receipts.push({ item: { ...item, drugs: result.takenDrugs }, takenAt });
      });
    });
  } catch {
    if (refusal) refreshReminder(refusal);
    else showToast('服药记录未保存，请重试，提醒将继续保留。');
    return;
  }
  receipts.forEach(({ item, takenAt }) => window.NianYaoWeChatDemo.sendTaken(item, takenAt, shown.dateKey));
  window.NianYaoWeChatDemo.sendStockEvents(stockEvents, shown.dateKey);
  stopPlayback();
  renderIdle();
  checkReminder();
  showToast(stockEvents.length ? '这一顿已记好，药量已扣减，请留意备药。' : '这一顿已记好，药量已更新，不再重复提醒。');
}

soundToggle.addEventListener('click', toggleSound);
listenButton.addEventListener('click', () => {
  if (playbackInProgress) {
    stopPlayback();
    playbackStatus.textContent = '声音已停。';
    return;
  }
  const item = activeReminder;
  if (!demoMode) checkReminder();
  if (item && item === activeReminder) playReminderSequence(item, true);
});
document.querySelector('#mark-taken').addEventListener('click', markTaken);
document.querySelector('#demo-button').addEventListener('click', () => {
  const state = loadState();
  const schedule = getSchedule(state);
  if (!schedule.length) {
    showToast('先在主页加入一种药，再来演示提醒。');
    return;
  }
  const next = getNextDose(state, schedule);
  enterAlert(next.item, true, true);
});
document.querySelector('#exit-demo').addEventListener('click', () => {
  stopPlayback();
  demoMode = false;
  renderIdle();
  checkReminder();
});
window.addEventListener('storage', event => {
  if (event.key === 'nianyao-state-v1' || event.key === null) checkReminder(true);
});
function resumeReminder() {
  updateClock();
  checkReminder();
}
window.addEventListener('focus', resumeReminder);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) resumeReminder();
});
window.addEventListener('wechat-demo:error', event => showToast(event.detail.message));
window.addEventListener('beforeunload', stopPlayback);

renderIdle();
updateClock();
checkReminder();
setInterval(updateClock, 1000);
setInterval(checkReminder, 10000);
})();
