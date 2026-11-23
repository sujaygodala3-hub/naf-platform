/* Live dashboard: reads one JSON object per line from the ESP32 over Web Serial,
   or plays a simulated run. Past runs are kept in localStorage. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- protocol steps ---------- */
  const STEPS = [
    { id: 'prime', label: 'Prime' },
    { id: 'load', label: 'Load' },
    { id: 'capture', label: 'Capture' },
    { id: 'pellet', label: 'Pellet' },
    { id: 'wash_1', label: 'Wash 1' },
    { id: 'wash_2', label: 'Wash 2' },
    { id: 'wash_3', label: 'Wash 3' },
    { id: 'label', label: 'Enzyme label' },
    { id: 'wash_4', label: 'Wash' },
    { id: 'substrate', label: 'Substrate' },
    { id: 'measure', label: 'Measure' },
  ];
  const ALIAS = { enzyme: 'label', enzyme_label: 'label', label_wash: 'wash_4', wash_label: 'wash_4', wash4: 'wash_4', wash1: 'wash_1', wash2: 'wash_2', wash3: 'wash_3', finished: 'done', complete: 'done' };
  const norm = s => { const k = String(s || '').toLowerCase().trim().replace(/[\s-]+/g, '_'); return ALIAS[k] || k; };
  const stepIndex = id => STEPS.findIndex(s => s.id === id);
  const stepLabel = id => (STEPS.find(s => s.id === id) || {}).label || (id === 'done' ? 'Done' : id);

  const timeline = $('timeline');
  timeline.innerHTML = STEPS.map((s, i) => `<li data-step="${s.id}"><small>${String(i + 1).padStart(2, '0')}</small>${s.label}</li>`).join('');
  const tItems = [...timeline.children];

  /* ---------- state ---------- */
  let run = null;          // the run being shown
  let source = null;       // 'device' | 'simulated' while live
  const RUNS_KEY = 'naf:runs', MAX_RUNS = 15;

  function newRun(src) {
    run = { id: Date.now().toString(36), source: src, started: new Date().toISOString(), rows: [], temps: [], curve: null, result: null, step: null, maxStep: -1, retries: {}, failed: null };
    resetView();
    setSimBanner(src === 'simulated');
  }

  /* ---------- incoming messages ---------- */
  function handle(msg, { replay = false } = {}) {
    if (!msg || typeof msg !== 'object') return;
    const step = msg.step != null ? norm(msg.step) : null;
    if (!run || (run.result && step && step !== 'done')) newRun(source || 'device');
    if (!replay) run.rows.push(msg);
    const t = Number.isFinite(+msg.t) ? +msg.t : null;

    if (step) setStep(step, msg);
    if (Number.isFinite(+msg.temp) && msg.temp !== null) { run.temps.push([t ?? run.temps.length, +msg.temp]); drawTemp(); }
    if (msg.cam && typeof msg.cam === 'object') setCam(msg.cam);
    if (Array.isArray(msg.curve)) { run.curve = msg.curve.filter(p => Array.isArray(p) && p.length >= 2 && isFinite(p[0]) && isFinite(p[1])).map(p => [+p[0], +p[1]]); drawCurve(); }
    if (msg.event) log(`${fmtT(t)} ${msg.event}`, /fail|unreliable|error/i.test(msg.event) ? 'e' : /retry|again|bubble/i.test(msg.event) ? 'w' : '');
    if (msg.result && typeof msg.result === 'object') { run.result = msg.result; setResult(msg.result); if (!replay) saveRun(); }
  }

  function setStep(step, msg) {
    const i = stepIndex(step);
    const prev = run.step;
    if (step === 'done') {
      tItems.forEach(li => { li.classList.remove('now'); if (!li.classList.contains('fail')) li.classList.add('done'); });
      $('stepNow').textContent = `${fmtT(msg.t)} · Done`;
      if (prev !== 'done') { log(`${fmtT(msg.t)} Run finished`, 's'); announce('Run finished.'); }
      run.step = 'done';
      return;
    }
    if (i < 0) { if (prev !== step) log(`${fmtT(msg.t)} Unknown step "${step}"`, 'w'); run.step = step; return; }
    const repeat = prev !== step && i <= run.maxStep;
    if (msg.retry || repeat) { run.retries[step] = (run.retries[step] || 0) + 1; tItems[i].classList.add('retry'); }
    run.maxStep = Math.max(run.maxStep, i);
    tItems.forEach((li, j) => { li.classList.toggle('now', j === i); li.classList.toggle('done', j < i || (j <= run.maxStep && j !== i)); });
    const tries = run.retries[step] ? ` (try ${run.retries[step] + 1})` : '';
    $('stepNow').textContent = `${fmtT(msg.t)} · ${stepLabel(step)}${tries}`;
    if (prev !== step) { log(`${fmtT(msg.t)} Step: ${stepLabel(step)}${tries}`); announce(`Step ${i + 1}: ${stepLabel(step)}${tries}.`); }
    run.step = step;
  }

  function setCam(cam) {
    const conf = clamp01(+cam.conf);
    if (cam.bubble != null && isFinite(cam.bubble)) {
      const b = clamp01(+cam.bubble), seen = b >= 0.5;
      setCard('Bubble', seen ? 'Bubble seen' : 'None', seen ? 'bad' : 'good', seen ? b : 1 - b);
    }
    if (cam.beads) setCard('Beads', String(cam.beads), String(cam.beads).toLowerCase() === 'pelleted' ? 'good' : '', conf);
    if (cam.fluid) setCard('Fluid', String(cam.fluid), String(cam.fluid).toLowerCase() === 'empty' ? 'bad' : 'good', conf);
  }
  function setCard(name, text, cls, conf) {
    const v = $('cam' + name);
    v.textContent = text; v.className = 'val ' + (cls || '');
    const has = Number.isFinite(conf);
    $('bar' + name).firstElementChild.style.width = has ? `${conf * 100}%` : '0';
    $('bar' + name).classList.toggle('warn', has && conf < 0.7);
    $('conf' + name).textContent = has ? `${Math.round(conf * 100)}%` : '—';
  }

  function setResult(r) {
    const q = String(r.quality || 'unknown').toLowerCase();
    const ok = q === 'ok';
    const val = $('resVal');
    const conf = clamp01(+r.conf);
    if (ok && isFinite(r.value)) { val.innerHTML = `${esc((+r.value).toFixed(2))}<small>${esc(r.unit || '')}</small>`; val.classList.remove('blank'); }
    else { val.textContent = '—'; val.classList.add('blank'); }
    const qual = $('resQual');
    qual.className = 'qual ' + (ok ? 'ok' : 'bad');
    qual.textContent = ok ? 'Quality: OK' : `Quality: ${q}`;
    $('resConf').textContent = Number.isFinite(conf) ? `${Math.round(conf * 100)}%` : '—';
    $('barRes').firstElementChild.style.width = Number.isFinite(conf) ? `${conf * 100}%` : '0';
    $('resNote').textContent = ok ? 'Every step passed its check.' : 'This run did not pass its checks, so no reading is reported.';
    $('resSrc').innerHTML = run && run.source === 'simulated' ? '<span class="tagsim">Simulated</span>' : '';
    log(`Result: ${ok ? `${(+r.value).toFixed(2)} ${r.unit || ''}` : 'no reading'} · quality ${q}${Number.isFinite(conf) ? ` · confidence ${Math.round(conf * 100)}%` : ''}`, ok ? 's' : 'e');
    announce(ok ? 'Run complete, quality OK.' : `Run flagged: ${q}. No reading reported.`);
  }

  function resetView() {
    tItems.forEach(li => li.className = '');
    $('stepNow').textContent = 'Waiting for a run';
    ['Bubble', 'Beads', 'Fluid'].forEach(n => { $('cam' + n).textContent = '—'; $('cam' + n).className = 'val'; $('bar' + n).firstElementChild.style.width = 0; $('conf' + n).textContent = '—'; });
    $('resVal').textContent = '—'; $('resVal').classList.add('blank');
    $('resQual').className = 'qual none'; $('resQual').textContent = 'No result yet';
    $('resConf').textContent = '—'; $('barRes').firstElementChild.style.width = 0;
    $('resNote').textContent = 'A reading appears only when the run passes every check.';
    $('resSrc').textContent = '';
    $('log').innerHTML = '';
    drawTemp(); drawCurve();
  }

  /* ---------- log + helpers ---------- */
  function log(text, cls = '') {
    const el = $('log'), d = document.createElement('div');
    d.textContent = text; if (cls) d.className = cls;
    el.appendChild(d);
    if (el.children.length > 600) el.firstChild.remove();
    el.scrollTop = el.scrollHeight;
  }
  $('clearLog').onclick = () => { $('log').innerHTML = ''; };
  const announce = t => { $('announcer').textContent = t; };
  const fmtT = t => Number.isFinite(+t) && t !== null ? `[${(+t).toFixed(1).padStart(6)} s]` : '[  —   ]';
  const clamp01 = x => Number.isFinite(x) ? Math.min(Math.max(x, 0), 1) : NaN;
  function setSimBanner(on) { $('simBanner').hidden = !on; }
  function setConn(state, text) { const c = $('conn'); c.className = 'conn ' + (state || ''); c.lastElementChild.textContent = text; }

  /* ---------- charts (plain canvas) ---------- */
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  function plot(canvas, pts, o) {
    const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    if (!pts.length) return;
    const L = 46, R = 12, T = 10, B = 34, pw = w - L - R, ph = h - T - B;
    let [x0, x1] = o.x || [Math.min(...pts.map(p => p[0])), Math.max(...pts.map(p => p[0]))];
    let y0 = Math.min(...pts.map(p => p[1]), ...(o.yInclude || [])), y1 = Math.max(...pts.map(p => p[1]), ...(o.yInclude || []));
    if (x1 === x0) x1 = x0 + 1;
    const pad = (y1 - y0) * 0.1 || 0.5; y0 -= pad; y1 += pad;
    const X = x => L + (x - x0) / (x1 - x0) * pw, Y = y => T + (1 - (y - y0) / (y1 - y0)) * ph;
    g.font = '12px Inter, system-ui, sans-serif'; g.fillStyle = css('--muted'); g.strokeStyle = css('--line'); g.lineWidth = 1;
    for (let k = 0; k <= 4; k++) {
      const yv = y0 + (y1 - y0) * k / 4, yy = Y(yv);
      g.beginPath(); g.moveTo(L, yy); g.lineTo(w - R, yy); g.stroke();
      g.textAlign = 'right'; g.fillText(yv.toFixed(o.yDec ?? 1), L - 6, yy + 4);
    }
    g.textAlign = 'center';
    for (let k = 0; k <= 4; k++) { const xv = x0 + (x1 - x0) * k / 4; g.fillText(xv.toFixed(o.xDec ?? 0), X(xv), h - B + 18); }
    g.fillText(o.xLabel, L + pw / 2, h - 2);
    if (o.target != null) {
      g.save(); g.setLineDash([6, 5]); g.strokeStyle = css('--warn'); g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(L, Y(o.target)); g.lineTo(w - R, Y(o.target)); g.stroke(); g.restore();
    }
    g.strokeStyle = css('--accent'); g.lineWidth = 2.2; g.lineJoin = 'round';
    g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.stroke();
  }
  function drawTemp() {
    const pts = run ? run.temps : [];
    $('tempEmpty').hidden = pts.length > 0;
    plot($('tempChart'), pts, { xLabel: 'Time (s)', target: 37, yInclude: [36, 38], yDec: 1 });
    const last = pts[pts.length - 1];
    $('tempNow').textContent = last ? `${last[1].toFixed(1)} °C` : '—';
    $('tempChart').setAttribute('aria-label', last ? `Chip temperature over time. Latest ${last[1].toFixed(1)} °C, target 37 °C.` : 'Chip temperature over time. No data yet.');
  }
  function drawCurve() {
    const pts = run && run.curve ? run.curve : [];
    $('curveEmpty').hidden = pts.length > 0;
    plot($('curveChart'), pts, { xLabel: 'Potential (V)', xDec: 2, yDec: 2 });
    if (pts.length) {
      const peak = pts.reduce((a, b) => b[1] > a[1] ? b : a);
      $('curveNow').textContent = `${pts.length} points`;
      $('curveChart').setAttribute('aria-label', `Potentiostat curve with ${pts.length} points. Highest current ${peak[1].toFixed(2)} at ${peak[0].toFixed(2)} V.`);
    } else { $('curveNow').textContent = '—'; $('curveChart').setAttribute('aria-label', 'Potentiostat curve. No data yet.'); }
  }
  let rT; addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { drawTemp(); drawCurve(); }, 120); });

  /* ---------- Web Serial ---------- */
  const hasSerial = 'serial' in navigator;
  let port = null, reader = null, closed = null, keepReading = false;
  if (!hasSerial) { $('noSerial').hidden = false; $('connectBtn').disabled = true; $('baud').disabled = true; }
  else if (!window.isSecureContext) { $('serialHint').hidden = false; $('serialHint').textContent = 'USB connections need a secure page. Open this site over https, or from localhost.'; $('connectBtn').disabled = true; }

  $('connectBtn').onclick = async () => {
    try {
      port = await navigator.serial.requestPort();
      await port.open({ baudRate: +$('baud').value });
    } catch (err) {
      if (err && err.name !== 'NotFoundError') { log(`Could not open the port: ${err.message}`, 'e'); setConn('', 'Not connected'); }
      port = null; return;
    }
    source = 'device';
    run = null; resetView(); setSimBanner(false);
    setConn('live', 'Device connected');
    $('connectBtn').hidden = true; $('disconnectBtn').hidden = false; $('demoBtn').disabled = true; $('baud').disabled = true;
    log('Connected. Waiting for messages…', 's');
    readLoop();
  };
  async function readLoop() {
    keepReading = true;
    const decoder = new TextDecoderStream();
    closed = port.readable.pipeTo(decoder.writable).catch(() => {});
    reader = decoder.readable.getReader();
    let buf = '';
    try {
      while (keepReading) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        let nl;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
          if (!line) continue;
          if (line[0] === '{') {
            try { handle(JSON.parse(line)); } catch { log(`Could not read: ${line.slice(0, 120)}`, 'w'); }
          } else log(line);
        }
        if (buf.length > 100000) buf = '';
      }
    } catch (err) { log(`Connection lost: ${err.message}`, 'e'); }
    finally { try { reader.releaseLock(); } catch { /* already released */ } }
    await disconnect(true);
  }
  async function disconnect(fromLoop) {
    if (!port) return;
    keepReading = false;
    if (!fromLoop && reader) { try { await reader.cancel(); } catch { /* ignore */ } return; } // the loop finishes the job
    try { await closed; } catch { /* ignore */ }
    try { await port.close(); } catch { /* ignore */ }
    port = null; reader = null; source = null;
    if (run && run.rows.length && !run.result) { run.incomplete = true; saveRun(); log('Disconnected before the run finished. Saved as incomplete.', 'w'); }
    else log('Disconnected.');
    setConn('', 'Not connected');
    $('connectBtn').hidden = false; $('disconnectBtn').hidden = true; $('demoBtn').disabled = false; $('baud').disabled = false;
  }
  $('disconnectBtn').onclick = () => disconnect(false);
  if (hasSerial) navigator.serial.addEventListener('disconnect', e => { if (port && e.target === port) disconnect(false); });

  /* ---------- simulated run ---------- */
  function simScript() {
    const out = [], R = (a, b) => a + Math.random() * (b - a);
    const plan = [['prime', 0, 22], ['load', 22, 44], ['capture', 44, 160], ['pellet', 160, 186], ['wash_1', 186, 214], ['wash_2', 214, 242], ['wash_3', 242, 270],
      ['label', 270, 330], ['wash_4', 330, 358], ['substrate', 358, 392], ['measure', 392, 412]];
    const temp = t => 37 - 10.5 * Math.exp(-t / 26) + R(-0.06, 0.06) + (t > 30 && t < 70 ? 0.25 * Math.sin((t - 30) / 6) * Math.exp(-(t - 30) / 20) : 0);
    let loadRetry = false;
    for (const [step, a, b] of plan) {
      for (let t = a; t < b; t += 2) {
        const msg = { t: +t.toFixed(1), step, temp: +temp(t).toFixed(2) };
        let bubble = R(0.01, 0.05), beads = 'spread', fluid = 'filled', conf = R(0.88, 0.96);
        if (step === 'prime') fluid = t < 12 ? 'empty' : 'filled';
        if (step === 'load' && t >= 28 && t < 34) { bubble = R(0.78, 0.9); conf = R(0.8, 0.88); }
        if (step === 'pellet') beads = t < 176 ? 'spread' : 'pelleted';
        if (/^wash/.test(step) || step === 'substrate' || step === 'measure') beads = 'pelleted';
        if (step === 'label') beads = t < 280 ? 'pelleted' : 'spread';
        if (step === 'wash_4') beads = t < 340 ? 'spread' : 'pelleted';
        msg.cam = { bubble: +bubble.toFixed(2), beads, fluid, conf: +conf.toFixed(2) };
        if (step === 'load' && t === 28) msg.event = 'Bubble seen in the chamber, holding the step';
        if (step === 'load' && t === 34 && !loadRetry) { loadRetry = true; msg.retry = 1; msg.event = 'Bubble cleared, retrying load (try 2)'; }
        if (step === 'capture' && t === 44) msg.event = 'Chip at 37 °C, capture timer started';
        if (step === 'pellet' && t === 160) msg.event = 'Magnet sled moving under the chip';
        if (step === 'pellet' && t === 176) msg.event = 'Camera confirms pellet';
        if (step === 'measure' && t === 392) msg.event = 'Potentiostat sweep started';
        out.push(msg);
      }
    }
    const curve = [];
    for (let E = -0.2; E <= 0.401; E += 0.01) curve.push([+E.toFixed(2), +(0.1 + 0.05 * E + 0.32 * Math.exp(-(((E - 0.12) / 0.06) ** 2)) + R(-0.006, 0.006)).toFixed(3)]);
    out.push({ t: 412.0, step: 'measure', curve, event: 'Signal model: clean curve, no fouling seen' });
    out.push({ t: 420.0, step: 'done', temp: 37.02, result: { value: +R(0.3, 0.36).toFixed(2), unit: 'a.u.', quality: 'ok', conf: 0.88 } });
    return out;
  }
  let simTimer = null;
  $('demoBtn').onclick = () => {
    stopSim(true);
    source = 'simulated'; newRun('simulated');
    setConn('sim', 'Simulated run');
    $('demoBtn').hidden = true; $('stopBtn').hidden = false; $('connectBtn').disabled = true;
    log('Simulated run started. No device is connected and none of this is real data.', 'w');
    const script = simScript();
    let i = 0;
    const next = () => {
      if (i >= script.length) { stopSim(); return; }
      handle(script[i]);
      const gap = i + 1 < script.length ? (script[i + 1].t - script[i].t) : 0;
      i++;
      simTimer = setTimeout(next, Math.max(30, gap * 90)); // about 11x faster than real time
    };
    next();
  };
  function stopSim(silent) {
    if (simTimer) { clearTimeout(simTimer); simTimer = null; if (!silent && run && !run.result) log('Simulated run stopped.', 'w'); }
    if (source === 'simulated') source = null;
    $('demoBtn').hidden = false; $('stopBtn').hidden = true; $('connectBtn').disabled = !hasSerial || !window.isSecureContext;
    if (!port) setConn(run && run.source === 'simulated' ? 'sim' : '', run && run.source === 'simulated' ? 'Showing simulated data' : 'Not connected');
  }
  $('stopBtn').onclick = () => stopSim(false);

  /* ---------- past runs ---------- */
  const loadRuns = () => { try { return JSON.parse(localStorage.getItem(RUNS_KEY)) || []; } catch { return []; } };
  function storeRuns(list) {
    while (list.length) {
      try { localStorage.setItem(RUNS_KEY, JSON.stringify(list)); return; }
      catch { list.pop(); } // storage full: drop the oldest
    }
  }
  function saveRun() {
    if (!run || !run.rows.length) return;
    const list = loadRuns().filter(r => r.id !== run.id);
    list.unshift({ id: run.id, source: run.source, started: run.started, incomplete: !!run.incomplete, result: run.result, rows: run.rows });
    storeRuns(list.slice(0, MAX_RUNS));
    renderRuns();
  }
  function renderRuns() {
    const list = loadRuns(), ul = $('runs');
    if (!list.length) { ul.innerHTML = '<li><small>No saved runs yet. Finished runs are saved here automatically.</small></li>'; return; }
    ul.innerHTML = list.map(r => {
      const d = new Date(r.started);
      const q = r.result ? String(r.result.quality || 'unknown') : (r.incomplete ? 'incomplete' : 'no result');
      return `<li><span><b>${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${r.source === 'simulated' ? '<span class="tagsim">Simulated</span>' : ''}</b><small>${r.rows.length} messages · ${esc(q)}</small></span>
        <span class="acts"><button class="mini ghost" type="button" data-view="${r.id}">View</button><button class="mini" type="button" data-csv="${r.id}">Download CSV</button><button class="mini ghost" type="button" data-del="${r.id}" aria-label="Delete this run">×</button></span></li>`;
    }).join('');
  }
  $('runs').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const list = loadRuns();
    const r = list.find(x => x.id === (b.dataset.view || b.dataset.csv || b.dataset.del));
    if (!r) return;
    if (b.dataset.csv) downloadCSV(r);
    else if (b.dataset.del) { if (confirm('Delete this saved run from this computer?')) { storeRuns(list.filter(x => x.id !== r.id)); renderRuns(); } }
    else if (b.dataset.view) {
      if (simTimer || port) { log('Stop the live run before viewing a saved one.', 'w'); return; }
      run = { ...r, temps: [], curve: null, step: null, maxStep: -1, retries: {}, result: null };
      resetView(); setSimBanner(r.source === 'simulated');
      setConn(r.source === 'simulated' ? 'sim' : '', r.source === 'simulated' ? 'Showing simulated data' : 'Showing a saved run');
      log(`Viewing saved run from ${new Date(r.started).toLocaleString()}`, 's');
      r.rows.forEach(m => handle(m, { replay: true }));
    }
  });
  function downloadCSV(r) {
    const cols = ['source', 't', 'step', 'temp_c', 'bubble', 'beads', 'fluid', 'cam_conf', 'retry', 'event', 'potential_v', 'current', 'result_value', 'result_unit', 'result_quality', 'result_conf'];
    const q = v => v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
    const lines = [cols.join(',')];
    r.rows.forEach(m => {
      const c = m.cam || {}, res = m.result || {};
      const base = { source: r.source, t: m.t, step: m.step, temp_c: m.temp, bubble: c.bubble, beads: c.beads, fluid: c.fluid, cam_conf: c.conf, retry: m.retry, event: m.event,
        result_value: res.value, result_unit: res.unit, result_quality: res.quality, result_conf: res.conf };
      lines.push(cols.map(k => q(base[k])).join(','));
      if (Array.isArray(m.curve)) m.curve.forEach(p => lines.push(cols.map(k => q(k === 'potential_v' ? p[0] : k === 'current' ? p[1] : k === 'source' || k === 't' || k === 'step' ? base[k] : '')).join(',')));
    });
    const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `run-${r.started.slice(0, 19).replace(/[:T]/g, '-')}${r.source === 'simulated' ? '-SIMULATED' : ''}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  renderRuns();
  resetView();
})();
