/* =====================================================================
   RetroDüzen '96 — Kişisel Hayat Ve Ders İşletim Sistemi (app.js)
   Tamamen Statik • GitHub Pages Uyumlu • LocalStorage + IndexedDB
   ===================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'retroDuzen96_state_v1';
  const DAYS_TR = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
  const DEFAULT_BANNERS = [
    'assets/tema-4.jpg',
    'assets/tema-3.jpg',
    'assets/tema-5.jpg',
    'assets/tema-1.jpg',
    'assets/tema-2.jpg'
  ];


  const DEFAULT_STATE = {
    profile: {
      name: 'Çağatay',
      role: 'Bilgisayar Mühendisliği • Düzen Modu',
      motto: 'Küçük Adımlar, Büyük Düzen Kurar.',
      pfp: 'assets/tema-2.jpg',
      banner: 'assets/tema-4.jpg',
      pin: ''
    },
    settings: {
      theme: 'adacayi',
      crt: false,
      titleCase: true
    },
    tasks: [
      { id: 't1', title: 'Günün Ders Tekrarını 45 Dakika Yap', category: 'Ders', priority: 'Yüksek', time: '19:00', done: false },
      { id: 't2', title: 'Masayı Toparla Ve Yarının Planını Yaz', category: 'Hayat', priority: 'Orta', time: '22:00', done: false }
    ],
    habits: [
      { id: 'h1', name: '2 Litre Su İçmek', streak: 1, lastDoneDate: '' },
      { id: 'h2', name: 'En Az 1 Pomodoro Ders Çalışmak', streak: 1, lastDoneDate: '' },
      { id: 'h3', name: 'Düzenli Uyku Saatine Uymak', streak: 0, lastDoneDate: '' },
      { id: 'h4', name: '20 Dakika Yürüyüş Veya Egzersiz', streak: 0, lastDoneDate: '' }
    ],
    mood: { date: '', value: '' },
    scratchpad: '',
    schedule: [],
    notes: [
      {
        id: 'n1',
        title: 'Hoş Geldin — Not Sistemi Rehberi',
        course: 'Genel',
        content: 'Ders Notlarını Buraya Düzenli Şekilde Kaydedebilir, Tahta Fotoğraflarını Nota Ekleyebilir Ve İstediğin Zaman .Txt Olarak İndirebilirsin.',
        pinned: true,
        imageId: null,
        updatedAt: Date.now()
      }
    ],
    exams: [],
    grades: [],
    studyLogs: [], // { id, date: 'YYYY-MM-DD', minutes, subject, mode, ts }
    dailyMinutes: {}, // { 'YYYY-MM-DD': totalMinutes }
    budgetLimit: 5000,
    transactions: [],
    mediaList: []
  };

  let state = loadState();
  let mediaDB = null;
  let currentTaskFilter = 'all';
  let currentTxFilter = 'all';
  let currentMediaFilter = 'all';
  let currentNoteImageId = null;

  // ===================================================================
  // HELPERS
  // ===================================================================
  const $ = (id) => document.getElementById(id);
  const uid = () => 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);

  function todayKey(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getTodayNameTR() {
    const jsDay = new Date().getDay(); // 0=Sun..6=Sat
    return DAYS_TR[jsDay === 0 ? 6 : jsDay - 1];
  }

  function escapeHTML(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_STATE);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_STATE),
        ...parsed,
        profile: { ...DEFAULT_STATE.profile, ...(parsed.profile || {}) },
        settings: { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) }
      };
    } catch {
      return structuredClone(DEFAULT_STATE);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error('LocalStorage kayıt hatası:', err);
      showToast('Depolama Alanı Dolu Olabilir!');
    }
  }

  // ===================================================================
  // INDEXEDDB FOR LARGE IMAGES (PFP, GALLERY, NOTE IMAGES)
  // ===================================================================
  function openMediaDB() {
    return new Promise((resolve) => {
      if (!window.indexedDB) return resolve(null);
      const req = indexedDB.open('RetroDuzenMediaDB', 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('images')) {
          db.createObjectStore('images', { keyPath: 'id' });
        }
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = () => resolve(null);
    });
  }

  function dbPutImage(record) {
    return new Promise((resolve, reject) => {
      if (!mediaDB) return resolve();
      const tx = mediaDB.transaction('images', 'readwrite');
      tx.objectStore('images').put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = (e) => reject(e);
    });
  }

  function dbGetImage(id) {
    return new Promise((resolve) => {
      if (!mediaDB || !id) return resolve(null);
      const tx = mediaDB.transaction('images', 'readonly');
      const req = tx.objectStore('images').get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  }

  function dbGetAllImages() {
    return new Promise((resolve) => {
      if (!mediaDB) return resolve([]);
      const tx = mediaDB.transaction('images', 'readonly');
      const req = tx.objectStore('images').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  }

  function dbDeleteImage(id) {
    return new Promise((resolve) => {
      if (!mediaDB || !id) return resolve();
      const tx = mediaDB.transaction('images', 'readwrite');
      tx.objectStore('images').delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  function readFileAsDataURL(file, maxDim = 1200) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = (e) => {
        const img = new Image();
        img.onerror = () => resolve(e.target.result);
        img.onload = () => {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.84));
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // ===================================================================
  // NAVIGATION & THEME & PROFILE
  // ===================================================================
  function switchSection(sectionId) {
    document.querySelectorAll('.page-section').forEach((s) => s.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach((b) => b.classList.remove('active'));
    const target = $('sec-' + sectionId);
    if (target) target.classList.add('active');
    const navBtn = document.querySelector(`.nav-item[data-section="${sectionId}"]`);
    if (navBtn) navBtn.classList.add('active');
    $('sidebar').classList.remove('open');
  }

  function applySettings() {
    document.body.setAttribute('data-theme', state.settings.theme || 'adacayi');
    document.body.classList.toggle('crt-on', !!state.settings.crt);
    document.body.classList.toggle('title-case-mode', state.settings.titleCase !== false);
    $('toggleCrt').checked = !!state.settings.crt;
    $('toggleTitleCase').checked = state.settings.titleCase !== false;
  }

  async function resolveMediaSrc(val, fallback) {
    if (!val) return fallback;
    if (val.startsWith('idb:')) {
      const rec = await dbGetImage(val.slice(4));
      return rec ? rec.src : fallback;
    }
    return val;
  }

  async function renderProfile() {
    const p = state.profile;
    const pfpSrc = await resolveMediaSrc(p.pfp, 'assets/tema-2.jpg');
    const bannerSrc = await resolveMediaSrc(p.banner, 'assets/tema-4.jpg');

    $('sidebarPfp').src = pfpSrc;
    $('heroPfp').src = pfpSrc;
    $('settingsPfpPreview').src = pfpSrc;
    $('lockPfp').src = pfpSrc;

    $('heroBanner').style.backgroundImage = `url('${bannerSrc}')`;

    $('sidebarName').textContent = p.name || 'Kullanıcı';
    $('sidebarRole').textContent = p.role || 'Düzen Modu';
    $('heroTitle').textContent = `Hoş Geldin, ${p.name || 'Kullanıcı'}`;
    $('heroMotto').textContent = p.motto || 'Küçük Adımlar, Büyük Düzen Kurar.';
    $('lockName').textContent = p.name || 'Kullanıcı';

    $('profNameInput').value = p.name || '';
    $('profRoleInput').value = p.role || '';
    $('profMottoInput').value = p.motto || '';
    $('profPinInput').value = p.pin || '';

    $('lockNowBtn').classList.toggle('hidden', !p.pin);
  }

  function updateClock() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    $('sidebarClock').textContent = `${hh}:${mm}:${ss}`;
    $('mobileClock').textContent = `${hh}:${mm}`;

    const dateStr = now.toLocaleDateString('tr-TR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
    $('sidebarDate').textContent = dateStr;

    const hr = now.getHours();
    let greet = 'İyi Geceler';
    if (hr >= 6 && hr < 12) greet = 'Günaydın';
    else if (hr >= 12 && hr < 18) greet = 'İyi Günler';
    else if (hr >= 18 && hr < 23) greet = 'İyi Akşamlar';
    $('heroGreeting').textContent = `${greet} • ${dateStr}`;
  }

  // ===================================================================
  // TASKS, HABITS & MOOD
  // ===================================================================
  function renderTasks() {
    const total = state.tasks.length;
    const doneCount = state.tasks.filter((t) => t.done).length;
    const pct = total ? Math.round((doneCount / total) * 100) : 0;

    $('kpiTasks').textContent = `${doneCount} / ${total}`;
    $('kpiTasksBar').style.width = `${pct}%`;

    // Dashboard list (up to 6 pending/recent)
    const dashList = $('dashTaskList');
    dashList.innerHTML = '';
    const dashItems = [...state.tasks].sort((a, b) => Number(a.done) - Number(b.done)).slice(0, 6);
    if (!dashItems.length) {
      dashList.innerHTML = '<li class="muted-text">Bugün İçin Henüz Plan Eklenmedi.</li>';
    } else {
      dashItems.forEach((t) => dashList.appendChild(createTaskElement(t, true)));
    }

    // Full list with filters
    const fullList = $('fullTaskList');
    fullList.innerHTML = '';
    const filtered = state.tasks.filter((t) => {
      if (currentTaskFilter === 'pending') return !t.done;
      if (currentTaskFilter === 'done') return t.done;
      if (currentTaskFilter === 'Ders' || currentTaskFilter === 'Hayat') return t.category === currentTaskFilter;
      return true;
    });
    if (!filtered.length) {
      fullList.innerHTML = '<li class="muted-text">Bu Filtrede Görev Bulunmuyor.</li>';
    } else {
      filtered.forEach((t) => fullList.appendChild(createTaskElement(t, false)));
    }
  }

  function createTaskElement(task, compact) {
    const li = document.createElement('li');
    li.className = 'task-item' + (task.done ? ' done' : '');
    const prioClass = task.priority === 'Yüksek' ? 'high' : task.priority === 'Düşük' ? 'low' : 'med';

    li.innerHTML = `
      <div class="task-left">
        <input type="checkbox" class="task-check" ${task.done ? 'checked' : ''} />
        <div>
          <div class="task-text">${escapeHTML(task.title)}</div>
          ${compact ? '' : `
            <div class="task-meta">
              <span class="tag">${escapeHTML(task.category)}</span>
              <span class="tag ${prioClass}">${escapeHTML(task.priority)}</span>
              ${task.time ? `<span class="tag">◷ ${escapeHTML(task.time)}</span>` : ''}
            </div>
          `}
        </div>
      </div>
      <button class="retro-btn xs" title="Sil">×</button>
    `;

    li.querySelector('.task-check').addEventListener('change', (e) => {
      task.done = e.target.checked;
      saveState();
      renderTasks();
    });

    li.querySelector('button').addEventListener('click', () => {
      state.tasks = state.tasks.filter((x) => x.id !== task.id);
      saveState();
      renderTasks();
    });
    return li;
  }

  function renderHabits() {
    const wrap = $('habitList');
    wrap.innerHTML = '';
    const today = todayKey();
    if (!state.habits.length) {
      wrap.innerHTML = '<p class="muted-text">Henüz Alışkanlık Eklenmedi.</p>';
      return;
    }
    state.habits.forEach((h) => {
      const doneToday = h.lastDoneDate === today;
      const div = document.createElement('div');
      div.className = 'habit-item';
      div.innerHTML = `
        <div class="task-left">
          <input type="checkbox" class="task-check" ${doneToday ? 'checked' : ''} />
          <div>
            <div class="habit-name">${escapeHTML(h.name)}</div>
            <div class="muted-text">Seri: ${h.streak} Gün</div>
          </div>
        </div>
        <button class="retro-btn xs" title="Sil">×</button>
      `;
      div.querySelector('.task-check').addEventListener('change', (e) => {
        if (e.target.checked) {
          h.lastDoneDate = today;
          h.streak = (h.streak || 0) + 1;
          showToast('Harika! Zincir Devam Ediyor.');
        } else {
          h.lastDoneDate = '';
          h.streak = Math.max(0, (h.streak || 1) - 1);
        }
        saveState();
        renderHabits();
      });
      div.querySelector('button').addEventListener('click', () => {
        state.habits = state.habits.filter((x) => x.id !== h.id);
        saveState();
        renderHabits();
      });
      wrap.appendChild(div);
    });
  }

  function renderMood() {
    const today = todayKey();
    const activeMood = state.mood && state.mood.date === today ? state.mood.value : '';
    document.querySelectorAll('.mood-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mood === activeMood);
    });
    $('moodStatusText').textContent = activeMood
      ? `Bugünkü Ruh Halin Kaydedildi: ${activeMood}`
      : 'Bugünkü Enerjini Seçerek Kaydet.';
  }

  // ===================================================================
  // ACCURATE TIMESTAMP-BASED POMODORO & TIMER + WEB AUDIO SYNTH
  // ===================================================================
  const timer = {
    mode: 'pomodoro', // pomodoro | deep | custom | stopwatch
    phase: 'focus',   // focus | break
    durationMs: 25 * 60 * 1000,
    remainingMs: 25 * 60 * 1000,
    elapsedMs: 0,
    running: false,
    startedAt: 0,
    intervalId: null
  };

  function formatMs(ms) {
    const totalSec = Math.max(0, Math.round(ms / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function setTimerMode(mode) {
    stopTimerInterval();
    timer.mode = mode;
    timer.phase = 'focus';
    timer.elapsedMs = 0;
    timer.running = false;

    document.querySelectorAll('.mode-tab').forEach((b) => b.classList.toggle('active', b.dataset.timerMode === mode));
    $('customTimerRow').classList.toggle('hidden', mode !== 'custom');

    if (mode === 'pomodoro') {
      timer.durationMs = 25 * 60 * 1000;
      $('timerModeBadge').textContent = 'Pomodoro 25/5';
      $('timerPhaseLabel').textContent = 'Odaklanma Zamanı';
    } else if (mode === 'deep') {
      timer.durationMs = 50 * 60 * 1000;
      $('timerModeBadge').textContent = 'Derin Odak 50/10';
      $('timerPhaseLabel').textContent = 'Derin Odaklanma';
    } else if (mode === 'custom') {
      const m = Math.max(1, parseInt($('customMinutesInput').value, 10) || 35);
      timer.durationMs = m * 60 * 1000;
      $('timerModeBadge').textContent = `Özel (${m} Dk)`;
      $('timerPhaseLabel').textContent = 'Özel Geri Sayım';
    } else {
      timer.durationMs = 0;
      $('timerModeBadge').textContent = 'Kronometre';
      $('timerPhaseLabel').textContent = 'Serbest Çalışma Sayacı';
    }

    timer.remainingMs = timer.durationMs;
    updateTimerUI();
  }

  function stopTimerInterval() {
    if (timer.intervalId) {
      clearInterval(timer.intervalId);
      timer.intervalId = null;
    }
    timer.running = false;
    $('timerStartBtn').classList.remove('hidden');
    $('timerPauseBtn').classList.add('hidden');
  }

  function startTimer() {
    if (timer.running) return;
    timer.running = true;
    timer.startedAt = Date.now();
    $('timerStartBtn').classList.add('hidden');
    $('timerPauseBtn').classList.remove('hidden');
    $('cassetteStatus').textContent = 'Odak Kaydı Devam Ediyor...';

    timer.intervalId = setInterval(() => {
      const now = Date.now();
      const delta = now - timer.startedAt;
      timer.startedAt = now;

      if (timer.mode === 'stopwatch') {
        timer.elapsedMs += delta;
        updateTimerUI();
      } else {
        timer.remainingMs -= delta;
        timer.elapsedMs += delta;
        if (timer.remainingMs <= 0) {
          timer.remainingMs = 0;
          updateTimerUI();
          onTimerComplete();
        } else {
          updateTimerUI();
        }
      }
    }, 250);
  }

  function pauseTimer() {
    stopTimerInterval();
    $('cassetteStatus').textContent = 'Sayaç Duraklatıldı';
  }

  function resetTimer() {
    setTimerMode(timer.mode);
    $('cassetteStatus').textContent = 'Bugün İçin Hazırsın';
  }

  function updateTimerUI() {
    if (timer.mode === 'stopwatch') {
      $('timerDisplay').textContent = formatMs(timer.elapsedMs);
      $('timerProgress').style.width = '100%';
    } else {
      $('timerDisplay').textContent = formatMs(timer.remainingMs);
      const pct = timer.durationMs > 0 ? Math.max(0, (timer.remainingMs / timer.durationMs) * 100) : 0;
      $('timerProgress').style.width = `${pct}%`;
    }
    if (timer.running) {
      document.title = `(${$('timerDisplay').textContent}) RetroDüzen '96`;
    } else {
      document.title = "RetroDüzen '96 — Kişisel Ders Ve Hayat Paneli";
    }
  }

  function playRetroChime() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.14, ctx.currentTime + idx * 0.18);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.18 + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.18);
        osc.stop(ctx.currentTime + idx * 0.18 + 0.36);
      });
    } catch {}
  }

  function logStudyMinutes(minutes) {
    const mins = Math.max(1, Math.round(minutes));
    const subject = $('timerSubjectInput').value.trim() || 'Genel Çalışma';
    const dKey = todayKey();
    state.studyLogs.unshift({
      id: uid(),
      date: dKey,
      minutes: mins,
      subject,
      mode: timer.mode,
      ts: Date.now()
    });
    state.dailyMinutes[dKey] = (state.dailyMinutes[dKey] || 0) + mins;
    saveState();
    renderStudyStats();
    renderHeatmap();
    showToast(`${mins} Dakika Odak Kaydedildi (${subject})`);
  }

  function onTimerComplete() {
    stopTimerInterval();
    playRetroChime();

    if (timer.phase === 'focus') {
      const mins = Math.round(timer.durationMs / 60000);
      logStudyMinutes(mins);

      if (timer.mode === 'pomodoro' || timer.mode === 'deep') {
        timer.phase = 'break';
        timer.durationMs = (timer.mode === 'deep' ? 10 : 5) * 60 * 1000;
        timer.remainingMs = timer.durationMs;
        $('timerPhaseLabel').textContent = 'Mola Zamanı — Biraz Nefes Al';
        updateTimerUI();
        showToast('Odak Bitti! Mola Zamanı.');
      } else {
        resetTimer();
      }
    } else {
      timer.phase = 'focus';
      setTimerMode(timer.mode);
      showToast('Mola Bitti! Yeni Tura Hazırsın.');
    }
  }

  function renderStudyStats() {
    const today = todayKey();
    const todayLogs = state.studyLogs.filter((l) => l.date === today);
    const totalToday = state.dailyMinutes[today] || 0;

    $('kpiFocusMins').textContent = `${totalToday} Dk`;
    $('kpiFocusSessions').textContent = `${todayLogs.length} Tamamlanan Oturum`;
    $('todayFocusTotalBadge').textContent = `${totalToday} Dk`;

    // Calculate streak
    let streak = 0;
    const d = new Date();
    for (let i = 0; i < 365; i++) {
      const k = todayKey(d);
      if ((state.dailyMinutes[k] || 0) > 0) {
        streak++;
      } else if (i > 0) {
        break;
      }
      d.setDate(d.getDate() - 1);
    }
    $('kpiStreak').textContent = `${streak} Gün`;

    const list = $('sessionLogList');
    list.innerHTML = '';
    if (!todayLogs.length) {
      list.innerHTML = '<li class="muted-text">Bugün Henüz Tamamlanan Odak Oturumu Yok.</li>';
      return;
    }
    todayLogs.slice(0, 10).forEach((l) => {
      const li = document.createElement('li');
      li.className = 'task-item';
      const timeStr = new Date(l.ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
      li.innerHTML = `
        <div>
          <div class="task-text">${escapeHTML(l.subject)}</div>
          <div class="muted-text">${timeStr}</div>
        </div>
        <span class="mono-badge">${l.minutes} Dk</span>
      `;
      list.appendChild(li);
    });
  }

  // Web Audio API 90s Ambient Sound Generator (Offline)
  let ambCtx = null;
  let ambNode = null;
  let ambGain = null;

  function setAmbientSound(type) {
    document.querySelectorAll('.ambient-btn').forEach((b) => b.classList.toggle('active', b.dataset.sound === type));
    if (ambNode) {
      try { ambNode.stop(); } catch {}
      ambNode = null;
    }
    if (type === 'none') {
      $('ambientStatus').textContent = 'Kapalı';
      return;
    }
    try {
      if (!ambCtx) ambCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (ambCtx.state === 'suspended') ambCtx.resume();

      const bufferSize = ambCtx.sampleRate * 3;
      const buffer = ambCtx.createBuffer(1, bufferSize, ambCtx.sampleRate);
      const data = buffer.getChannelData(0);

      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        if (type === 'brown') {
          data[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = data[i];
          data[i] *= 3.2;
        } else if (type === 'pink') {
          data[i] = (lastOut + 0.08 * white) / 1.08;
          lastOut = data[i];
          data[i] *= 1.8;
        } else {
          data[i] = (lastOut + 0.012 * white) / 1.012;
          lastOut = data[i];
          data[i] *= 2.5 * (0.7 + 0.3 * Math.sin(i / 22000));
        }
      }

      const src = ambCtx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = ambCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = type === 'pink' ? 1100 : type === 'brown' ? 480 : 320;

      ambGain = ambCtx.createGain();
      ambGain.gain.value = parseFloat($('ambientVolume').value) || 0.25;

      src.connect(filter);
      filter.connect(ambGain);
      ambGain.connect(ambCtx.destination);
      src.start();
      ambNode = src;

      const labels = { brown: 'Kaset Cızırtısı', pink: 'Soluk Yağmur', wind: 'Gece Rüzgarı' };
      $('ambientStatus').textContent = labels[type] || 'Açık';
    } catch (e) {
      showToast('Tarayıcı Ses Motoru Başlatılamadı.');
    }
  }

  // ===================================================================
  // 12-WEEK RETRO HEATMAP
  // ===================================================================
  function renderHeatmap() {
    const grid = $('heatmapGrid');
    grid.innerHTML = '';
    let totalAll = 0;
    Object.values(state.dailyMinutes).forEach((v) => { totalAll += v || 0; });
    $('heatmapTotalBadge').textContent = `Toplam: ${totalAll} Dk`;

    const today = new Date();
    const start = new Date(today);
    start.setDate(today.getDate() - 83); // 12 weeks = 84 days

    for (let w = 0; w < 12; w++) {
      const weekEl = document.createElement('div');
      weekEl.className = 'hm-week';
      for (let d = 0; d < 7; d++) {
        const cur = new Date(start);
        cur.setDate(start.getDate() + w * 7 + d);
        const key = todayKey(cur);
        const mins = state.dailyMinutes[key] || 0;
        let lv = 0;
        if (mins >= 120) lv = 4;
        else if (mins >= 60) lv = 3;
        else if (mins >= 30) lv = 2;
        else if (mins > 0) lv = 1;

        const cell = document.createElement('div');
        cell.className = `hm-cell lv-${lv}`;
        cell.title = `${key}: ${mins} Dakika Odak`;
        weekEl.appendChild(cell);
      }
      grid.appendChild(weekEl);
    }
  }

  // ===================================================================
  // WEEKLY TIMETABLE
  // ===================================================================
  function renderSchedule() {
    const grid = $('timetableGrid');
    grid.innerHTML = '';
    const todayName = getTodayNameTR();
    $('dashTodayName').textContent = todayName;

    DAYS_TR.forEach((day) => {
      const col = document.createElement('div');
      col.className = 'day-col' + (day === todayName ? ' today-col' : '');
      const items = state.schedule
        .filter((s) => s.day === day)
        .sort((a, b) => a.start.localeCompare(b.start));

      col.innerHTML = `
        <div class="day-col-head">
          <span>${day}</span>
          <span>${items.length} Ders</span>
        </div>
        <div class="day-col-body"></div>
      `;

      const body = col.querySelector('.day-col-body');
      if (!items.length) {
        body.innerHTML = '<div class="muted-text">Ders Yok</div>';
      } else {
        items.forEach((c) => {
          const card = document.createElement('div');
          card.className = `class-card c-${c.color || 'blue'}`;
          card.innerHTML = `
            <div class="class-top">
              <div class="class-title">${escapeHTML(c.course)}</div>
              <button class="retro-btn xs" title="Sil">×</button>
            </div>
            <div class="class-time">◷ ${escapeHTML(c.start)} – ${escapeHTML(c.end)}</div>
            ${c.room ? `<div class="muted-text">⌖ ${escapeHTML(c.room)}</div>` : ''}
            ${c.note ? `<div class="muted-text">${escapeHTML(c.note)}</div>` : ''}
          `;
          card.querySelector('button').addEventListener('click', () => {
            state.schedule = state.schedule.filter((x) => x.id !== c.id);
            saveState();
            renderSchedule();
          });
          body.appendChild(card);
        });
      }
      grid.appendChild(col);
    });

    // Dashboard Today's Classes
    const dashWrap = $('dashTodayClasses');
    dashWrap.innerHTML = '';
    const todayItems = state.schedule
      .filter((s) => s.day === todayName)
      .sort((a, b) => a.start.localeCompare(b.start));
    if (!todayItems.length) {
      dashWrap.innerHTML = '<p class="muted-text">Bugün İçin Kayıtlı Ders Bulunmuyor.</p>';
    } else {
      todayItems.forEach((c) => {
        const div = document.createElement('div');
        div.className = `class-card c-${c.color || 'blue'}`;
        div.innerHTML = `
          <div class="class-title">${escapeHTML(c.course)}</div>
          <div class="class-time">◷ ${escapeHTML(c.start)} – ${escapeHTML(c.end)} ${c.room ? '• ' + escapeHTML(c.room) : ''}</div>
        `;
        dashWrap.appendChild(div);
      });
    }
  }

  // ===================================================================
  // NOTES ARCHIVE (WITH INDEXEDDB IMAGE SUPPORT)
  // ===================================================================
  function renderNotesList() {
    const query = ($('noteSearchInput').value || '').toLowerCase();
    const catFilter = $('noteCategoryFilter').value;

    // Populate category dropdown
    const cats = [...new Set(state.notes.map((n) => n.course || 'Genel'))];
    const prevVal = catFilter;
    $('noteCategoryFilter').innerHTML = '<option value="all">Tüm Dersler / Kategoriler</option>' +
      cats.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');
    $('noteCategoryFilter').value = cats.includes(prevVal) ? prevVal : 'all';

    const activeCat = $('noteCategoryFilter').value;
    const filtered = state.notes
      .filter((n) => {
        const matchText = (n.title + ' ' + n.content + ' ' + n.course).toLowerCase().includes(query);
        const matchCat = activeCat === 'all' || (n.course || 'Genel') === activeCat;
        return matchText && matchCat;
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);

    const list = $('notesList');
    list.innerHTML = '';
    const activeId = $('noteEditId').value;

    if (!filtered.length) {
      list.innerHTML = '<p class="muted-text">Eşleşen Not Bulunamadı.</p>';
      return;
    }

    filtered.forEach((n) => {
      const item = document.createElement('div');
      item.className = 'note-list-item' + (n.id === activeId ? ' active' : '');
      item.innerHTML = `
        <div class="note-item-title">${n.pinned ? '★ ' : ''}${escapeHTML(n.title || 'Başlıksız Not')}</div>
        <div class="muted-text">${escapeHTML(n.course || 'Genel')} • ${new Date(n.updatedAt).toLocaleDateString('tr-TR')}</div>
      `;
      item.addEventListener('click', () => loadNoteIntoEditor(n.id));
      list.appendChild(item);
    });
  }

  async function loadNoteIntoEditor(noteId) {
    const note = state.notes.find((n) => n.id === noteId);
    if (!note) return;
    $('noteEditId').value = note.id;
    $('noteTitleInput').value = note.title || '';
    $('noteCourseInput').value = note.course || '';
    $('noteContentInput').value = note.content || '';
    $('pinNoteBtn').textContent = note.pinned ? '★ Sabitlendi' : '☆ Sabitle';
    $('noteEditorHeader').textContent = `Düzenleniyor: ${note.title || 'Not'}`;
    currentNoteImageId = note.imageId || null;

    if (currentNoteImageId) {
      const rec = await dbGetImage(currentNoteImageId);
      if (rec) {
        $('noteImagePreview').src = rec.src;
        $('noteImagePreviewWrap').classList.remove('hidden');
      } else {
        $('noteImagePreviewWrap').classList.add('hidden');
      }
    } else {
      $('noteImagePreviewWrap').classList.add('hidden');
    }
    updateNoteWordCount();
    renderNotesList();
  }

  function clearNoteEditor() {
    $('noteEditId').value = '';
    $('noteTitleInput').value = '';
    $('noteCourseInput').value = '';
    $('noteContentInput').value = '';
    $('pinNoteBtn').textContent = '☆ Sabitle';
    $('noteEditorHeader').textContent = 'Yeni Ders Notu';
    currentNoteImageId = null;
    $('noteImagePreviewWrap').classList.add('hidden');
    updateNoteWordCount();
    renderNotesList();
  }

  function updateNoteWordCount() {
    const txt = $('noteContentInput').value.trim();
    const words = txt ? txt.split(/\s+/).length : 0;
    $('noteMetaInfo').textContent = `${words} Kelime`;
  }

  // ===================================================================
  // EXAMS & LIVE COUNTDOWN
  // ===================================================================
  function getCountdownInfo(isoStr) {
    const diff = new Date(isoStr).getTime() - Date.now();
    if (diff <= 0) return { passed: true, days: 0, text: 'Sınav Tarihi Geçti' };
    const days = Math.floor(diff / 86400000);
    const hrs = Math.floor((diff % 86400000) / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    return {
      passed: false,
      days,
      urgent: days <= 3,
      text: `${days} Gün ${hrs} Saat ${mins} Dk Kaldı`
    };
  }

  function renderExams() {
    const sorted = [...state.exams].sort((a, b) => new Date(a.dateTime) - new Date(b.dateTime));
    const upcoming = sorted.filter((e) => new Date(e.dateTime).getTime() > Date.now());

    // KPI Nearest Exam
    if (upcoming.length) {
      const nearest = upcoming[0];
      const cd = getCountdownInfo(nearest.dateTime);
      $('kpiExamDays').textContent = `${cd.days} Gün`;
      $('kpiExamName').textContent = `${nearest.name} (${nearest.type})`;
    } else {
      $('kpiExamDays').textContent = '—';
      $('kpiExamName').textContent = 'Yaklaşan Sınav Yok';
    }

    // Dashboard Exam List
    const dashWrap = $('dashExamList');
    dashWrap.innerHTML = '';
    if (!upcoming.length) {
      dashWrap.innerHTML = '<p class="muted-text">Henüz Yaklaşan Sınav Eklenmedi.</p>';
    } else {
      upcoming.slice(0, 4).forEach((ex) => {
        const cd = getCountdownInfo(ex.dateTime);
        const div = document.createElement('div');
        div.className = 'task-item';
        div.innerHTML = `
          <div>
            <div class="task-text">${escapeHTML(ex.name)} (${escapeHTML(ex.type)})</div>
            <div class="muted-text">${new Date(ex.dateTime).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' })}</div>
          </div>
          <span class="tag ${cd.urgent ? 'high' : 'low'}">${cd.days} Gün</span>
        `;
        dashWrap.appendChild(div);
      });
    }

    // Full Exams Grid
    const grid = $('examsGrid');
    grid.innerHTML = '';
    if (!sorted.length) {
      grid.innerHTML = '<p class="muted-text">Henüz Sınav Eklenmedi. Yukarıdaki Formdan Hemen Ekleyebilirsin.</p>';
      return;
    }

    sorted.forEach((ex) => {
      const cd = getCountdownInfo(ex.dateTime);
      const card = document.createElement('div');
      card.className = 'exam-card';

      const topicsHTML = (ex.topics || []).map((tp, idx) => `
        <label class="topic-row">
          <input type="checkbox" data-topic-idx="${idx}" ${tp.done ? 'checked' : ''} />
          <span style="${tp.done ? 'text-decoration:line-through;opacity:0.6' : ''}">${escapeHTML(tp.name)}</span>
        </label>
      `).join('');

      card.innerHTML = `
        <div class="class-top">
          <div>
            <div class="exam-title"><strong>${escapeHTML(ex.name)}</strong></div>
            <div class="muted-text">${escapeHTML(ex.type)} ${ex.room ? '• ' + escapeHTML(ex.room) : ''} ${ex.target ? '• Hedef: ' + escapeHTML(ex.target) : ''}</div>
          </div>
          <button class="retro-btn xs delete-exam-btn" title="Sil">×</button>
        </div>
        <div class="exam-countdown ${cd.urgent ? 'urgent' : ''}">${cd.text}</div>
        <div class="muted-text">Tarih: ${new Date(ex.dateTime).toLocaleString('tr-TR', { dateStyle: 'full', timeStyle: 'short' })}</div>
        ${topicsHTML ? `<div class="topic-list"><div class="field-label">Konu Takibi:</div>${topicsHTML}</div>` : ''}
      `;

      card.querySelector('.delete-exam-btn').addEventListener('click', () => {
        state.exams = state.exams.filter((x) => x.id !== ex.id);
        saveState();
        renderExams();
      });

      card.querySelectorAll('input[data-topic-idx]').forEach((cb) => {
        cb.addEventListener('change', (e) => {
          const i = parseInt(e.target.dataset.topicIdx, 10);
          ex.topics[i].done = e.target.checked;
          saveState();
          renderExams();
        });
      });

      grid.appendChild(card);
    });
  }

  // ===================================================================
  // GRADES & GPA (GANO) CALCULATOR
  // ===================================================================
  function scoreToLetter(avg) {
    if (avg >= 90) return { letter: 'AA', point: 4.0 };
    if (avg >= 85) return { letter: 'BA', point: 3.5 };
    if (avg >= 80) return { letter: 'BB', point: 3.0 };
    if (avg >= 75) return { letter: 'CB', point: 2.5 };
    if (avg >= 65) return { letter: 'CC', point: 2.0 };
    if (avg >= 58) return { letter: 'DC', point: 1.5 };
    if (avg >= 50) return { letter: 'DD', point: 1.0 };
    return { letter: 'FF', point: 0.0 };
  }

  function renderGrades() {
    const tbody = $('gradesTableBody');
    tbody.innerHTML = '';

    let totalWeightedGpa = 0;
    let totalWeighted100 = 0;
    let totalCredits = 0;

    if (!state.grades.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="muted-text">Henüz Ders Notu Eklenmedi.</td></tr>';
    } else {
      state.grades.forEach((g) => {
        const res = scoreToLetter(g.avg);
        totalWeightedGpa += res.point * g.credit;
        totalWeighted100 += g.avg * g.credit;
        totalCredits += g.credit;

        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>${escapeHTML(g.course)}</td>
          <td>${g.credit}</td>
          <td>${g.midterm ?? '—'}</td>
          <td>${g.final ?? '—'}</td>
          <td><strong>${g.avg.toFixed(1)}</strong></td>
          <td><span class="tag ${res.letter === 'FF' ? 'high' : 'low'}">${res.letter}</span></td>
          <td><button class="retro-btn xs">Sil</button></td>
        `;
        tr.querySelector('button').addEventListener('click', () => {
          state.grades = state.grades.filter((x) => x.id !== g.id);
          saveState();
          renderGrades();
        });
        tbody.appendChild(tr);
      });
    }

    const gpa = totalCredits ? (totalWeightedGpa / totalCredits) : 0;
    const avg100 = totalCredits ? (totalWeighted100 / totalCredits) : 0;
    $('gpaValue').textContent = gpa.toFixed(2);
    $('avg100Value').textContent = avg100.toFixed(1);
    $('totalCreditsValue').textContent = `${totalCredits} Kredi`;
    $('totalCoursesSub').textContent = `${state.grades.length} Ders Kayıtlı`;
  }

  // ===================================================================
  // BUDGET & EXPENSE TRACKER
  // ===================================================================
  function renderBudget() {
    const txs = state.transactions || [];
    let income = 0;
    let expense = 0;
    txs.forEach((t) => {
      if (t.type === 'gelir') income += t.amount;
      else expense += t.amount;
    });

    const balance = income - expense;
    const limit = Number(state.budgetLimit) || 0;
    const pct = limit > 0 ? Math.min(100, Math.round((expense / limit) * 100)) : 0;

    $('budgetIncomeVal').textContent = `${income.toLocaleString('tr-TR')} ₺`;
    $('budgetExpenseVal').textContent = `${expense.toLocaleString('tr-TR')} ₺`;
    $('budgetBalanceVal').textContent = `${balance.toLocaleString('tr-TR')} ₺`;
    $('budgetLimitInput').value = limit;

    const bar = $('budgetProgressBar');
    bar.style.width = `${pct}%`;
    bar.classList.toggle('over-limit', limit > 0 && expense > limit);
    $('budgetLimitStatus').textContent = limit > 0
      ? `Limitin %${pct}'i Kullanıldı (${limit.toLocaleString('tr-TR')} ₺)`
      : 'Aylık Limit Belirlenmedi';

    const tbody = $('txListBody');
    tbody.innerHTML = '';
    const filtered = txs.filter((t) => currentTxFilter === 'all' || t.type === currentTxFilter);

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="muted-text">Henüz Kayıtlı İşlem Yok.</td></tr>';
      return;
    }

    filtered.forEach((t) => {
      const tr = document.createElement('tr');
      const isIncome = t.type === 'gelir';
      tr.innerHTML = `
        <td>${escapeHTML(t.date)}</td>
        <td>${escapeHTML(t.title)}</td>
        <td><span class="tag">${escapeHTML(t.category)}</span></td>
        <td class="${isIncome ? 'tx-plus' : 'tx-minus'}">${isIncome ? '+' : '-'}${t.amount.toLocaleString('tr-TR')} ₺</td>
        <td><button class="retro-btn xs">Sil</button></td>
      `;
      tr.querySelector('button').addEventListener('click', () => {
        state.transactions = state.transactions.filter((x) => x.id !== t.id);
        saveState();
        renderBudget();
      });
      tbody.appendChild(tr);
    });
  }

  // ===================================================================
  // BOOKS, MOVIES & SERIES LIST
  // ===================================================================
  function renderMediaList() {
    const items = state.mediaList || [];
    $('mediaCountBadge').textContent = `${items.length} Kayıt`;

    const filtered = items.filter((m) => {
      if (currentMediaFilter === 'all') return true;
      if (currentMediaFilter === 'Bitti') return m.status === 'Bitti';
      return m.kind === currentMediaFilter;
    });

    const grid = $('mediaGrid');
    grid.innerHTML = '';
    if (!filtered.length) {
      grid.innerHTML = '<p class="muted-text">Bu Filtrede Henüz Kayıt Bulunmuyor.</p>';
      return;
    }

    const nextStatusMap = {
      'Planlanan': 'Devam Ediyor',
      'Devam Ediyor': 'Bitti',
      'Bitti': 'Planlanan'
    };

    filtered.forEach((m) => {
      const card = document.createElement('div');
      card.className = 'media-card';
      const stars = m.rating ? '★'.repeat(m.rating) + '☆'.repeat(5 - m.rating) : '';
      const statusClass = m.status === 'Bitti' ? 'low' : m.status === 'Devam Ediyor' ? 'med' : '';

      card.innerHTML = `
        <div>
          <div class="class-top">
            <strong>${escapeHTML(m.title)}</strong>
            <button class="retro-btn xs del-media-btn" title="Sil">×</button>
          </div>
          <div class="task-meta mt-8">
            <span class="tag">${escapeHTML(m.kind)}</span>
            <span class="tag ${statusClass}">${escapeHTML(m.status)}</span>
          </div>
          ${stars ? `<div class="media-stars mt-8">${stars}</div>` : ''}
          ${m.note ? `<p class="muted-text mt-8">${escapeHTML(m.note)}</p>` : ''}
        </div>
        <button class="retro-btn xs status-cycle-btn">Durumu İlerlet → ${nextStatusMap[m.status] || 'Devam Ediyor'}</button>
      `;

      card.querySelector('.del-media-btn').addEventListener('click', () => {
        state.mediaList = state.mediaList.filter((x) => x.id !== m.id);
        saveState();
        renderMediaList();
      });

      card.querySelector('.status-cycle-btn').addEventListener('click', () => {
        m.status = nextStatusMap[m.status] || 'Planlanan';
        saveState();
        renderMediaList();
        showToast(`Durum Güncellendi: ${m.status}`);
      });

      grid.appendChild(card);
    });
  }

  // ===================================================================
  // EVENT LISTENERS & INIT
  // ===================================================================
  function bindEvents() {
    // Sidebar navigation
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchSection(btn.dataset.section));
    });
    document.querySelectorAll('[data-nav-jump]').forEach((el) => {
      el.addEventListener('click', () => switchSection(el.dataset.navJump));
    });
    $('mobileMenuBtn').addEventListener('click', () => $('sidebar').classList.toggle('open'));
    $('closeSidebarBtn').addEventListener('click', () => $('sidebar').classList.remove('open'));

    // Theme switchers
    document.querySelectorAll('[data-theme-set]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.settings.theme = btn.dataset.themeSet;
        saveState();
        applySettings();
        showToast('Retro Renk Paleti Değiştirildi!');
      });
    });

    $('toggleCrt').addEventListener('change', (e) => {
      state.settings.crt = e.target.checked;
      saveState();
      applySettings();
    });
    $('toggleTitleCase').addEventListener('change', (e) => {
      state.settings.titleCase = e.target.checked;
      saveState();
      applySettings();
    });

    // Cycle Hero Banner
    $('cycleBannerBtn').addEventListener('click', () => {
      const idx = DEFAULT_BANNERS.indexOf(state.profile.banner);
      state.profile.banner = DEFAULT_BANNERS[(idx + 1) % DEFAULT_BANNERS.length];
      saveState();
      renderProfile();
      showToast('Kapak Görseli Değiştirildi!');
    });

    // PIN Lock Screen
    $('unlockBtn').addEventListener('click', () => {
      if ($('lockPinInput').value === state.profile.pin) {
        $('lockScreen').classList.add('hidden');
        $('lockPinInput').value = '';
        $('lockError').classList.add('hidden');
      } else {
        $('lockError').classList.remove('hidden');
      }
    });
    $('lockPinInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') $('unlockBtn').click();
    });
    $('lockNowBtn').addEventListener('click', () => {
      if (state.profile.pin) $('lockScreen').classList.remove('hidden');
    });

    // Quick Task Form
    $('quickTaskForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const title = $('quickTaskInput').value.trim();
      if (!title) return;
      state.tasks.unshift({ id: uid(), title, category: 'Ders', priority: 'Orta', time: '', done: false });
      $('quickTaskInput').value = '';
      saveState();
      renderTasks();
    });

    // Full Task Form
    $('taskForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const title = $('taskTitle').value.trim();
      if (!title) return;
      state.tasks.unshift({
        id: uid(),
        title,
        category: $('taskCategory').value,
        priority: $('taskPriority').value,
        time: $('taskTime').value,
        done: false
      });
      $('taskTitle').value = '';
      $('taskTime').value = '';
      saveState();
      renderTasks();
      showToast('Plan Eklendi!');
    });

    document.querySelectorAll('[data-task-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-task-filter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        currentTaskFilter = btn.dataset.taskFilter;
        renderTasks();
      });
    });

    $('clearDoneTasksBtn').addEventListener('click', () => {
      state.tasks = state.tasks.filter((t) => !t.done);
      saveState();
      renderTasks();
      showToast('Tamamlanan Görevler Temizlendi.');
    });

    // Habits & Mood
    $('habitForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('habitInput').value.trim();
      if (!name) return;
      state.habits.push({ id: uid(), name, streak: 0, lastDoneDate: '' });
      $('habitInput').value = '';
      saveState();
      renderHabits();
    });

    document.querySelectorAll('.mood-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mood = { date: todayKey(), value: btn.dataset.mood };
        saveState();
        renderMood();
        showToast(`Ruh Halin Kaydedildi: ${btn.dataset.mood}`);
      });
    });

    // Scratchpad auto-save
    $('scratchpad').value = state.scratchpad || '';
    let scratchTimer = null;
    $('scratchpad').addEventListener('input', (e) => {
      $('scratchSavedBadge').textContent = 'Yazılıyor...';
      clearTimeout(scratchTimer);
      scratchTimer = setTimeout(() => {
        state.scratchpad = e.target.value;
        saveState();
        $('scratchSavedBadge').textContent = 'Kaydedildi';
      }, 450);
    });

    // Timer controls
    document.querySelectorAll('.mode-tab').forEach((btn) => {
      btn.addEventListener('click', () => setTimerMode(btn.dataset.timerMode));
    });
    $('applyCustomTimerBtn').addEventListener('click', () => setTimerMode('custom'));
    $('timerStartBtn').addEventListener('click', startTimer);
    $('timerPauseBtn').addEventListener('click', pauseTimer);
    $('timerResetBtn').addEventListener('click', resetTimer);
    $('timerFinishLogBtn').addEventListener('click', () => {
      const mins = timer.elapsedMs / 60000;
      if (mins < 0.5) {
        showToast('Kaydetmek İçin En Az 1 Dakika Çalışmalısın.');
        return;
      }
      logStudyMinutes(mins);
      resetTimer();
    });

    // Ambient Sound
    document.querySelectorAll('.ambient-btn').forEach((btn) => {
      btn.addEventListener('click', () => setAmbientSound(btn.dataset.sound));
    });
    $('ambientVolume').addEventListener('input', (e) => {
      if (ambGain) ambGain.gain.value = parseFloat(e.target.value);
    });

    // Schedule Form
    $('scheduleForm').addEventListener('submit', (e) => {
      e.preventDefault();
      state.schedule.push({
        id: uid(),
        course: $('schCourse').value.trim(),
        day: $('schDay').value,
        start: $('schStart').value,
        end: $('schEnd').value,
        room: $('schRoom').value.trim(),
        note: $('schNote').value.trim(),
        color: $('schColor').value
      });
      $('schCourse').value = '';
      $('schRoom').value = '';
      $('schNote').value = '';
      saveState();
      renderSchedule();
      showToast('Ders Programa Eklendi!');
    });

    // Notes
    $('newNoteBtn').addEventListener('click', clearNoteEditor);
    $('noteSearchInput').addEventListener('input', renderNotesList);
    $('noteCategoryFilter').addEventListener('change', renderNotesList);
    $('noteContentInput').addEventListener('input', updateNoteWordCount);

    $('noteImageInput').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const dataUrl = await readFileAsDataURL(file, 1200);
      const id = 'noteimg_' + uid();
      await dbPutImage({ id, kind: 'note', src: dataUrl, ts: Date.now() });
      currentNoteImageId = id;
      $('noteImagePreview').src = dataUrl;
      $('noteImagePreviewWrap').classList.remove('hidden');
      showToast('Görsel Nota Eklendi. Kaydetmeyi Unutma!');
      e.target.value = '';
    });

    $('removeNoteImgBtn').addEventListener('click', () => {
      currentNoteImageId = null;
      $('noteImagePreviewWrap').classList.add('hidden');
    });

    $('saveNoteBtn').addEventListener('click', () => {
      const title = $('noteTitleInput').value.trim() || 'Başlıksız Not';
      const course = $('noteCourseInput').value.trim() || 'Genel';
      const content = $('noteContentInput').value;
      const existingId = $('noteEditId').value;

      if (existingId) {
        const idx = state.notes.findIndex((n) => n.id === existingId);
        if (idx > -1) {
          state.notes[idx] = { ...state.notes[idx], title, course, content, imageId: currentNoteImageId, updatedAt: Date.now() };
        }
      } else {
        const newNote = { id: uid(), title, course, content, pinned: false, imageId: currentNoteImageId, updatedAt: Date.now() };
        state.notes.unshift(newNote);
        $('noteEditId').value = newNote.id;
      }
      saveState();
      renderNotesList();
      showToast('Ders Notu Kaydedildi!');
    });

    $('pinNoteBtn').addEventListener('click', () => {
      const id = $('noteEditId').value;
      const note = state.notes.find((n) => n.id === id);
      if (!note) return showToast('Önce Notu Kaydet.');
      note.pinned = !note.pinned;
      $('pinNoteBtn').textContent = note.pinned ? '★ Sabitlendi' : '☆ Sabitle';
      saveState();
      renderNotesList();
    });

    $('deleteNoteBtn').addEventListener('click', () => {
      const id = $('noteEditId').value;
      if (!id) return clearNoteEditor();
      state.notes = state.notes.filter((n) => n.id !== id);
      saveState();
      clearNoteEditor();
      showToast('Not Silindi.');
    });

    $('exportNoteTxtBtn').addEventListener('click', () => {
      const title = $('noteTitleInput').value.trim() || 'ders-notu';
      const text = `${title}\nDers: ${$('noteCourseInput').value || 'Genel'}\n---\n\n${$('noteContentInput').value}`;
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${title.replace(/\s+/g, '_')}.txt`;
      a.click();
    });

    // Exams
    $('examForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const rawTopics = $('examTopics').value.trim();
      const topics = rawTopics
        ? rawTopics.split(',').map((t) => t.trim()).filter(Boolean).map((name) => ({ name, done: false }))
        : [];
      state.exams.push({
        id: uid(),
        name: $('examName').value.trim(),
        type: $('examType').value,
        dateTime: $('examDateTime').value,
        room: $('examRoom').value.trim(),
        target: $('examTarget').value.trim(),
        topics
      });
      e.target.reset();
      saveState();
      renderExams();
      showToast('Sınav Takvime Eklendi!');
    });

    // Grades & Needed Final Calculator
    $('gradeForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const course = $('grCourse').value.trim();
      const credit = parseFloat($('grCredit').value) || 3;
      const mid = parseFloat($('grMidterm').value);
      const midW = parseFloat($('grMidWeight').value) || 40;
      const fin = parseFloat($('grFinal').value);
      const finW = parseFloat($('grFinalWeight').value) || 60;
      const other = parseFloat($('grOther').value);

      const mVal = isNaN(mid) ? 0 : mid;
      const fVal = isNaN(fin) ? 0 : fin;
      const otherW = Math.max(0, 100 - midW - finW);
      const oVal = isNaN(other) ? 0 : other;
      const avg = (mVal * midW + fVal * finW + oVal * otherW) / 100;

      state.grades.push({
        id: uid(),
        course,
        credit,
        midterm: isNaN(mid) ? null : mid,
        final: isNaN(fin) ? null : fin,
        avg
      });
      e.target.reset();
      $('grCredit').value = 4;
      $('grMidWeight').value = 40;
      $('grFinalWeight').value = 60;
      saveState();
      renderGrades();
      showToast('Ders Notu Hesaplandı Ve Eklendi!');
    });

    $('calcNeededBtn').addEventListener('click', () => {
      const mid = parseFloat($('calcMid').value) || 0;
      const midW = parseFloat($('calcMidW').value) || 40;
      const finW = 100 - midW;
      const target = parseFloat($('calcTarget').value) || 60;
      const needed = (target - (mid * midW / 100)) / (finW / 100);

      if (needed <= 0) {
        $('calcResultBox').textContent = 'Tebrikler! Vize Puanın Hedefini Şimdiden Karşılıyor.';
      } else if (needed > 100) {
        $('calcResultBox').textContent = `Gereken Final Notu: ${needed.toFixed(1)} (100 Üzeri — Hedefi Güncelle).`;
      } else {
        $('calcResultBox').textContent = `${target} Ortalama İçin Finalden En Az ${Math.ceil(needed)} Almalısın.`;
      }
    });

    // Budget & Expense Events
    $('txDate').value = todayKey();
    $('saveBudgetLimitBtn').addEventListener('click', () => {
      state.budgetLimit = Math.max(0, parseFloat($('budgetLimitInput').value) || 0);
      saveState();
      renderBudget();
      showToast('Aylık Harcama Limiti Güncellendi!');
    });

    $('txForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const amount = parseFloat($('txAmount').value);
      if (!amount || amount <= 0) return;
      state.transactions.unshift({
        id: uid(),
        title: $('txTitle').value.trim(),
        amount,
        type: $('txType').value,
        category: $('txCategory').value,
        date: $('txDate').value || todayKey()
      });
      $('txTitle').value = '';
      $('txAmount').value = '';
      saveState();
      renderBudget();
      showToast('İşlem Bütçeye Eklendi!');
    });

    document.querySelectorAll('[data-tx-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-tx-filter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        currentTxFilter = btn.dataset.txFilter;
        renderBudget();
      });
    });

    // Media List Events
    $('mediaForm').addEventListener('submit', (e) => {
      e.preventDefault();
      state.mediaList.unshift({
        id: uid(),
        title: $('mediaTitle').value.trim(),
        kind: $('mediaKind').value,
        status: $('mediaStatus').value,
        rating: parseInt($('mediaRating').value, 10) || 0,
        note: $('mediaNote').value.trim()
      });
      e.target.reset();
      saveState();
      renderMediaList();
      showToast('Kayıt Listeye Eklendi!');
    });

    document.querySelectorAll('[data-media-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-media-filter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        currentMediaFilter = btn.dataset.mediaFilter;
        renderMediaList();
      });
    });

    // Profile & PFP Upload
    $('pfpUploadInput').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const dataUrl = await readFileAsDataURL(file, 420);
      const id = 'pfp_custom';
      await dbPutImage({ id, kind: 'pfp', src: dataUrl, ts: Date.now() });
      state.profile.pfp = 'idb:' + id;
      saveState();
      renderProfile();
      showToast('Yeni Profil Fotoğrafın Kaydedildi!');
      e.target.value = '';
    });

    document.querySelectorAll('.preset-pfp-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.profile.pfp = btn.dataset.pfp;
        saveState();
        renderProfile();
        showToast('Profil Fotoğrafı Seçildi!');
      });
    });

    $('profileForm').addEventListener('submit', (e) => {
      e.preventDefault();
      state.profile.name = $('profNameInput').value.trim() || 'Kullanıcı';
      state.profile.role = $('profRoleInput').value.trim();
      state.profile.motto = $('profMottoInput').value.trim();
      const pinVal = $('profPinInput').value.trim();
      if (pinVal && !/^\d{4}$/.test(pinVal)) {
        showToast('PIN Sadece 4 Rakamdan Oluşmalı Veya Boş Bırakılmalı.');
        return;
      }
      state.profile.pin = pinVal;
      saveState();
      renderProfile();
      showToast('Sabit Hesap Bilgilerin Kaydedildi!');
    });

    // Backup Export / Import / Reset
    $('exportBackupBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `RetroDuzen96_Yedek_${todayKey()}.json`;
      a.click();
      showToast('Yedek Dosyası İndirildi!');
    });

    $('importBackupInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(ev.target.result);
          if (!parsed || typeof parsed !== 'object' || !parsed.profile) {
            throw new Error('Geçersiz Dosya');
          }
          state = { ...structuredClone(DEFAULT_STATE), ...parsed };
          saveState();
          initUI();
          showToast('Yedek Başarıyla Geri Yüklendi!');
        } catch {
          showToast('Yedek Dosyası Okunamadı!');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    $('resetAllBtn').addEventListener('click', () => {
      if (!confirm('Tüm Planların, Notların Ve Ayarların Sıfırlanacak. Emin Misin?')) return;
      localStorage.removeItem(STORAGE_KEY);
      state = structuredClone(DEFAULT_STATE);
      initUI();
      showToast('Tüm Veriler Sıfırlandı.');
    });
  }

  async function initUI() {
    applySettings();
    await renderProfile();
    renderTasks();
    renderHabits();
    renderMood();
    renderSchedule();
    renderNotesList();
    if (state.notes.length) loadNoteIntoEditor(state.notes[0].id);
    renderExams();
    renderGrades();
    renderStudyStats();
    renderHeatmap();
    renderBudget();
    renderMediaList();

    if (state.profile.pin) {
      $('lockScreen').classList.remove('hidden');
    }
  }

  // Boot
  window.addEventListener('DOMContentLoaded', async () => {
    mediaDB = await openMediaDB();
    bindEvents();
    await initUI();
    updateClock();
    setInterval(updateClock, 1000);
    setInterval(renderExams, 30000);
  });
})();
