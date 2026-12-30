import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('.tutorial-demo');
const sourceFiles = ['frame-0.png', 'frame-1.png', 'frame-30.png', 'extra-0.png'];
const shots = sourceFiles.map((file) => {
  const data = fs.readFileSync(path.join(root, file)).toString('base64');
  return `data:image/png;base64,${data}`;
});
const outSvg = path.join(root, 'huong-dan-lop-hoc-vui.svg');
const outPng = path.join(root, 'huong-dan-lop-hoc-vui.png');

const cards = [
  { x: 90, y: 340, n: '01', title: 'MỞ ỨNG DỤNG', desc: 'Từ Trang chủ, vào mục Lớp học để chuẩn bị roster.', img: shots[0] },
  { x: 1320, y: 340, n: '02', title: 'TẠO LỚP & THÊM HỌC SINH', desc: 'Đặt tên, niên khóa; thêm học sinh hoặc bật QR tự đăng ký.', img: shots[1] },
  { x: 1320, y: 1120, n: '03', title: 'MỞ PHÒNG THI', desc: 'Chọn lớp, trò chơi, đặt tên hoạt động rồi bắt đầu.', img: shots[2] },
  { x: 90, y: 1120, n: '04', title: 'KẾT THÚC & XEM LỊCH SỬ', desc: 'Kết thúc buổi chơi, mở báo cáo trong mục Lịch sử.', img: shots[3] },
];

const cardSvg = cards.map((c) => `
  <g filter="url(#shadow)">
    <rect x="${c.x}" y="${c.y}" width="1150" height="700" rx="28" fill="#ffffff" stroke="#dbe4f0" stroke-width="2"/>
    <rect x="${c.x + 28}" y="${c.y + 26}" width="72" height="56" rx="18" fill="#2563eb"/>
    <text x="${c.x + 64}" y="${c.y + 64}" text-anchor="middle" class="num">${c.n}</text>
    <text x="${c.x + 120}" y="${c.y + 64}" class="cardTitle">${c.title}</text>
    <text x="${c.x + 30}" y="${c.y + 111}" class="desc">${c.desc}</text>
    <image href="${c.img}" x="${c.x + 26}" y="${c.y + 146}" width="1098" height="528" preserveAspectRatio="xMidYMid meet"/>
  </g>`).join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="2560" height="1960" viewBox="0 0 2560 1960">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#eff6ff"/><stop offset=".55" stop-color="#ffffff"/><stop offset="1" stop-color="#fff1ed"/></linearGradient>
  <filter id="shadow" x="-.1" y="-.1" width="1.2" height="1.25"><feDropShadow dx="0" dy="12" stdDeviation="14" flood-color="#253858" flood-opacity=".12"/></filter>
  <marker id="arrow" markerWidth="16" markerHeight="16" refX="12" refY="8" orient="auto"><path d="M1 1 L14 8 L1 15 Z" fill="#f97316"/></marker>
  <style>
   .brand{font:800 28px 'Segoe UI',Arial,sans-serif;fill:#2563eb}.title{font:800 62px 'Segoe UI',Arial,sans-serif;fill:#10213f}.sub{font:400 27px 'Segoe UI',Arial,sans-serif;fill:#52627a}.cardTitle{font:750 30px 'Segoe UI',Arial,sans-serif;fill:#10213f}.desc{font:400 21px 'Segoe UI',Arial,sans-serif;fill:#52627a}.num{font:800 25px 'Segoe UI',Arial,sans-serif;fill:#fff}.foot{font:600 21px 'Segoe UI',Arial,sans-serif;fill:#334155}.stepArrow{fill:none;stroke:#f97316;stroke-width:13;stroke-linecap:round;stroke-linejoin:round;marker-end:url(#arrow)}
  </style>
</defs>
<rect width="2560" height="1960" fill="url(#bg)"/>
<text x="100" y="95" class="brand">LỚP HỌC VUI · HƯỚNG DẪN NHANH</text>
<text x="100" y="180" class="title">Từ chuẩn bị lớp đến xem kết quả</text>
<text x="100" y="235" class="sub">Luồng giáo viên · 4 bước · Học sinh tham gia qua mạng LAN</text>
${cardSvg}
<path d="M1245 685 C1280 685 1285 685 1310 685" class="stepArrow"/>
<path d="M2510 1040 C2510 1070 2510 1090 2510 1120" class="stepArrow"/>
<path d="M1310 1465 C1280 1465 1270 1465 1245 1465" class="stepArrow"/>
<rect x="90" y="1860" width="2380" height="64" rx="18" fill="#fff7ed" stroke="#fed7aa" stroke-width="2"/>
<text x="1280" y="1902" text-anchor="middle" class="foot">Mẹo: nạp bộ câu hỏi trong Kho Trò Chơi trước khi bắt đầu phiên Trắc nghiệm 4 lựa chọn.</text>
</svg>`;
fs.writeFileSync(outSvg, svg, 'utf8');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 2560, height: 1960 }, deviceScaleFactor: 1 });
await page.setContent(svg, { waitUntil: 'load' });
await page.waitForTimeout(500);
await page.screenshot({ path: outPng, fullPage: true });
await browser.close();
console.log(`Wrote ${outPng} and ${outSvg}`);
