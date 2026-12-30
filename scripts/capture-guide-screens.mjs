import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const base = 'http://127.0.0.1:3006';
const out = path.resolve('.tutorial-demo', 'guide-shots');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(10000);
const shot = async (name) => page.screenshot({ path: path.join(out, `${name}.png`) });

try {
  await fetch(`${base}/api/settings`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ teacher_name: 'Cô Lan' }) });
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await shot('home');

  await page.locator('button[title="Lớp học"]').click();
  await page.waitForTimeout(700);
  await shot('classes-empty');

  await page.getByText('Thêm lớp mới', { exact: true }).click();
  await page.waitForTimeout(500);
  await page.getByPlaceholder('Ví dụ: 10A1').fill('5A Demo');
  await page.locator('label').filter({ hasText: 'Niên khóa' }).locator('input').fill('2026–2027');
  await shot('class-create-form');

  await page.getByRole('button', { name: 'Tạo lớp', exact: true }).click();
  await page.waitForTimeout(1000);
  await shot('class-detail');

  await page.getByPlaceholder('Nhập tên học sinh mới...').fill('An Demo');
  await page.getByText('+ Thêm', { exact: true }).click();
  await page.waitForTimeout(650);
  await page.locator('button[title="Phòng Thi"]').click();
  await page.waitForTimeout(700);
  await page.getByText('Lớp 5A Demo', { exact: true }).first().click();
  await page.getByText('Trắc nghiệm 4 lựa chọn', { exact: true }).click();
  await page.getByPlaceholder('Tên buổi thi...').fill('Ôn tập nhanh');
  await shot('room-setup');

  await page.getByRole('button', { name: 'Bắt đầu phòng thi', exact: true }).click();
  await page.waitForTimeout(1600);
  await shot('room-live-qr');
  await shot('room-live-controls');
} finally {
  await browser.close();
}
console.log(`Captured screenshots in ${out}`);
