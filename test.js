// node test.js — ตรวจสูตรกับค่าที่คำนวณมือ
const assert = require('assert');
const O = require('./core.js');
const near = (a, b, tol) => assert(Math.abs(a - b) <= tol, `${a} != ${b}`);

const cam = { name: '5MP', w: 2448, h: 2048, p: 3.45 };
const req = { fovW: 100, fovH: 80, margin: 0, wdMin: 300, wdMax: 300, mmpx: 0, fnum: 4, cocPx: 2, lambda: 550, speed: 0 };
const L = (f, mod = 100, circle = 11.1) => ({ name: f + 'mm', f, mod, circle });

near(O.sensor(cam).w, 8.4456, 1e-4);
near(O.sensor(cam).diag, 11.01, 0.01);
const m = O.requiredM(cam, req).m;
near(m, 0.084456, 1e-6);
near(O.focalFor(300, m), 23.36, 0.01);

const r25 = O.evaluate(cam, L(25, 150), req);
assert.strictEqual(r25.status, 'fail');
near(r25.wdExact, 321.0, 0.1);

const r16 = O.evaluate(cam, L(16), req);
assert.strictEqual(r16.status, 'ok');
near(r16.fovW, 8.4456 * (300 - 16) / 16, 1e-6);
near(r16.mmpx, r16.fovW / 2448, 1e-9);
// มุมมองต้องสอดคล้องกับ FOV/WD
near(Math.tan(r16.aovH * Math.PI / 360), r16.fovW / 2 / r16.wd, 1e-9);

// ปรับ WD ได้ → ได้ FOV พอดี
const free = O.evaluate(cam, L(25, 150), Object.assign({}, req, { wdMin: 250, wdMax: 350 }));
near(free.wd, 321.0, 0.1);
near(free.fovW, 100, 1e-6);

// WD สั้นกว่า MOD → ต้องใช้ tube; image circle เล็ก → ไม่ผ่าน
const tube = O.evaluate(cam, L(50, 1000), req);
assert(tube.ext > 0);
assert.strictEqual(O.evaluate(cam, L(16, 100, 8), req).circleOk, false);

const list = O.rank([cam], [L(8), L(16), L(25, 150)], Object.assign({}, req, { wdMin: 250, wdMax: 350 }));
assert.strictEqual(list[0].lens.f, 25);
console.log('ผ่านทุกข้อ');
