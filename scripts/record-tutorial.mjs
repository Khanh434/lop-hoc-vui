import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const base = 'http://127.0.0.1:3004';
const outDir = path.resolve('.tutorial-demo');
const webmPath = path.join(outDir, 'lop-hoc-vui-huong-dan.webm');
fs.mkdirSync(outDir, { recursive: true });

const response = await fetch(`${base}/api/settings`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ teacher_name: 'Cô Lan' }),
});
if (!response.ok) throw new Error(`Demo server settings failed: ${response.status}`);

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 1,
  recordVideo: { dir: outDir, size: { width: 1280, height: 720 } },
});
const page = await context.newPage();

await page.addInitScript(() => {
  const addOverlay = () => {
    if (document.getElementById('tutorial-cursor')) return;
    const cursor = document.createElement('div');
    cursor.id = 'tutorial-cursor';
    cursor.style.cssText = 'position:fixed;z-index:2147483647;left:0;top:0;width:18px;height:18px;border:2px solid white;border-radius:50%;background:#2563eb;box-shadow:0 1px 7px #111;pointer-events:none;transform:translate(-50%,-50%);transition:transform 50ms linear';
    const caption = document.createElement('div');
    caption.id = 'tutorial-caption';
    caption.style.cssText = 'position:fixed;z-index:2147483646;left:50%;bottom:24px;transform:translateX(-50%);padding:12px 24px;border-radius:14px;background:rgba(15,23,42,.9);color:white;font:600 22px/1.3 Segoe UI,Arial,sans-serif;box-shadow:0 8px 28px #0004;pointer-events:none;white-space:nowrap';
    document.body.append(cursor, caption);
    addEventListener('mousemove', e => { cursor.style.left = `${e.clientX}px`; cursor.style.top = `${e.clientY}px`; });
    addEventListener('mousedown', () => { cursor.style.transform = 'translate(-50%,-50%) scale(.72)'; });
    addEventListener('mouseup', () => { cursor.style.transform = 'translate(-50%,-50%) scale(1)'; });
  };
  new MutationObserver(addOverlay).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener('DOMContentLoaded', addOverlay);
});

async function caption(text, ms = 1800) {
  await page.evaluate((value) => {
    const el = document.getElementById('tutorial-caption');
    if (el) el.textContent = value;
  }, text);
  await page.waitForTimeout(ms);
}
async function clickText(text) {
  const target = page.getByText(text, { exact: true }).first();
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error(`Not visible: ${text}`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 14 });
  await page.waitForTimeout(250);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(600);
}

try {
  await page.goto(base, { waitUntil: 'networkidle' });
  await caption('LỚP HỌC VUI · HƯỚNG DẪN NHANH', 2200);
  await caption('1 · Tạo lớp và chuẩn bị danh sách', 1600);
  await clickText('Lớp học');
  await clickText('Thêm lớp mới');
  await page.getByPlaceholder('Ví dụ: 10A1').fill('5A Demo');
  const yearInput = page.locator('label').filter({ hasText: 'Niên khóa' }).locator('input');
  await yearInput.fill('2026–2027');
  await page.waitForTimeout(700);
  await clickText('Tạo lớp');
  await page.waitForTimeout(900);

  for (const name of ['An', 'Bình', 'Chi']) {
    const field = page.getByPlaceholder('Nhập tên học sinh mới...');
    await field.fill(name);
    await page.mouse.move(1050, 435, { steps: 12 });
    await page.getByText('+ Thêm', { exact: true }).click();
    await page.waitForTimeout(650);
  }
  await caption('Danh sách lớp đã sẵn sàng', 1500);

  await caption('2 · Chọn lớp và trò chơi', 1500);
  await clickText('Phòng Thi');
  await page.waitForTimeout(800);
  await clickText('Lớp 5A Demo');
  await clickText('Trắc nghiệm 4 lựa chọn');
  const titleInput = page.getByPlaceholder('Tên buổi thi...');
  await titleInput.fill('Ôn tập nhanh');
  await page.mouse.move(900, 650, { steps: 14 });
  await page.getByText('Bắt đầu phòng thi', { exact: true }).click();
  await page.waitForTimeout(1800);

  await caption('3 · Học sinh quét mã và chọn tên', 2100);
  const qrButton = page.getByTitle('Mở mã QR tham gia phiên');
  if (await qrButton.count()) await qrButton.click();
  await page.waitForTimeout(800);
  const student = await context.newPage({ viewport: { width: 420, height: 780 } });
  await student.goto(`${base}/play`, { waitUntil: 'domcontentloaded' });
  await student.waitForTimeout(700);
  await student.getByText('An', { exact: true }).click();
  await student.waitForTimeout(1400);
  await page.bringToFront();
  if (await page.getByText('Đóng', { exact: true }).count()) {
    await page.getByText('Đóng', { exact: true }).click();
  }
  await page.waitForTimeout(1200);
  await caption('Sĩ số cập nhật trực tiếp', 1600);

  await caption('4 · Trình chiếu và theo dõi hoạt động', 1800);
  await page.getByText('Sĩ số', { exact: false }).first().click().catch(() => {});
  await page.waitForTimeout(1200);
  await caption('5 · Kết thúc và xem lại báo cáo', 1800);
  await page.getByText('Kết thúc', { exact: true }).click();
  await page.waitForTimeout(800);
  await page.locator('button[title="Lịch sử"]').click();
  await page.waitForTimeout(1400);
  await caption('LỚP HỌC VUI · SẴN SÀNG CHO BUỔI HỌC TIẾP THEO', 2200);
} finally {
  await context.close();
  await browser.close();
}

const candidates = fs.readdirSync(outDir).filter((name) => name.endsWith('.webm'));
if (!candidates.length) throw new Error('Playwright did not produce a video file');
const sourcePath = path.join(outDir, candidates.sort((a, b) => fs.statSync(path.join(outDir, b)).mtimeMs - fs.statSync(path.join(outDir, a)).mtimeMs)[0]);
if (sourcePath !== webmPath) fs.renameSync(sourcePath, webmPath);
console.log(`Video ready: ${webmPath}`);
