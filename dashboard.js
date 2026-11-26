/* Control panel for the machine (machine.ino on the ESP32-S3).
   Talks over Web Serial at 115200 baud. Each line from the machine starts with a
   word that says what it is (READY, STEP, ASK, WAIT, CHECK, TEMP, MAGNET, DONE, ERROR).
   With no machine connected, a simulator plays the same kind of lines. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } },
  };
  const announcer = $('announcer');
  const announce = t => { announcer.textContent = ''; setTimeout(() => { announcer.textContent = t; }, 30); };

  /* ---------- the test recipe (same order as machine.ino) ---------- */
  const W = (n, m) => [['ADD', `wash buffer (wash ${n})`, 0], ['INCUBATE', `wash ${n}`, m], ['PELLET', `wash ${n}`, 0]];
  const RECIPE = [
    ['ADD', 'sample + capture beads', 0], ['INCUBATE', 'capture', 30], ['PELLET', 'capture', 0],
    ...W(1, 1), ...W(2, 1), ...W(3, 1),
    ['ADD', 'enzyme label', 0], ['INCUBATE', 'label', 30], ['PELLET', 'label', 0],
    ...W(4, 1), ...W(5, 1),
    ['ADD', 'substrate', 0], ['MEASURE', 'electrochemical reading', 0],
  ];
  const TOTAL = RECIPE.length; // 23
  const stepTitle = i => {
    const r = RECIPE[i]; if (!r) return '';
    return { ADD: `Add ${r[1]}`, INCUBATE: `Incubate and mix: ${r[1]}`, PELLET: `Pull the beads down: ${r[1]}`, MEASURE: 'Measure' }[r[0]];
  };

  /* ---------- state ---------- */
  const S = {
    connected: false, sim: true, running: false, demo: false,
    step: 0, ask: null, wait: null, done: null,
    temps: [], lastTemp: null, magnet: null, check: null,
    lines: [], runStart: null, runSource: null,
  };

  /* ---------- progress bar ---------- */
  const segbar = $('segbar');
  segbar.innerHTML = RECIPE.map((_, i) => `<i title="Step ${i + 1}: ${esc(stepTitle(i))}"></i>`).join('');
  const segs = [...segbar.children];

  function renderProgress() {
    segs.forEach((s, i) => { s.className = i + 1 < S.step ? 'done' : i + 1 === S.step && S.running ? 'now' : (S.done === 'finished' && i < S.step) ? 'done' : ''; });
    segbar.setAttribute('aria-valuenow', S.step);
    segbar.setAttribute('aria-valuetext', S.step ? `Step ${S.step} of ${TOTAL}` : 'Not started');
    $('stepNum').textContent = S.step ? `Step ${S.step} of ${TOTAL}` : (S.running ? 'Starting' : 'Not started');
    $('stepName').textContent = S.step ? stepTitle(S.step - 1) : (S.running ? 'The machine is getting ready.' : 'Press Start to begin a test.');
    const pill = $('statePill');
    const [txt, cls] = S.done === 'error' ? ['Error', 'err'] : S.ask ? ['Waiting for you', 'ask'] : S.running ? ['Running', 'run'] : S.done === 'stopped' ? ['Stopped', ''] : S.done ? ['Finished', 'done'] : ['Idle', ''];
    pill.textContent = txt; pill.className = 'state-pill ' + cls;
    renderControls();
  }

  function renderControls() {
    const live = S.connected || S.sim;
    $('startBtn').disabled = !live || S.running;
    $('doneBtn').disabled = !live || !S.running;
    $('stopBtn').hidden = !S.running;
    $('homeBtn').disabled = !live || S.running;
    $('underBtn').disabled = !live || S.running;
    $('statusBtn').disabled = !live;
  }

  /* ---------- the big card ---------- */
  const prompt = $('prompt');
  let waitTimer = null;
  function renderPrompt() {
    clearInterval(waitTimer);
    if (S.ask) {
      prompt.className = 'prompt ask';
      prompt.innerHTML = `<span class="kicker">Your turn</span><p class="q">${esc(S.ask)}</p>
        <button class="btn btn-primary big-done" type="button" id="bigDone">Done</button>
        ${S.sim && !S.connected ? '<p class="muted">Simulated: this confirms itself in a few seconds, or press Done.</p>' : '<p class="muted">Or press the button on the machine.</p>'}`;
      $('bigDone').addEventListener('click', () => send('y'));
      return;
    }
    if (S.wait) {
      prompt.className = 'prompt';
      prompt.innerHTML = `<span class="kicker">Waiting</span><div class="count" id="count">0:00</div><p class="muted">${esc(S.wait.label)}</p>`;
      const tick = () => {
        const left = Math.max(0, (S.wait ? S.wait.end : 0) - Date.now()) / 1000;
        const el = $('count'); if (!el) return;
        el.textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
      };
      tick(); waitTimer = setInterval(tick, 250);
      return;
    }
    if (S.done) {
      const map = {
        finished: ['prompt done', 'Finished', 'Test finished.', 'Every step ran. Download the run below to keep it.'],
        stopped: ['prompt', 'Stopped', 'Stopped by you.', 'The heater is off and the magnet went home.'],
        error: ['prompt', 'Stopped', 'The machine reported an error.', 'Check the red message above and the run log.'],
      }[S.done];
      prompt.className = map[0];
      prompt.innerHTML = `<span class="kicker">${map[1]}</span><p class="q">${map[2]}</p><p class="muted">${map[3]}</p>`;
      return;
    }
    prompt.className = 'prompt';
    const live = S.connected || S.sim;
    prompt.innerHTML = S.running
      ? `<span class="kicker">Working</span><p class="q">${esc(S.step ? stepTitle(S.step - 1) : 'Starting the test')}</p><p class="muted">The machine is on it.</p>`
      : `<span class="kicker">Ready</span><p class="q">${live ? 'Press Start to begin a test.' : 'Connect the machine, or turn on Simulator.'}</p>`;
  }

  /* ---------- side panel ---------- */
  function renderCheck() {
    const b = $('checkBadge'), n = $('checkNote'), c = S.check;
    if (!c) { b.className = 'badge'; b.lastElementChild.textContent = 'No check yet'; return; }
    b.className = 'badge ' + c.state;
    b.lastElementChild.textContent = c.state === 'look' ? `Looking for ${c.label}` : c.state === 'ok' ? `Saw ${c.label}${c.pct != null ? ` (${c.pct}% sure)` : ''}` : `Could not confirm ${c.label}`;
    n.textContent = c.state === 'bad' ? `Last saw: ${c.saw || 'nothing'}. The machine will ask you to check by eye.` : 'Camera AI on a practice model. Real-device accuracy: pending.';
  }
  function renderTempNow() {
    $('tempNow').innerHTML = S.lastTemp == null ? 'No reading<small>Target 37 °C</small>' : `${S.lastTemp.toFixed(1)} °C<small>Target 37 °C</small>`;
  }
  function renderMagnet() {
    $('magNow').innerHTML = S.magnet == null ? 'Unknown<small>Home is 0 mm, under the chip is 35 mm</small>'
      : `${S.magnet.toFixed(1)} mm<small>${S.magnet < 1 ? 'Home' : S.magnet >= 34 ? 'Under the chip' : 'Between home and the chip'}</small>`;
  }

  /* ---------- temperature chart (last 10 minutes) ---------- */
  const canvas = $('tempChart'), ctx = canvas.getContext('2d');
  const WINDOW = 10 * 60 * 1000;
  function drawTemp() {
    const now = Date.now();
    S.temps = S.temps.filter(p => p[0] >= now - WINDOW - 5000);
    const pts = S.temps;
    $('tempEmpty').hidden = pts.length > 0;
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, r.width * dpr); canvas.height = Math.max(1, r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, r.width, r.height);
    if (!pts.length) { canvas.setAttribute('aria-label', 'Chip temperature over the last 10 minutes. No data yet.'); return; }
    const css = getComputedStyle(document.documentElement);
    const accent = css.getPropertyValue('--accent').trim() || '#B3122A', warn = css.getPropertyValue('--warn').trim() || '#9A6212', muted = css.getPropertyValue('--muted').trim() || '#6A5659', line = css.getPropertyValue('--line').trim() || '#E6DCDE';
    const vals = pts.map(p => p[1]);
    const lo = Math.floor(Math.min(30, ...vals) - 1), hi = Math.ceil(Math.max(40, ...vals) + 1);
    const L = 40, R = 10, T = 10, B = 24, w = r.width - L - R, h = r.height - T - B;
    const x = t => L + (1 - (now - t) / WINDOW) * w, y = v => T + (1 - (v - lo) / (hi - lo)) * h;
    ctx.font = '11px Inter, system-ui, sans-serif'; ctx.fillStyle = muted; ctx.strokeStyle = line; ctx.lineWidth = 1;
    const stepV = (hi - lo) > 20 ? 10 : 5;
    for (let v = Math.ceil(lo / stepV) * stepV; v <= hi; v += stepV) { ctx.beginPath(); ctx.moveTo(L, y(v)); ctx.lineTo(L + w, y(v)); ctx.stroke(); ctx.fillText(v + '°', 6, y(v) + 4); }
    ['10 min ago', '5 min', 'now'].forEach((t, i) => { ctx.textAlign = i === 0 ? 'left' : i === 1 ? 'center' : 'right'; ctx.fillText(t, L + (i / 2) * w, r.height - 6); });
    ctx.textAlign = 'left';
    ctx.setLineDash([5, 5]); ctx.strokeStyle = warn; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(L, y(37)); ctx.lineTo(L + w, y(37)); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = accent; ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => { const px = Math.max(L, x(p[0])); i ? ctx.lineTo(px, y(p[1])) : ctx.moveTo(px, y(p[1])); });
    ctx.stroke();
    const last = pts[pts.length - 1];
    ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(x(last[0]), y(last[1]), 3.5, 0, Math.PI * 2); ctx.fill();
    canvas.setAttribute('aria-label', `Chip temperature over the last 10 minutes. Latest ${last[1].toFixed(1)} °C, target 37 °C.`);
  }
  addEventListener('resize', drawTemp);
  setInterval(() => { if (S.temps.length) drawTemp(); }, 5000);

  /* ---------- run log ---------- */
  const logEl = $('log');
  const pad = n => String(n).padStart(2, '0');
  const clock = d => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  const TYPES = ['READY', 'STEP', 'ASK', 'WAIT', 'CHECK', 'TEMP', 'MAGNET', 'DONE', 'ERROR', 'CAMERA', 'PUMP'];
  function addLog(entry) {
    S.lines.push(entry);
    if (S.lines.length > 5000) S.lines.shift();
    const div = document.createElement('div');
    div.className = entry.type === 'ERROR' ? 'e' : entry.type === 'DONE' ? 's' : entry.type === 'ASK' ? 'w' : '';
    div.innerHTML = `<span class="t">${clock(new Date(entry.time))}</span> <span class="ty">${esc(entry.type)}</span> ${esc(entry.message)}`;
    const stick = logEl.scrollTop + logEl.clientHeight >= logEl.scrollHeight - 8;
    logEl.appendChild(div);
    while (logEl.childElementCount > 1500) logEl.firstElementChild.remove();
    if (stick) logEl.scrollTop = logEl.scrollHeight;
    $('logCount').textContent = `${S.lines.length} line${S.lines.length === 1 ? '' : 's'}`;
  }
  $('clearLog').addEventListener('click', () => { S.lines = []; logEl.innerHTML = ''; $('logCount').textContent = '0 lines'; });

  const toTxt = lines => lines.map(l => `${new Date(l.time).toISOString()}  ${l.raw}`).join('\n') + '\n';
  const csvCell = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const toCsv = lines => 'time,type,message,temperature\n' + lines.map(l => [new Date(l.time).toISOString(), l.type, l.message, l.temp == null ? '' : l.temp.toFixed(1)].map(csvCell).join(',')).join('\n') + '\n';
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const stamp = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`; };
  $('dlTxt').addEventListener('click', () => download(`run_${stamp(S.runStart || Date.now())}.txt`, toTxt(S.lines), 'text/plain'));
  $('dlCsv').addEventListener('click', () => download(`run_${stamp(S.runStart || Date.now())}.csv`, toCsv(S.lines), 'text/csv'));

  /* ---------- past runs (this browser only) ---------- */
  const RUNS_KEY = 'naf:runs2', MAX_RUNS = 10;
  function saveRun(result) {
    if (!S.runStart) return;
    const lines = S.lines.filter(l => l.time >= S.runStart).slice(-3000);
    const runs = store.get(RUNS_KEY, []);
    runs.unshift({ id: S.runStart.toString(36), started: S.runStart, source: S.runSource, result, steps: S.step, lines });
    store.set(RUNS_KEY, runs.slice(0, MAX_RUNS));
    renderRuns();
  }
  function renderRuns() {
    const runs = store.get(RUNS_KEY, []);
    const ul = $('runs');
    if (!runs.length) { ul.innerHTML = '<li class="empty">Finished and stopped runs show up here.</li>'; return; }
    ul.innerHTML = runs.map((r, i) => `<li><span><b>${esc(new Date(r.started).toLocaleString())}</b> · ${r.source === 'simulated' ? 'Simulated' : 'Machine'} · ${esc(r.result)} at step ${r.steps} of ${TOTAL}</span>
      <span><button class="mini" type="button" data-run="${i}" data-fmt="txt">.txt</button> <button class="mini" type="button" data-run="${i}" data-fmt="csv">.csv</button></span></li>`).join('');
  }
  $('runs').addEventListener('click', e => {
    const b = e.target.closest('button[data-run]'); if (!b) return;
    const r = store.get(RUNS_KEY, [])[+b.dataset.run]; if (!r) return;
    b.dataset.fmt === 'csv' ? download(`run_${stamp(r.started)}.csv`, toCsv(r.lines), 'text/csv') : download(`run_${stamp(r.started)}.txt`, toTxt(r.lines), 'text/plain');
  });

  /* ---------- error banner ---------- */
  function showError(msg) { $('errText').textContent = msg; $('errBanner').hidden = false; }
  $('errClose').addEventListener('click', () => { $('errBanner').hidden = true; });

  /* ---------- reading lines from the machine ---------- */
  function handleLine(raw) {
    const line = String(raw).replace(/\r/g, '').trim();
    if (!line) return;
    const first = line.split(/\s+/)[0].toUpperCase();
    const type = TYPES.includes(first) ? first : 'RAW';
    const rest = type === 'RAW' ? line : line.slice(first.length).trim();
    let temp = null;
    // any of these mean the last question was answered
    if (['STEP', 'WAIT', 'CHECK', 'MAGNET', 'DONE', 'READY'].includes(type)) S.ask = null;
    if (['CHECK', 'ASK', 'DONE', 'READY'].includes(type)) S.wait = null;

    switch (type) {
      case 'READY':
        S.running = false; S.ask = null; S.wait = null; S.demo = /DEMO|SIMULATED/i.test(rest);
        break;
      case 'STEP': {
        if (/^starting/i.test(rest)) { newRun(); S.running = true; S.done = null; S.step = 0; S.ask = null; S.wait = null; S.check = null; break; }
        const m = rest.match(/^(\d+)\s+of\s+(\d+)\s*(?::\s*(.*)|\((.*)\))?/i);
        if (m) {
          if (m[3] != null) { S.step = +m[1]; S.running = true; S.done = null; S.ask = null; S.wait = null; }
          else if (m[4] && /running/i.test(m[4])) { S.step = +m[1]; S.running = true; }
          else if (m[4] && /idle/i.test(m[4])) { S.running = false; }
        }
        break;
      }
      case 'ASK':
        S.ask = rest.replace(/\s*\(press the button or type y\)\s*$/i, '').trim() || 'Confirm to continue';
        S.wait = null;
        announce('The machine needs you: ' + S.ask);
        break;
      case 'WAIT': {
        let secs = null, m;
        if ((m = rest.match(/([\d.]+)\s*s\s+left/i))) secs = +m[1];
        else if ((m = rest.match(/([\d.]+)\s*min\s+left/i))) secs = +m[1] * 60;
        else if ((m = rest.match(/:\s*([\d.]+)\s*min/i))) secs = S.demo ? +m[1] : +m[1] * 60;
        else if ((m = rest.match(/\(([\d.]+)\s*s\)/i))) secs = S.demo ? +m[1] / 60 : +m[1];
        const label = /left$/i.test(rest) ? (S.wait && S.wait.label) || 'Time left in this step' : rest;
        if (secs != null && isFinite(secs)) { S.wait = { end: Date.now() + secs * 1000, label }; S.ask = null; }
        break;
      }
      case 'CHECK': {
        let m;
        if ((m = rest.match(/^ok\s+(\S+)(?:\s*\((\d+)%)?/i))) S.check = { state: 'ok', label: m[1], pct: m[2] != null ? +m[2] : null };
        else if ((m = rest.match(/could not confirm\s+(\S+)(?:\s*\(last saw:\s*([^)]*)\))?/i))) S.check = { state: 'bad', label: m[1], saw: m[2] };
        else if ((m = rest.match(/looking for\s+(\S+)/i))) S.check = { state: 'look', label: m[1] };
        renderCheck();
        break;
      }
      case 'TEMP': {
        const v = parseFloat(rest);
        if (isFinite(v)) { temp = v; S.lastTemp = v; S.temps.push([Date.now(), v]); renderTempNow(); drawTemp(); }
        break;
      }
      case 'MAGNET': {
        const v = parseFloat(rest);
        if (isFinite(v)) { S.magnet = v; renderMagnet(); }
        break;
      }
      case 'DONE':
        S.running = false; S.ask = null; S.wait = null;
        S.done = /stop/i.test(rest) ? 'stopped' : 'finished';
        announce(S.done === 'finished' ? 'Test finished.' : 'Test stopped.');
        saveRun(S.done === 'finished' ? 'Finished' : 'Stopped');
        break;
      case 'ERROR':
        showError(rest || 'The machine reported an error.');
        announce('Error: ' + rest);
        break;
    }
    addLog({ time: Date.now(), type, message: rest, raw: line, temp: temp ?? S.lastTemp });
    renderProgress(); renderPrompt();
  }

  function newRun() {
    S.runStart = Date.now();
    S.runSource = S.connected ? 'machine' : 'simulated';
    $('errBanner').hidden = true;
  }

  /* ---------- sending commands ---------- */
  async function send(cmd) {
    addLog({ time: Date.now(), type: 'SENT', message: cmd, raw: '> ' + cmd, temp: S.lastTemp });
    if (cmd === 'y' && S.ask) { S.ask = null; renderProgress(); renderPrompt(); }
    if (S.connected) {
      try { await serialWrite(cmd + '\n'); }
      catch (e) { showError('Could not send to the machine: ' + e.message); }
    } else if (S.sim) sim.command(cmd);
  }
  $('startBtn').addEventListener('click', () => send('start'));
  $('doneBtn').addEventListener('click', () => send('y'));
  $('stopBtn').addEventListener('click', () => send('stop'));
  $('homeBtn').addEventListener('click', () => send('home'));
  $('underBtn').addEventListener('click', () => send('under'));
  $('statusBtn').addEventListener('click', () => send('status'));

  /* ---------- Web Serial ---------- */
  const hasSerial = 'serial' in navigator;
  let port = null, reader = null, keepReading = false;
  if (!hasSerial) { $('noSerial').hidden = false; $('connectBtn').disabled = true; }

  async function serialWrite(text) {
    const w = port.writable.getWriter();
    try { await w.write(new TextEncoder().encode(text)); } finally { w.releaseLock(); }
  }

  async function connect() {
    try {
      port = await navigator.serial.requestPort();
      await port.open({ baudRate: 115200 });
    } catch (e) {
      if (e && e.name !== 'NotFoundError') showError('Could not open the machine: ' + e.message + ' Close the Arduino Serial Monitor if it is open, then try again.');
      port = null; return;
    }
    setSim(false);
    S.connected = true; S.done = null; S.ask = null; S.wait = null; S.running = false;
    setConn();
    readLoop();
    send('status');
  }

  async function readLoop() {
    keepReading = true;
    const dec = new TextDecoder();
    let buf = '';
    while (port && port.readable && keepReading) {
      reader = port.readable.getReader();
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf('\n')) >= 0) { handleLine(buf.slice(0, i)); buf = buf.slice(i + 1); }
          if (buf.length > 4096) buf = '';
        }
      } catch (e) {
        if (keepReading) showError('Lost the connection to the machine. Check the USB cable, then connect again.');
        break;
      } finally { try { reader.releaseLock(); } catch { /* already released */ } }
    }
    if (S.connected) disconnect(true);
  }

  async function disconnect(lost) {
    if (!S.connected && !port) return;
    keepReading = false;
    try { if (reader) await reader.cancel(); } catch { /* ignore */ }
    try { if (port) await port.close(); } catch { /* ignore */ }
    port = null; reader = null;
    S.connected = false; S.running = false; S.ask = null; S.wait = null;
    setConn();
    if (lost) showError('The machine was disconnected.');
    setSim(true);
  }

  $('connectBtn').addEventListener('click', connect);
  $('disconnectBtn').addEventListener('click', () => disconnect(false));
  if (hasSerial) navigator.serial.addEventListener('disconnect', e => { if (port && e.target === port) disconnect(true); });

  function setConn() {
    const c = $('conn');
    c.className = 'conn' + (S.connected ? ' live' : S.sim ? ' sim' : '');
    c.lastElementChild.textContent = S.connected ? 'Machine connected' : S.sim ? 'Simulated' : 'Not connected';
    $('connectBtn').hidden = S.connected;
    $('disconnectBtn').hidden = !S.connected;
    $('simToggle').disabled = S.connected;
    $('simBanner').hidden = !(S.sim && !S.connected);
    renderControls();
  }

  /* ---------- simulator: plays the same lines as machine.ino in demo mode ---------- */
  const sim = (() => {
    let token = 0, confirmed = false, stopReq = false, running = false, magnet = 0, temp = 23.4, heater = false, tempTimer = null;
    const emit = l => { if (S.sim && !S.connected) handleLine(l); };
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const alive = t => t === token && !stopReq;

    async function moveTo(mm, t) {
      if (Math.abs(mm - magnet) < .1) return;
      await sleep(600); if (t !== token) return;
      magnet = mm; emit(`MAGNET ${magnet.toFixed(1)} mm`);
    }
    async function ask(q, t) {
      emit(`ASK ${q}  (press the button or type y)`);
      confirmed = false;
      const auto = Date.now() + 5000;
      while (alive(t) && !confirmed && Date.now() < auto) await sleep(100);
      return alive(t);
    }
    async function check(label, t, sawInstead) {
      emit(`CHECK camera looking for ${label}`);
      await sleep(1200); if (!alive(t)) return;
      if (sawInstead) { emit(`CHECK camera could not confirm ${label} (last saw: ${sawInstead})`); return ask(`Camera unsure. Check by eye: ${label}?`, t); }
      emit(`CHECK ok ${label} (${85 + Math.floor(Math.random() * 13)}% sure)`);
    }
    async function waitSecs(s, t) {
      const end = Date.now() + s * 1000;
      let lastMsg = 0;
      while (alive(t) && Date.now() < end) {
        if (Date.now() - lastMsg > 3000) { lastMsg = Date.now(); emit(`WAIT ${Math.round((end - Date.now()) / 1000)} s left`); }
        await sleep(100);
      }
    }
    async function run(t) {
      running = true; stopReq = false;
      emit('STEP starting test');
      for (let i = 0; i < RECIPE.length && alive(t); i++) {
        const [type, name, min] = RECIPE[i];
        emit(`STEP ${i + 1} of ${RECIPE.length}: ${name}`);
        if (type === 'ADD') {
          await moveTo(0, t);
          if (!(await ask(`Add ${name} to the well, then confirm`, t))) break;
          await check('well_filled', t, i === 6 ? 'bubble' : null);
          if (i === 6 && alive(t)) await ask('Camera sees a bubble. Tap it out, then confirm', t);
        } else if (type === 'INCUBATE') {
          heater = true;
          emit(`WAIT ${name}: ${min} min at 37 C with mixing`);
          await waitSecs(Math.min(min, 12), t);
        } else if (type === 'PELLET') {
          await moveTo(35, t);
          emit('WAIT pulling beads down (60 s)');
          await sleep(1000);
          if (alive(t)) await check('beads_pelleted', t);
          if (alive(t)) await ask('Keep the magnet there. Pipette the liquid off, then confirm', t);
        } else {
          await moveTo(35, t);
          await waitSecs(5, t);
          if (alive(t)) emit('ASK MEASURE now: run the potentiostat from the laptop, then confirm');
          await sleep(400);
          if (alive(t)) await ask('Measurement finished?', t);
        }
      }
      if (t !== token) return;
      heater = false; magnet = 0;
      emit(stopReq ? 'DONE stopped by user' : 'DONE test finished');
      emit('MAGNET 0.0 mm');
      running = false;
    }
    function startTemps() {
      clearInterval(tempTimer);
      let n = 0;
      tempTimer = setInterval(() => {
        const target = heater ? 37 : 23.5;
        temp += (target - temp) * (heater ? 0.08 : 0.03) + (Math.random() - .5) * 0.12;
        if (++n % 2 === 0 && (running || heater)) emit(`TEMP ${temp.toFixed(1)}`);
      }, 1000);
    }
    return {
      command(c) {
        c = c.trim().toLowerCase();
        if (c === 'start' && !running) { token++; run(token); }
        else if (c === 'y') confirmed = true;
        else if (c === 'stop') { if (running) { stopReq = true; heater = false; } }
        else if ((c === 'home' || c === 'under') && running) emit("ERROR can't move the magnet by hand during a test");
        else if (c === 'home') { const t = token; moveTo(0, t); }
        else if (c === 'under') { const t = token; moveTo(35, t); }
        else if (c === 'status') {
          emit(`TEMP ${temp.toFixed(1)}`);
          emit(`STEP ${Math.max(1, S.step)} of ${RECIPE.length} (${running ? 'running' : 'idle'})`);
          emit(`MAGNET ${magnet.toFixed(1)} mm`);
          emit('CAMERA connected');
        }
      },
      enable() { startTemps(); emit('READY (SIMULATED: short waits, no hardware). Press Start.'); },
      disable() { token++; running = false; stopReq = false; heater = false; clearInterval(tempTimer); },
    };
  })();

  function setSim(on) {
    const was = S.sim;
    S.sim = on; $('simToggle').checked = on;
    if (on && !was) { resetLive(); sim.enable(); }
    if (!on && was) { sim.disable(); resetLive(); }
    setConn(); renderProgress(); renderPrompt();
  }
  function resetLive() {
    S.running = false; S.ask = null; S.wait = null; S.done = null; S.step = 0; S.check = null;
    S.temps = []; S.lastTemp = null; S.magnet = null;
    renderCheck(); renderTempNow(); renderMagnet(); drawTemp();
  }
  $('simToggle').addEventListener('change', e => setSim(e.target.checked));

  /* ---------- camera panel ---------- */
  const IP_KEY = 'naf:camip', DEFAULT_IP = '192.168.86.179';
  const validIp = v => /^[A-Za-z0-9.\-]+(:\d{1,5})?$/.test(v);
  let camIp = (() => { const v = store.get(IP_KEY, DEFAULT_IP); return typeof v === 'string' && validIp(v) ? v : DEFAULT_IP; })();
  const secure = location.protocol === 'https:';
  $('camIp').value = camIp;

  const camOpen = $('camOpen');
  function setCamLinks() { camOpen.href = `http://${camIp}/`; }
  setCamLinks();
  $('camForm').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('camIp').value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!validIp(v)) { $('camHelp').textContent = 'That does not look like an IP address. Use something like 192.168.86.179.'; return; }
    camIp = v; $('camIp').value = v; store.set(IP_KEY, v); setCamLinks();
    $('camHelp').textContent = secure ? httpsHelp : 'Saved.';
    if (!secure) restartCam();
  });

  const httpsHelp = 'The camera serves a plain http page on your Wi-Fi. Browsers block a secure (https) site like this one from showing it, so it opens in its own tab. To see it inside this panel, open the dashboard from your own computer (http://localhost).';
  let frameTimer = null, aiTimer = null, camGen = 0;
  function restartCam() {
    camGen++;
    const gen = camGen;
    clearTimeout(frameTimer); clearTimeout(aiTimer);
    const img = $('camImg'), msg = $('camMsg');
    img.hidden = true; msg.hidden = false; msg.textContent = `Connecting to the camera at ${camIp}…`;
    const nextFrame = () => { if (gen === camGen) img.src = `http://${camIp}/capture?t=${Date.now()}`; };
    img.onload = () => { if (gen !== camGen) return; img.hidden = false; msg.hidden = true; frameTimer = setTimeout(nextFrame, 300); };
    img.onerror = () => { if (gen !== camGen) return; img.hidden = true; msg.hidden = false; msg.textContent = `Can’t reach the camera at ${camIp}. Check that it is on and on the same Wi-Fi. Trying again…`; frameTimer = setTimeout(nextFrame, 3000); };
    nextFrame();
    const pollAi = async () => {
      if (gen !== camGen) return;
      try {
        const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 1500);
        const r = await fetch(`http://${camIp}/ai`, { cache: 'no-store', signal: ctl.signal });
        clearTimeout(to);
        renderAi(await r.json());
        aiTimer = setTimeout(pollAi, 500);
      } catch { if (gen === camGen) { $('aiBars').innerHTML = '<p class="fine" style="margin:0">No AI reading yet.</p>'; aiTimer = setTimeout(pollAi, 3000); } }
    };
    pollAi();
  }
  function renderAi(d) {
    if (!d || !Array.isArray(d.labels) || !Array.isArray(d.probs)) return;
    const top = d.label;
    $('aiBars').innerHTML = `<p class="fine" style="margin:0 0 4px">AI says <b>${esc(top)}</b>${isFinite(d.conf) ? `, ${Math.round(d.conf * 100)}% sure` : ''}${isFinite(d.ms) ? ` · ${Math.round(d.ms)} ms` : ''}</p>` +
      d.labels.map((l, i) => { const p = Math.max(0, Math.min(1, +d.probs[i] || 0)); return `<div class="${l === top ? 'top' : ''}"><code>${esc(l)}</code><span class="b"><i style="width:${(p * 100).toFixed(0)}%"></i></span><span>${Math.round(p * 100)}%</span></div>`; }).join('');
  }

  if (secure) {
    $('camHelp').textContent = httpsHelp;
  } else {
    camOpen.hidden = false;
    $('camLive').hidden = false;
    $('camHelp').textContent = 'Live view from the camera board, refreshed about 3 times a second. If it can’t join Wi-Fi, the camera makes its own network called ChipCamera at 192.168.4.1.';
    restartCam();
  }

  /* ---------- start ---------- */
  renderRuns(); renderCheck(); renderTempNow(); renderMagnet(); drawTemp();
  S.sim = false; setSim(true);
})();
