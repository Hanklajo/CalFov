/* สูตรเลนส์บาง (thin lens) — ใช้ได้ทั้งในเบราว์เซอร์และ Node (สำหรับทดสอบ)
   หน่วย: mm ยกเว้น pixel size (µm), exposure (µs)
   WD = ระยะจากเลนส์ (principal plane โดยประมาณ) ถึงชิ้นงาน */
(function (root) {
  'use strict';
  const deg = r => r * 180 / Math.PI;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function sensor(cam) {
    const w = cam.w * cam.p / 1000, h = cam.h * cam.p / 1000;
    return { w, h, diag: Math.hypot(w, h), mp: cam.w * cam.h / 1e6 };
  }

  /* กำลังขยายที่ทำให้ภาพครอบคลุม FOV ที่ต้องการทั้งสองแกน */
  function requiredM(cam, req) {
    const s = sensor(cam), k = 1 + (req.margin || 0) / 100;
    const needW = req.fovW * k, needH = req.fovH * k;
    return { m: Math.min(s.w / needW, s.h / needH), needW, needH };
  }

  const focalFor = (wd, m) => wd * m / (1 + m);

  function evaluate(cam, lens, req) {
    const s = sensor(cam), r = requiredM(cam, req), f = lens.f;
    const wdMin = Math.min(req.wdMin, req.wdMax), wdMax = Math.max(req.wdMin, req.wdMax);
    const mod = lens.mod || 0;
    const wdExact = f * (1 + 1 / r.m);
    const lower = mod <= wdMax ? Math.max(wdMin, mod) : wdMin;
    const wd = Math.max(clamp(wdExact, lower, wdMax), f * 1.02);
    const m = f / (wd - f);
    const v = f * (1 + m);
    const fovW = s.w / m, fovH = s.h / m, fovD = s.diag / m;
    const mmpx = cam.p / 1000 / m;

    // ต้องใช้แหวนต่อ (extension tube) เมื่อ WD สั้นกว่า MOD ของเลนส์
    let ext = 0;
    if (mod > f && wd < mod - 1e-6) ext = Math.max(0, f * m - f * f / (mod - f));

    const N = req.fnum, c = (req.cocPx || 2) * cam.p / 1000;
    const dof = 2 * N * c * (1 + m) / (m * m);
    const airyUm = 2.44 * (req.lambda || 550) / 1000 * N * (1 + m);
    const blurPx = req.speed > 0 ? req.speed * (req.exposure || 0) * 1e-6 / mmpx : 0;
    const maxExpUs = req.speed > 0 ? mmpx / req.speed * 1e6 : null;

    const covers = fovW >= r.needW - 1e-6 && fovH >= r.needH - 1e-6;
    const circleOk = !lens.circle || lens.circle >= s.diag - 0.05;
    const mmpxOk = !req.mmpx || mmpx <= req.mmpx + 1e-9;
    const modOk = ext === 0;
    const wdOk = wd >= wdMin - 1e-6 && wd <= wdMax + 1e-6;

    const problems = [], warnings = [];
    if (!covers) problems.push('FOV ไม่ครอบคลุม (ต้องใช้ WD ' + wdExact.toFixed(0) + ' mm)');
    if (!circleOk) problems.push('Image circle ' + lens.circle + ' mm เล็กกว่าเซนเซอร์ ' + s.diag.toFixed(1) + ' mm (ขอบมืด)');
    if (!mmpxOk) problems.push('ความละเอียด ' + mmpx.toFixed(4) + ' mm/px หยาบกว่าที่ต้องการ');
    if (!wdOk) problems.push('WD อยู่นอกช่วงที่กำหนด');
    if (!modOk) warnings.push('ต้องใส่ extension tube ≈ ' + ext.toFixed(1) + ' mm (MOD ' + mod + ' mm)');
    if (airyUm > 3 * cam.p) warnings.push('f/' + N + ' เกิด diffraction: Airy disk ' + airyUm.toFixed(1) + ' µm > 3 พิกเซล');
    if (blurPx > 1) warnings.push('ภาพเบลอจากการเคลื่อนที่ ' + blurPx.toFixed(1) + ' px (exposure ควร ≤ ' + maxExpUs.toFixed(0) + ' µs)');

    const status = problems.length ? 'fail' : (modOk ? 'ok' : 'warn');
    return {
      cam, lens, s, req: r, wd, wdExact, m, v, fovW, fovH, fovD, mmpx, ext,
      dof, airyUm, airyPx: airyUm / cam.p, blurPx, maxExpUs,
      aovH: deg(2 * Math.atan(s.w / (2 * v))),
      aovV: deg(2 * Math.atan(s.h / (2 * v))),
      aovD: deg(2 * Math.atan(s.diag / (2 * v))),
      aovInfH: deg(2 * Math.atan(s.w / (2 * f))),
      aovInfV: deg(2 * Math.atan(s.h / (2 * f))),
      focalIdealMin: focalFor(wdMin, r.m), focalIdealMax: focalFor(wdMax, r.m),
      excess: (fovW * fovH) / (r.needW * r.needH),
      covers, circleOk, mmpxOk, modOk, problems, warnings, status
    };
  }

  /* จัดอันดับทุกคู่ กล้อง × เลนส์: ผ่าน > ต้องใส่แหวน > ไม่ผ่าน, แล้วเสียพิกเซลน้อยสุด, แล้วกล้อง MP ต่ำสุด */
  function rank(cams, lenses, req) {
    const order = { ok: 0, warn: 1, fail: 2 };
    const out = [];
    cams.forEach((c, ci) => lenses.forEach((l, li) => {
      if (c.w > 0 && c.h > 0 && c.p > 0 && l.f > 0) out.push(Object.assign(evaluate(c, l, req), { ci, li }));
    }));
    return out.sort((a, b) =>
      order[a.status] - order[b.status] ||
      a.problems.length - b.problems.length ||
      a.excess - b.excess ||
      a.s.mp - b.s.mp);
  }

  const api = { sensor, requiredM, focalFor, evaluate, rank };
  if (typeof module !== 'undefined') module.exports = api; else root.Optics = api;
})(this);
