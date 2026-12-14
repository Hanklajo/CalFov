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
    sel: null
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
  const BADGE = { ok: 'ผ่าน', warn: 'ใส่ tube', fail: 'ไม่ผ่าน' };
  let ranked = [];

  function update() {
    localStorage.setItem(KEY, JSON.stringify(state));
    ranked = reqValid(state.req) ? Optics.rank(state.cams, state.lenses, state.req) : [];
    const sel = state.sel && ranked.find(r => r.ci === state.sel[0] && r.li === state.sel[1]);
    const cur = sel || ranked[0];
    view.set(cur || null);
    renderResult(cur);
    renderRank(cur);
  }

  function renderResult(r) {
    if (!r) {
      $('result').innerHTML = '<p class="empty">กรอก FOV, WD และ f/# ให้มากกว่า 0 และมีกล้องกับเลนส์อย่างน้อยอย่างละ 1 แถว</p>';
      $('verdict').innerHTML = '';
      return;
    }
    const q = state.req;
    $('verdict').innerHTML =
      `<span class="badge ${r.status}">${BADGE[r.status]}</span> <b>${esc(r.cam.name)} + ${esc(r.lens.name)}</b>` +
      `<span class="hint">ทางยาวโฟกัสในอุดมคติ ${r.focalIdealMin.toFixed(1)}–${r.focalIdealMax.toFixed(1)} mm สำหรับ WD ${Math.min(q.wdMin, q.wdMax)}–${Math.max(q.wdMin, q.wdMax)} mm</span>` +
      r.problems.map(p => `<span class="msg fail">✕ ${esc(p)}</span>`).join('') +
      r.warnings.map(p => `<span class="msg warn">! ${esc(p)}</span>`).join('');
    const item = (k, v, note) => `<div class="metric"><dt>${k}</dt><dd>${v}</dd>${note ? `<small>${note}</small>` : ''}</div>`;
    $('result').innerHTML = '<dl>' +
      item('WD', r.wd.toFixed(1) + ' mm', 'WD ที่ได้ FOV พอดี ' + r.wdExact.toFixed(1)) +
      item('FOV (W × H)', r.fovW.toFixed(1) + ' × ' + r.fovH.toFixed(1) + ' mm', 'ทแยง ' + r.fovD.toFixed(1) + ' mm') +
      item('mm/px', r.mmpx.toFixed(4), (1 / r.mmpx).toFixed(1) + ' px/mm') +
      item('Angle of view H / V / D', `${r.aovH.toFixed(1)}° / ${r.aovV.toFixed(1)}° / ${r.aovD.toFixed(1)}°`, `ที่ระยะอนันต์ H ${r.aovInfH.toFixed(1)}° V ${r.aovInfV.toFixed(1)}°`) +
      item('กำลังขยาย (PMAG)', r.m.toFixed(4) + '×', '') +
      item('Sensor', `${r.s.w.toFixed(2)} × ${r.s.h.toFixed(2)} mm`, `ทแยง ${r.s.diag.toFixed(2)} mm · ${r.s.mp.toFixed(1)} MP`) +
      item('DOF โดยประมาณ', r.dof.toFixed(2) + ' mm', `f/${state.req.fnum}, CoC ${state.req.cocPx} px`) +
      item('Airy disk', r.airyUm.toFixed(1) + ' µm', r.airyPx.toFixed(1) + ' px') +
      (r.maxExpUs ? item('Exposure สูงสุด (เบลอ 1 px)', r.maxExpUs.toFixed(0) + ' µs', 'เบลอตอนนี้ ' + r.blurPx.toFixed(1) + ' px') : '') +
      '</dl>';
  }

  function renderRank(cur) {
    const only = $('onlyOk').checked;
    const list = ranked.filter(r => !only || r.status !== 'fail');
    $('count').textContent = `ใช้ได้ ${ranked.filter(r => r.status !== 'fail').length} จาก ${ranked.length} คู่`;
    $('rank').innerHTML = !list.length ? '<tbody><tr><td class="empty">ไม่มีคู่ที่ผ่าน — ลองขยายช่วง WD, ลด mm/px ที่ต้องการ หรือเพิ่มกล้อง/เลนส์</td></tr></tbody>' :
      '<thead><tr><th>ผล</th><th>กล้อง</th><th>เลนส์</th><th>WD mm</th><th>FOV mm</th><th>mm/px</th><th>มุม H°</th><th>FOV เกิน</th></tr></thead><tbody>' +
      list.slice(0, 40).map(r => `<tr tabindex="0" data-ci="${r.ci}" data-li="${r.li}" class="${cur && r.ci === cur.ci && r.li === cur.li ? 'on' : ''}">` +
        `<td><span class="badge ${r.status}">${BADGE[r.status]}</span></td><td>${esc(r.cam.name)}</td><td>${esc(r.lens.name)}</td>` +
        `<td>${r.wd.toFixed(0)}</td><td>${r.fovW.toFixed(1)} × ${r.fovH.toFixed(1)}</td><td>${r.mmpx.toFixed(4)}</td><td>${r.aovH.toFixed(1)}</td>` +
        `<td>${r.covers ? '+' + ((r.excess - 1) * 100).toFixed(0) + '%' : '—'}</td></tr>`).join('') + '</tbody>';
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
    renderTable(kind); update();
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

  function fillReq() { document.querySelectorAll('[data-req]').forEach(el => el.value = state.req[el.dataset.req]); }

  document.addEventListener('input', e => {
    const d = e.target.dataset;
    if (d.req) state.req[d.req] = Number(e.target.value) || 0;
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
    } else return;
    update();
  });
  $('onlyOk').addEventListener('change', update);
  document.addEventListener('click', e => {
    const t = e.target.closest('button, tr[data-ci]');
    if (!t) return;
    if (t.matches('tr')) { state.sel = [+t.dataset.ci, +t.dataset.li]; update(); }
    else if (t.classList.contains('del')) { state[t.dataset.kind].splice(+t.dataset.i, 1); state.sel = null; renderTable(t.dataset.kind); update(); }
    else if (t.dataset.add) {
      const k = t.dataset.add;
      state[k].push(k === 'cams' ? cam('กล้องใหม่', 2448, 2048, 3.45) : lens('เลนส์ใหม่', 16, 11.1, 100));
      renderTable(k); update();
    }
    else if (t.dataset.export) exportCSV(t.dataset.export);
    else if (t.dataset.view) view.view(t.dataset.view);
    else if (t.id === 'best') { state.sel = null; update(); }
    else if (t.id === 'reset' && confirm('คืนค่าเริ่มต้นทั้งหมด? กล้องและเลนส์ที่กรอกไว้จะหาย')) {
      state = clone(DEFAULTS); fillReq(); renderTable('cams'); renderTable('lenses'); update();
    }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('tr[data-ci]')) e.target.click(); });
  $('file').addEventListener('change', async e => {
    for (const f of e.target.files) {
      try { $('status').textContent = importCSV(await f.text()); }
      catch (err) { $('status').textContent = f.name + ': ' + err.message; }
    }
    e.target.value = '';
  });

  fillReq(); renderTable('cams'); renderTable('lenses'); update();
})();
