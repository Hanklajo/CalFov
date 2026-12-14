/* ตัววาด 3D บน canvas (ไม่ใช้ไลบรารี) — หน่วยเป็น mm จริง, Z ชี้ขึ้น, ชิ้นงานอยู่ที่ z=0 */
(function () {
  'use strict';
  const VIEWS = { iso: [-0.65, 0.38], front: [0, 0], side: [-Math.PI / 2, 0], top: [0, Math.PI / 2] };

  function View3D(canvas) {
    const ctx = canvas.getContext('2d');
    let yaw = VIEWS.iso[0], pitch = VIEWS.iso[1], zoom = 1, data = null, drag = null;
    let W = 0, H = 0, scale = 1, cz = 0, dist = 1;

    function project(p) {
      const x = p[0], y = p[1], z = p[2] - cz;
      const xr = x * Math.cos(yaw) - y * Math.sin(yaw);
      const yr = x * Math.sin(yaw) + y * Math.cos(yaw);
      const up = z * Math.cos(pitch) + yr * Math.sin(pitch);
      const depth = yr * Math.cos(pitch) - z * Math.sin(pitch);
      const k = dist / (dist + depth);
      return [W / 2 + xr * k * scale * zoom, H / 2 - up * k * scale * zoom, depth];
    }

    function path(pts, close) {
      ctx.beginPath();
      pts.forEach((p, i) => { const q = project(p); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
      if (close) ctx.closePath();
    }
    function poly(pts, fill, stroke, width, dash) {
      path(pts, true);
      ctx.setLineDash(dash || []);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width || 1; ctx.stroke(); }
      ctx.setLineDash([]);
    }
    function line(a, b, stroke, width, dash) {
      path([a, b], false);
      ctx.setLineDash(dash || []);
      ctx.strokeStyle = stroke; ctx.lineWidth = width || 1; ctx.stroke();
      ctx.setLineDash([]);
    }
    function label(p, text, color, dy) {
      const q = project(p);
      ctx.font = '600 12px "Segoe UI", sans-serif';
      const w = ctx.measureText(text).width + 12;
      const x = Math.min(W - w / 2 - 4, Math.max(w / 2 + 4, q[0]));
      const y = Math.min(H - 14, Math.max(14, q[1] + (dy || 0)));
      ctx.fillStyle = 'rgba(10,16,24,.88)';
      ctx.fillRect(x - w / 2, y - 10, w, 20);
      ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y);
    }
    function dimension(a, b, tick, text, color, dy) {
      line(a, b, color, 1.4);
      [a, b].forEach(p => line([p[0] - tick[0], p[1] - tick[1], p[2] - tick[2]], [p[0] + tick[0], p[1] + tick[1], p[2] + tick[2]], color, 1.4));
      label([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], text, color, dy);
    }

    const rect = (w, h, z) => [[-w / 2, -h / 2, z], [w / 2, -h / 2, z], [w / 2, h / 2, z], [-w / 2, h / 2, z]];

    /* กล่อง/ทรงกระบอก: คืนรายการหน้าเพื่อเรียงตามความลึก */
    function prism(ring0, ring1, color) {
      const faces = [ring0.slice().reverse(), ring1];
      for (let i = 0; i < ring0.length; i++) {
        const j = (i + 1) % ring0.length;
        faces.push([ring0[i], ring0[j], ring1[j], ring1[i]]);
      }
      return faces.map((f, i) => ({ f, shade: i < 2 ? 1.15 : 0.7 + 0.45 * Math.abs(Math.cos((i - 2) / ring0.length * Math.PI * 2 + 0.6)), color }));
    }
    const circle = (r, z) => Array.from({ length: 24 }, (_, i) => [r * Math.cos(i / 24 * Math.PI * 2), r * Math.sin(i / 24 * Math.PI * 2), z]);
    function solids(list) {
      list.map(o => ({ o, d: o.f.reduce((s, p) => s + project(p)[2], 0) / o.f.length }))
        .sort((a, b) => b.d - a.d)
        .forEach(({ o }) => {
          const c = o.color.map(v => Math.min(255, Math.round(v * o.shade)));
          poly(o.f, `rgb(${c})`, 'rgba(0,0,0,.35)', 0.6);
        });
    }

    const niceStep = v => { const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n < 2 ? 1 : n < 5 ? 2 : 5) * p; };
    const fmt = v => v >= 100 ? v.toFixed(0) : v.toFixed(1);

    function draw() {
      const dpr = window.devicePixelRatio || 1;
      W = canvas.clientWidth; H = canvas.clientHeight;
      if (!W || !H) return;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (!data) return;
      const r = data, wd = r.wd;
      // ขนาดตัวกล้อง/เลนส์เป็นภาพประกอบ ไม่ใช่ขนาดจริงของรุ่น
      const lensR = 15, lensL = 34, camS = Math.max(29, r.s.diag * 1.7), camL = 40;
      const top = wd + lensL + camL;
      const gridW = Math.max(r.fovW, r.req.needW) * 1.25, gridH = Math.max(r.fovH, r.req.needH) * 1.25;
      const size = Math.max(top, gridW, gridH);
      cz = top / 2; dist = size * 4; scale = Math.min(W, H) / (size * 1.45);

      // พื้นกริด
      const step = niceStep(Math.max(gridW, gridH) / 8);
      const nx = Math.ceil(gridW / 2 / step), ny = Math.ceil(gridH / 2 / step);
      for (let i = -nx; i <= nx; i++) line([i * step, -ny * step, 0], [i * step, ny * step, 0], 'rgba(150,175,200,.16)');
      for (let j = -ny; j <= ny; j++) line([-nx * step, j * step, 0], [nx * step, j * step, 0], 'rgba(150,175,200,.16)');

      // ระยะชัดลึก
      const d = Math.min(r.dof / 2, wd * 0.9);
      const lo = rect(r.fovW, r.fovH, -d), hi = rect(r.fovW, r.fovH, d);
      poly(hi, 'rgba(190,130,255,.07)', 'rgba(190,130,255,.6)', 1, [2, 3]);
      poly(lo, null, 'rgba(190,130,255,.6)', 1, [2, 3]);
      lo.forEach((p, i) => line(p, hi[i], 'rgba(190,130,255,.6)', 1, [2, 3]));

      // กรวยมองเห็น (frustum) จากเลนส์ถึงชิ้นงาน
      const fov = rect(r.fovW, r.fovH, 0), apex = [0, 0, wd];
      poly(fov, 'rgba(64,170,255,.20)', '#40aaff', 2);
      fov.forEach((p, i) => {
        poly([apex, p, fov[(i + 1) % 4]], 'rgba(64,170,255,.055)', null);
        line(apex, p, 'rgba(64,170,255,.75)', 1.2);
      });
      poly(rect(r.req.needW, r.req.needH, 0), null, '#ffb340', 2, [7, 5]);
      line([0, 0, 0], apex, 'rgba(255,255,255,.35)', 1, [8, 4, 2, 4]);

      solids([].concat(
        prism(circle(lensR, wd), circle(lensR, wd + lensL), [70, 78, 90]),
        prism(rect(camS, camS, wd + lensL), rect(camS, camS, top), [40, 120, 190])
      ));
      if (r.ext > 0) label([lensR, 0, wd + lensL], 'tube ' + r.ext.toFixed(1) + ' mm', '#ffb340');

      // เส้นบอกระยะ
      const ex = r.fovW / 2, ey = r.fovH / 2, gap = size * 0.07, t = size * 0.012;
      line([0, 0, wd], [-ex - gap, 0, wd], 'rgba(255,255,255,.25)');
      dimension([-ex - gap, 0, 0], [-ex - gap, 0, wd], [t, 0, 0], 'WD ' + fmt(wd) + ' mm', '#ffffff');
      dimension([-ex, -ey - gap, 0], [ex, -ey - gap, 0], [0, t, 0], 'FOV W ' + fmt(r.fovW) + ' mm', '#7cc6ff', 22); // เลื่อนลง ไม่ให้ทับ FOV H บนจอแคบ
      dimension([ex + gap, -ey, 0], [ex + gap, ey, 0], [t, 0, 0], 'FOV H ' + fmt(r.fovH) + ' mm', '#7cc6ff');
      label([0, 0, wd * 0.72], 'H ' + r.aovH.toFixed(1) + '° · V ' + r.aovV.toFixed(1) + '°', '#7cc6ff');
      label([0, 0, top + size * 0.04], r.cam.name + ' + ' + r.lens.name, '#dbe7f3');
    }

    canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => {
      if (!drag) return;
      yaw += (e.clientX - drag[0]) * 0.008;
      if (e.pointerType !== 'touch') pitch = Math.max(-0.2, Math.min(Math.PI / 2, pitch + (e.clientY - drag[1]) * 0.008));
      drag = [e.clientX, e.clientY]; draw();
    });
    canvas.addEventListener('pointerup', () => drag = null);
    canvas.addEventListener('pointercancel', () => drag = null);
    canvas.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); zoom = Math.max(0.3, Math.min(8, zoom * Math.exp(-e.deltaY * 0.001))); draw(); }, { passive: false });
    new ResizeObserver(draw).observe(canvas);

    return {
      set(r) { data = r; draw(); },
      zoomBy(k) { zoom = Math.max(0.3, Math.min(8, zoom * k)); draw(); },
      view(name) { [yaw, pitch] = VIEWS[name]; zoom = 1; draw(); }
    };
  }
  window.View3D = View3D;
})();
