import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve('.tutorial-demo', 'guide-shots');
const W = 1800, cardX = 50, cardW = 1700, imageW = 1660, scale = imageW/1440;
const read = (name) => `data:image/png;base64,${fs.readFileSync(path.join(dir, name)).toString('base64')}`;
const imgs = {
  home: read('home.png'), empty: read('classes-empty.png'), form: read('class-create-form.png'),
  detail: read('class-detail.png'), setup: read('room-setup.png'), live: read('room-live-controls.png'),
};
const arrow = (sx, sy, tx, ty, n, ix, iy) => `<g><path d="M${sx} ${sy} Q${(sx+tx)/2} ${sy+(ty-sy)*.22} ${tx} ${ty}" class="arrow"/><circle cx="${ix}" cy="${iy}" r="27" class="badge"/><text x="${ix}" y="${iy+9}" class="badgeText">${n}</text></g>`;

function guide({ title, sub, file, cards }) {
  const cardH = imageW*900/1440 + 158;
  const top = 285, gap = 38, H = Math.ceil(top + cards.length*(cardH+gap) + 24);
  const panels = cards.map((c,i) => {
    const y = top + i*(cardH+gap), imgY = y+132, imgX = cardX+20;
    const calls = c.calls.map((p) => {
      const tx=imgX+p.to[0]*scale, ty=imgY+p.to[1]*scale;
      return arrow(imgX+p.from[0]*scale, imgY+p.from[1]*scale, tx, ty, String(p.n ?? i+1).padStart(2,'0'), imgX+p.badge[0]*scale, imgY+p.badge[1]*scale);
    }).join('');
    return `<g><rect x="${cardX}" y="${y}" width="${cardW}" height="${cardH}" rx="25" class="card"/>
      <text x="${cardX+30}" y="${y+52}" class="stepTitle">${String(i+1).padStart(2,'0')} · ${c.title}</text>
      <text x="${cardX+30}" y="${y+96}" class="desc">${c.desc}</text>
      <svg x="${imgX}" y="${imgY}" width="${imageW}" height="${imageW*900/1440}" viewBox="0 0 1440 900" preserveAspectRatio="none"><image href="${c.image}" x="0" y="0" width="1440" height="900"/></svg>
      ${calls}</g>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#eef6ff"/><stop offset=".55" stop-color="#fff"/><stop offset="1" stop-color="#fff4ef"/></linearGradient>
  <filter id="shadow" x="-.03" y="-.03" width="1.06" height="1.08"><feDropShadow dx="0" dy="9" stdDeviation="10" flood-color="#1e293b" flood-opacity=".12"/></filter>
  <marker id="redArrow" markerUnits="userSpaceOnUse" markerWidth="20" markerHeight="20" refX="17" refY="10" orient="auto"><path d="M1 1 L18 10 L1 19 Z" fill="#e11d48"/></marker>
  <style>.brand{font:800 28px 'Segoe UI',Arial,sans-serif;fill:#2563eb}.title{font:800 62px 'Segoe UI',Arial,sans-serif;fill:#10213f}.sub{font:500 27px 'Segoe UI',Arial,sans-serif;fill:#475569}.card{fill:#fff;stroke:#dbe4f0;stroke-width:2;filter:url(#shadow)}.stepTitle{font:800 35px 'Segoe UI',Arial,sans-serif;fill:#10213f}.desc{font:500 26px 'Segoe UI',Arial,sans-serif;fill:#475569}.arrow{fill:none;stroke:#e11d48;stroke-width:8;stroke-linecap:round;stroke-linejoin:round;marker-end:url(#redArrow)}.badge{fill:#e11d48;stroke:#fff;stroke-width:5}.badgeText{font:800 19px 'Segoe UI',Arial,sans-serif;fill:#fff;text-anchor:middle}</style></defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/><text x="60" y="72" class="brand">LỚP HỌC VUI · HƯỚNG DẪN TỪNG BƯỚC</text><text x="60" y="155" class="title">${title}</text><text x="60" y="215" class="sub">${sub}</text>${panels}</svg>`;
  const svgPath=path.resolve('.tutorial-demo',`${file}.svg`), pngPath=path.resolve('.tutorial-demo',`${file}.png`);
  fs.writeFileSync(svgPath,svg,'utf8'); return {svg,pngPath,height:H};
}

const room=guide({title:'Hướng dẫn tạo phòng thi',sub:'Chọn lớp và minigame · mở phòng · mời học sinh · điều khiển hoạt động',file:'huong-dan-tao-phong-thi',cards:[
  {title:'Từ Trang chủ vào Phòng Thi',desc:'Nhấn thẻ “Vào Phòng Thi” nằm ngay dưới lời chào.',image:imgs.home,calls:[{n:1,from:[420,365],to:[420,410],badge:[455,365]}]},
  {title:'Chọn lớp, minigame và bắt đầu',desc:'Chọn lớp ở khung trái, minigame ở khung phải, đặt tên buổi rồi nhấn Bắt đầu phòng thi.',image:imgs.setup,calls:[{n:2,from:[420,165],to:[420,205],badge:[455,165]},{n:3,from:[930,165],to:[930,205],badge:[965,165]},{n:4,from:[1320,345],to:[1320,395],badge:[1355,345]}]},
  {title:'Mở mã QR tham gia',desc:'Khi phòng đã mở, dùng biểu tượng QR ở góc trên bên phải để mời học sinh.',image:imgs.live,calls:[{n:5,from:[1390,105],to:[1390,45],badge:[1350,105]}]},
  {title:'Dùng các nút điều khiển',desc:'Trình chiếu đưa hoạt động lên TV · Sĩ số xem kết nối · Kết thúc đóng buổi chơi.',image:imgs.live,calls:[{n:6,from:[370,79],to:[370,38],badge:[405,68]},{n:7,from:[490,79],to:[490,38],badge:[525,68]},{n:8,from:[580,79],to:[580,38],badge:[615,68]}]},
]});
const classes=guide({title:'Hướng dẫn tạo lớp',sub:'Tạo lớp mới · điền thông tin · quản lý danh sách và mã QR đăng ký',file:'huong-dan-tao-lop',cards:[
  {title:'Từ Trang chủ mở mục Lớp học',desc:'Nhấn thẻ “Thêm Lớp” bên dưới lời chào để mở phần quản lý lớp.',image:imgs.home,calls:[{n:1,from:[645,365],to:[645,410],badge:[680,365]}]},
  {title:'Bắt đầu tạo lớp đầu tiên',desc:'Danh sách đang trống: nhấn “Thêm lớp mới” ở phía trên hoặc “Thêm lớp đầu tiên” ở giữa.',image:imgs.empty,calls:[{n:2,from:[1320,145],to:[1305,84],badge:[1355,145]},{n:3,from:[832,350],to:[832,295],badge:[867,350]}]},
  {title:'Nhập tên và tạo lớp',desc:'Gõ tên lớp, kiểm tra niên khóa rồi nhấn nút “Tạo lớp”.',image:imgs.form,calls:[{n:4,from:[760,265],to:[760,190],badge:[795,265]},{n:5,from:[1315,265],to:[1315,190],badge:[1350,265]}]},
  {title:'Chế độ xem, chỉnh sửa và QR',desc:'Chọn chế độ phù hợp; bật QR tự điền tên nếu cần, tạo mã QR hoặc thêm học sinh ở danh sách bên dưới.',image:imgs.detail,calls:[{n:6,from:[1150,145],to:[1150,90],badge:[1185,145]},{n:7,from:[1300,145],to:[1300,90],badge:[1335,145]},{n:8,from:[1070,244],to:[1070,205],badge:[1035,244]},{n:9,from:[1280,310],to:[1280,270],badge:[1365,270]}]},
]});

const browser=await chromium.launch({headless:true});
for(const item of [room,classes]){const page=await browser.newPage({viewport:{width:W,height:item.height},deviceScaleFactor:1});await page.setContent(item.svg,{waitUntil:'load'});await page.waitForTimeout(250);await page.screenshot({path:item.pngPath,fullPage:true});await page.close();}
await browser.close();
console.log(`Wrote ${room.pngPath} and ${classes.pngPath}`);
