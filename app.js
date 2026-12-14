(function () {
  'use strict';
  const KEY = 'calfov-v1';
  const cam = (name, w, h, p) => ({ name, w, h, p });
  const lens = (name, f, circle, mod) => ({ name, f, circle, mod });
  // ค่าตัวอย่าง — ตรวจกับ datasheet ของรุ่นที่จะซื้อจริงเสมอ
  const DEFAULTS = {
    cams: [
      cam('1.6MP IMX273', 1440, 1080, 3.45), cam('2.3MP IMX174', 1920, 1200, 5.86),
      cam('5MP IMX250', 2448, 2048, 3.45), cam('6MP IMX178', 3072, 2048, 2.4),
      cam('12MP IMX253', 4096, 3000, 3.45), cam('20MP IMX183', 5472, 3648, 2.4)
    ],
    lenses: [
      lens('6 mm', 6, 11.1, 100), lens('8 mm', 8, 11.1, 100), lens('12 mm', 12, 11.1, 100),
      lens('16 mm', 16, 11.1, 100), lens('25 mm', 25, 11.1, 150), lens('35 mm', 35, 11.1, 200),
      lens('50 mm', 50, 11.1, 300), lens('75 mm', 75, 11.1, 500),
      lens('16 mm 1.1"', 16, 17.6, 100), lens('25 mm 1.1"', 25, 17.6, 150), lens('35 mm 1.1"', 35, 17.6, 200)
    ],
    req: { fovW: 100, fovH: 80, margin: 0, wdMin: 250, wdMax: 350, mmpx: 0, fnum: 4, cocPx: 2, lambda: 550, speed: 0, exposure: 1000 },
    cam: '', sel: null
  };
  const clone = o => JSON.parse(JSON.stringify(o));
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let state = clone(DEFAULTS);
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && Array.isArray(saved.cams) && Array.isArray(saved.lenses)) state = Object.assign(state, saved, { req: Object.assign(state.req, saved.req) });
  } catch (e) { /* ข้อมูลเก่าเสีย: ใช้ค่าเริ่มต้น */ }

  const view = View3D($('canvas'));
  const COLS = {
    cams: [['name', 'ชื่อรุ่น'], ['w', 'กว้าง px'], ['h', 'สูง px'], ['p', 'pixel µm']],
    lenses: [['name', 'ชื่อเลนส์'], ['f', 'f mm'], ['circle', 'image ⌀ mm'], ['mod', 'MOD mm']]
  };

  function renderTable(kind) {
    const cols = COLS[kind], isCam = kind === 'cams';
    $(kind).innerHTML = '<thead><tr>' + cols.map(c => `<th>${c[1]}</th>`).join('') +
      (isCam ? '<th>sensor กว้าง mm</th><th>sensor สูง mm</th>' : '') + '<th></th></tr></thead><tbody>' +
      state[kind].map((row, i) => '<tr>' + cols.map(([k, t]) =>
        `<td><input data-kind="${kind}" data-i="${i}" data-k="${k}" aria-label="${t} แถว ${i + 1}" ${k === 'name' ? 'type="text"' : 'type="number" step="any" min="0"'} value="${esc(row[k])}"></td>`).join('') +
        (isCam ? [['sw', 'sensor กว้าง mm', 'w'], ['sh', 'sensor สูง mm', 'h']].map(([k, t, px]) =>
          `<td><input data-kind="cams" data-i="${i}" data-k="${k}" aria-label="${t} แถว ${i + 1}" type="number" step="any" min="0" value="${mm(row, px)}"></td>`).join('') : '') +
        `<td><button class="del" data-kind="${kind}" data-i="${i}" title="ลบแถว" aria-label="ลบ ${esc(row.name)}">×</button></td></tr>`).join('') + '</tbody>';
  }
  const mm = (c, k) => +(c[k] * c.p / 1000).toFixed(3);
  const PX = { sw: 'w', sh: 'h' }; // กรอกขนาดเซนเซอร์ → คำนวณจำนวนพิกเซลกลับให้

  const reqValid = q => q.fovW > 0 && q.fovH > 0 && q.wdMin > 0 && q.wdMax > 0 && q.fnum > 0 && q.margin > -100;
  const BADGE = { ok: 'ใช้ได้', warn: 'ใส่ tube', fail: 'ไม่ผ่าน' };
  let ranked = [], showAll = false;

  function update() {
    localStorage.setItem(KEY, JSON.stringify(state));
    if (!state.cams.some(c => c.name === state.cam)) state.cam = '';
    ranked = reqValid(state.req) ? Optics.rank(state.cams, state.lenses, state.req) : [];
    if (state.cam) ranked = ranked.filter(r => r.cam.name === state.cam);
    const sel = state.sel && ranked.find(r => r.ci === state.sel[0] && r.li === state.sel[1]);
    const cur = sel || ranked[0];
    view.set(cur || null);
    renderAnswer(cur);
    renderResult(cur);
    renderRank(cur);
  }

  function renderCamPick() {
    $('camPick').innerHTML = '<option value="">ให้โปรแกรมเลือกให้</option>' +
      state.cams.map(c => `<option value="${esc(c.name)}">${esc(c.name)} (${c.w}×${c.h})</option>`).join('');
    $('camPick').value = state.cam;
    if ($('camPick').selectedIndex < 0) $('camPick').value = '';
  }

  function renderAnswer(r) {
    if (!r) {
      $('answer').innerHTML = '<p class="empty">กรอกพื้นที่ที่ต้องการเห็นและระยะติดตั้งให้มากกว่า 0 (และมีกล้องกับเลนส์อย่างน้อยอย่างละ 1 รายการ)</p>';
      $('peek').textContent = 'กรอกข้อมูลให้ครบ';
      return;
    }
    const tile = (k, v) => `<div><small>${k}</small><b>${v}</b></div>`;
    const title = r.status === 'fail' ? 'ยังไม่มีคู่ที่ผ่าน ตัวที่ใกล้ที่สุดคือ' : r === ranked[0] ? 'แนะนำ' : 'ที่เลือกอยู่';
    $('answer').className = 'panel answer ' + r.status;
    $('answer').innerHTML =
      `<p class="lead"><span class="badge ${r.status}">${BADGE[r.status]}</span> ${title}</p>` +
      `<h3>กล้อง ${esc(r.cam.name)}<br>เลนส์ ${esc(r.lens.name)}</h3>` +
      '<div class="tiles">' +
      tile('ติดตั้งห่างชิ้นงาน (WD)', r.wd.toFixed(0) + ' mm') +
      tile('มองเห็นจริง', `${r.fovW.toFixed(1)} × ${r.fovH.toFixed(1)} mm`) +
      tile('ความละเอียด', r.mmpx.toFixed(3) + ' mm/px') +
      tile('มุมมอง กว้าง / สูง', `${r.aovH.toFixed(1)}° / ${r.aovV.toFixed(1)}°`) +
      '</div>' +
      r.problems.map(p => `<p class="msg fail">✕ ${esc(p)}</p>`).join('') +
      r.warnings.map(p => `<p class="msg warn">! ${esc(p)}</p>`).join('') +
      (state.sel && r !== ranked[0] ? '<button id="best">กลับไปตัวที่แนะนำ</button>' : '');
    $('peek').innerHTML = `<span class="badge ${r.status}">${BADGE[r.status]}</span> ${esc(r.lens.name)} · WD ${r.wd.toFixed(0)} mm <u>ดูคำตอบ</u>`;
  }

  function renderResult(r) {
    if (!r) { $('result').innerHTML = ''; return; }
    const q = state.req;
    const item = (k, v, note) => `<div class="metric"><dt>${k}</dt><dd>${v}</dd>${note ? `<small>${note}</small>` : ''}</div>`;
    $('result').innerHTML = '<dl>' +
      item('ทางยาวโฟกัสที่เหมาะ', `${r.focalIdealMin.toFixed(1)}–${r.focalIdealMax.toFixed(1)} mm`, '') +
      item('WD ที่ได้พื้นที่พอดี', r.wdExact.toFixed(1) + ' mm', '') +
      item('FOV ทแยง', r.fovD.toFixed(1) + ' mm', (1 / r.mmpx).toFixed(1) + ' px/mm') +
      item('Angle of view H / V / D', `${r.aovH.toFixed(1)}° / ${r.aovV.toFixed(1)}° / ${r.aovD.toFixed(1)}°`, `ที่ระยะอนันต์ H ${r.aovInfH.toFixed(1)}° V ${r.aovInfV.toFixed(1)}°`) +
      item('กำลังขยาย (PMAG)', r.m.toFixed(4) + '×', '') +
      item('Sensor', `${r.s.w.toFixed(2)} × ${r.s.h.toFixed(2)} mm`, `ทแยง ${r.s.diag.toFixed(2)} mm · ${r.s.mp.toFixed(1)} MP`) +
      item('DOF โดยประมาณ', r.dof.toFixed(2) + ' mm', `f/${q.fnum}, CoC ${q.cocPx} px`) +
      item('Airy disk', r.airyUm.toFixed(1) + ' µm', r.airyPx.toFixed(1) + ' px') +
      (r.maxExpUs ? item('Exposure สูงสุด (เบลอ 1 px)', r.maxExpUs.toFixed(0) + ' µs', 'เบลอตอนนี้ ' + r.blurPx.toFixed(1) + ' px') : '') +
      '</dl>';
  }

  function renderRank(cur) {
    const usable = ranked.filter(r => r.status !== 'fail');
    const list = (usable.length ? usable : ranked).slice(0, showAll ? 40 : 4);
    $('count').textContent = `ใช้ได้ ${usable.length} จาก ${ranked.length} คู่`;
    $('rank').innerHTML = list.map(r =>
      `<button class="pick${cur === r ? ' on' : ''}" data-ci="${r.ci}" data-li="${r.li}" aria-pressed="${cur === r}">` +
      `<span class="badge ${r.status}">${BADGE[r.status]}</span><b>${esc(r.cam.name)} + ${esc(r.lens.name)}</b>` +
      `<small>WD ${r.wd.toFixed(0)} mm · เห็น ${r.fovW.toFixed(0)} × ${r.fovH.toFixed(0)} mm · ${r.mmpx.toFixed(3)} mm/px</small></button>`).join('');
    const total = Math.min(40, (usable.length || ranked.length));
    $('more').hidden = total <= 4;
    $('more').textContent = showAll ? 'ย่อรายการ' : `ดูเพิ่ม (${total - 4})`;
  }

  /* CSV: แยกชนิดจากหัวตาราง (pixel_um = กล้อง, focal_mm = เลนส์) */
  const HEAD = {
    cams: ['name', 'width_px', 'height_px', 'pixel_um'],
    lenses: ['name', 'focal_mm', 'image_circle_mm', 'mod_mm']
  };
  function parseCSV(text) {
    const rows = [[]]; let cell = '', q = false;
    text = text.replace(/^﻿/, '');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ',') { rows[rows.length - 1].push(cell); cell = ''; }
      else if (c === '\n') { rows[rows.length - 1].push(cell); cell = ''; rows.push([]); }
      else if (c !== '\r') cell += c;
    }
    rows[rows.length - 1].push(cell);
    return rows.filter(r => r.some(x => x.trim() !== ''));
  }
  function importCSV(text) {
    const rows = parseCSV(text), head = (rows.shift() || []).map(h => h.trim().toLowerCase());
    const kind = head.includes('pixel_um') ? 'cams' : head.includes('focal_mm') ? 'lenses' : null;
    if (!kind || HEAD[kind].some(h => !head.includes(h))) throw new Error('หัวตารางต้องเป็น ' + HEAD.cams.join(',') + ' หรือ ' + HEAD.lenses.join(','));
    const keys = COLS[kind].map(c => c[0]);
    const data = rows.map(r => Object.fromEntries(keys.map((k, i) => {
      const v = (r[head.indexOf(HEAD[kind][i])] || '').trim();
      return [k, k === 'name' ? v : Number(v) || 0];
    }))).filter(o => kind === 'cams' ? o.w > 0 && o.h > 0 && o.p > 0 : o.f > 0);
    if (!data.length) throw new Error('ไม่พบแถวข้อมูลที่ใช้ได้');
    state[kind] = data; state.sel = null;
    renderTable(kind); renderCamPick(); update();
    return `นำเข้า${kind === 'cams' ? 'กล้อง' : 'เลนส์'} ${data.length} รายการ`;
  }
  function exportCSV(kind) {
    const q = v => /[",\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v;
    const text = [HEAD[kind].join(',')].concat(state[kind].map(r => COLS[kind].map(c => q(r[c[0]])).join(','))).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv' }));
    a.download = kind === 'cams' ? 'cameras.csv' : 'lenses.csv';
    a.click(); URL.revokeObjectURL(a.href);
  }

  // จุดเล็กสุดที่ต้องเห็น = 3 พิกเซล → เก็บเป็น mm/px สูงสุด
  function fillReq() {
    document.querySelectorAll('[data-req]').forEach(el => el.value = state.req[el.dataset.req]);
    $('defect').value = state.req.mmpx > 0 ? +(state.req.mmpx * 3).toFixed(3) : '';
  }

  document.addEventListener('input', e => {
    const d = e.target.dataset;
    if (e.target.id === 'camPick') { state.cam = e.target.value; state.sel = null; }
    else if (e.target.id === 'defect') { state.req.mmpx = (Number(e.target.value) || 0) / 3; state.sel = null; }
    else if (d.req) { state.req[d.req] = Number(e.target.value) || 0; state.sel = null; }
    else if (d.kind) {
      const row = state[d.kind][+d.i];
      const val = Number(e.target.value) || 0;
      if (PX[d.k]) { if (row.p > 0) row[PX[d.k]] = Math.round(val * 1000 / row.p); }
      else row[d.k] = d.k === 'name' ? e.target.value : val;
      // อัปเดตช่องที่สัมพันธ์กัน โดยไม่เขียนทับช่องที่กำลังพิมพ์
      if (d.kind === 'cams') e.target.closest('tr').querySelectorAll('input').forEach(el => {
        const k = el.dataset.k;
        if (el === e.target) return;
        if (PX[k]) el.value = mm(row, PX[k]); else if (k === 'w' || k === 'h') el.value = row[k];
      });
      if (d.k === 'name' || d.k === 'w' || d.k === 'h' || PX[d.k]) renderCamPick();
    } else return;
    update();
  });
  const answerTop = () => $('answer').scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.addEventListener('click', e => {
    const t = e.target.closest('button');
    if (!t) return;
    const d = t.dataset;
    if (t.classList.contains('pick')) { state.sel = [+d.ci, +d.li]; update(); answerTop(); }
    else if (t.classList.contains('del')) { state[d.kind].splice(+d.i, 1); state.sel = null; renderTable(d.kind); renderCamPick(); update(); }
    else if (d.add) {
      state[d.add].push(d.add === 'cams' ? cam('กล้องใหม่', 2448, 2048, 3.45) : lens('เลนส์ใหม่', 16, 11.1, 100));
      renderTable(d.add); renderCamPick(); update();
    }
    else if (d.export) exportCSV(d.export);
    else if (d.view) view.view(d.view);
    else if (d.zoom) view.zoomBy(+d.zoom);
    else if (t.id === 'more') { showAll = !showAll; update(); }
    else if (t.id === 'peek') answerTop();
    else if (t.id === 'best') { state.sel = null; update(); }
    else if (t.id === 'reset' && confirm('คืนค่าเริ่มต้นทั้งหมด? กล้องและเลนส์ที่กรอกไว้จะหาย')) {
      state = clone(DEFAULTS); fillReq(); renderTable('cams'); renderTable('lenses'); renderCamPick(); update();
    }
  });
  // ซ่อนแถบลัดบนมือถือเมื่อเห็นคำตอบอยู่แล้ว
  new IntersectionObserver(([x]) => $('peek').classList.toggle('off', x.isIntersecting)).observe($('answer'));
  $('file').addEventListener('change', async e => {
    for (const f of e.target.files) {
      try { $('status').textContent = importCSV(await f.text()); }
      catch (err) { $('status').textContent = f.name + ': ' + err.message; }
    }
    e.target.value = '';
  });

  fillReq(); renderTable('cams'); renderTable('lenses'); renderCamPick(); update();
})();
