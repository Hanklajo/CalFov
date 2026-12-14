# CalFov

โปรแกรมเลือกกล้องและเลนส์จาก FOV กับ WD พร้อมภาพจำลอง 3D (ใช้บนคอมและมือถือได้)

เปิดใช้: https://hanklajo.github.io/CalFov/

- กรอกกล้อง (พิกเซล + pixel size หรือขนาดเซนเซอร์) เลนส์ FOV และช่วง WD
- ได้คู่กล้อง + เลนส์ที่เหมาะสม, WD, FOV, mm/px, angle of view, DOF
- `catalog.xlsx`, `cameras.csv`, `lenses.csv` เป็นตัวอย่างแคตตาล็อก (นำเข้า CSV ในโปรแกรมได้)

ค่าที่ใส่ไว้เป็นตัวอย่าง ตรวจกับ datasheet ก่อนสั่งซื้อ คำนวณด้วยสูตรเลนส์บาง

ทดสอบสูตร: `node test.js`
