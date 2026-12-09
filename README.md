# บันทึก (Daily Journal)

## สำหรับผู้พัฒนา

```sh
npm ci            # ติดตั้ง dependency
npm run dev       # เซิร์ฟเวอร์สำหรับพัฒนา (http://localhost:5173/daily-journal/)
npm test          # unit/component tests (Vitest) + เทสต์โซนเวลา Asia/Bangkok และ Europe/Lisbon
npm run build     # build ลง dist/ (มี service worker)
npm run e2e       # build + Playwright: เปิดหน้า, ปิดเน็ต, รีโหลด (ต้องรัน npx playwright install chromium ครั้งแรก)
npm run icons     # สร้างไอคอน PNG จาก public/icon.svg
npm run check:precache && npm run check:urls && npm run check:scope   # ตรวจ dist/ หลัง build
```

เมื่อ push ไป `main` GitHub Actions จะทดสอบ, build และ deploy ไปยัง GitHub Pages
(`.github/workflows/deploy.yml` — ตั้งค่า Pages ให้ใช้ source เป็น "GitHub Actions")

เอกสารออกแบบ: `GLOSSARY.md`, `docs/adr/`, `docs/plans/`, `docs/research/`
