// ZagZig — Persian / English. T('English') returns the text in the current language.
const FA = {
  'ZAG': 'زاگ', 'ZIG': 'زیگ', 'TAP TO PLAY': 'برای شروع بزن', 'BEST': 'رکورد', 'GAMES': 'بازی‌ها', '🗓️ DAILY': '🗓️ چالش روزانه', '👥 MULTIPLAYER': '👥 چندنفره',
  '🎨 BALLS': '🎨 توپ‌ها', 'GAME OVER': 'باختی!', 'SCORE': 'امتیاز', 'PERFECT': 'عالی', 'NEW BEST!': 'رکورد تازه!', '↻ RETRY': '↻ دوباره', '⌂ HOME': '⌂ خانه',
  '↗ SHARE': '↗ اشتراک', 'PAUSED': 'مکث', '▶ RESUME': '▶ ادامه', 'BALLS': 'توپ‌ها', '✕ CLOSE': '✕ بستن', 'MULTIPLAYER': 'چندنفره', 'NAME': 'نام',
  '＋ CREATE ROOM': '＋ ساخت اتاق', 'CODE': 'کد', 'JOIN': 'ورود', 'ROOM': 'اتاق', 'COPY': 'کپی', 'Connecting…': 'در حال اتصال…', '▶ START RACE': '▶ شروع مسابقه',
  'LEAVE ROOM': 'خروج از اتاق', 'HOW TO PLAY': 'راهنما', 'CLASSIC': 'کلاسیک', 'DAILY': 'روزانه', '(you)': '(تو)', '👥 LOBBY': '👥 لابی',
  'Classic': 'کلاسیک', 'Sun': 'خورشید', 'Mint': 'نعنا', 'Ocean': 'اقیانوس', 'Grape': 'انگور', 'Coal': 'زغال', 'Snow': 'برف', 'Rainbow': 'رنگین‌کمان',
  'You fell! Spectating the leader…': 'افتادی! داری نفر اول را تماشا می‌کنی…', 'Copied!': 'کپی شد!', 'Daily challenge: same path for everyone today': 'چالش روزانه: امروز مسیر برای همه یکسان است',
  'more gems needed': 'الماس دیگر لازم است', 'Player': 'بازیکن', 'You': 'تو', 'Enter a room code': 'کد اتاق را وارد کن', 'Could not start multiplayer': 'چندنفره شروع نشد',
  'Link copied — send it to friends': 'لینک کپی شد؛ برای دوستانت بفرست', 'Link copied': 'لینک کپی شد', 'GO!': 'برو!',
  'Multiplayer library failed to load': 'کتابخانه‌ی چندنفره بارگذاری نشد', 'A player could not connect directly (strict network/NAT).': 'یک بازیکن نتوانست مستقیم وصل شود (شبکه‌ی سخت‌گیر/NAT).',
  'Waiting for players… share the link': 'منتظر بازیکن‌ها… لینک را بفرست', 'players in room': 'بازیکن در اتاق',
  'help1': 'هر بار که روی صفحه بزنی (یا Space/کلیک)، توپ جهتش را عوض می‌کند. نگذار از مسیر بیفتد!',
  'help2': 'هر تغییر جهت = ۱ امتیاز · هر الماس = ۲ امتیاز. اگر دقیقاً وسط کاشی بپیچی <b>عالی</b> می‌گیری و کمبو بالا می‌رود.',
  'help3': 'با الماس‌ها توپ‌های تازه باز کن. حالت <b>چالش روزانه</b> برای همه‌ی دنیا یک مسیر یکسان دارد.',
  'help4': '<b>چندنفره</b>: یک اتاق بساز، لینکش را بفرست و همه روی یک مسیر یکسان زنده مسابقه بدهید (اتصال مستقیم مرورگر به مرورگر).',
  'share': 'در زاگ‌زیگ {s} امتیاز گرفتم{d}! می‌تونی بهتر بزنی؟', 'shareDaily': ' (چالش روزانه)',
};
const EN = {
  'help1': 'Every tap (or Space/click) turns the ball. Don’t let it fall off the path!',
  'help2': 'Each turn = 1 point · each gem = 2 points. Turn exactly in the middle of a tile for a <b>PERFECT</b> and build a combo.',
  'help3': 'Unlock new balls with gems. <b>DAILY</b> gives the whole world the same path each day.',
  'help4': '<b>MULTIPLAYER</b>: create a room, send the link and race live on the same path (direct browser-to-browser connection).',
  'share': 'I scored {s} in ZagZig{d}! Can you beat me?', 'shareDaily': ' (daily challenge)',
};
let lang = localStorage.getItem('zagzig_lang') || 'fa';
export const LANG = () => lang;
export const T = s => (lang === 'fa' ? (FA[s] ?? s) : (EN[s] ?? s));
export const N = v => (lang === 'fa' ? String(v).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]) : String(v));
export function applyLang() {
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-t]').forEach(el => { el.textContent = T(el.dataset.t); });
  document.querySelectorAll('[data-th]').forEach(el => { el.innerHTML = T(el.dataset.th); });
  document.querySelectorAll('[data-tp]').forEach(el => { el.placeholder = T(el.dataset.tp); });
  const b = document.getElementById('langBtn'); if (b) b.textContent = lang === 'fa' ? 'EN' : 'فا';
}
export function setLang(l) { lang = l; localStorage.setItem('zagzig_lang', l); applyLang(); }
