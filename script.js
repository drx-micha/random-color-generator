// Farbpalette – Pro Dark
const STATE_KEY = 'palette.state.v2';

const $ = (q, root = document) => root.querySelector(q);
const grid = $('#grid');
const btnRandom = $('#btn-random');
const btnPlus = $('#btn-plus');
const btnMinus = $('#btn-minus');
const btnTheme = $('#btn-theme');
const btnExport = $('#btn-export');
const fileImport = $('#file-import');
const btnCssVars = $('#btn-cssvars');
const toasts = $('#toasts');

let state = {
  theme: 'dark',
  columns: 5,
  items: [] // { hex: '#AABBCC', locked: false }
};

// ---------- utils ----------
const rand = (n) => Math.floor(Math.random() * n);
const randomHex = () => '#' + Array.from({ length: 6 }, () => '0123456789ABCDEF'[rand(16)]).join('');
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const hexRegex = /^#([0-9a-fA-F]{6})$/;

function hexToRgb(hex) {
  const v = hex.replace('#', '');
  const n = parseInt(v, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function rgbToHex({ r, g, b }) {
  const toHex = (x) => x.toString(16).padStart(2, '0');
  return '#' + toHex(r) + toHex(g) + toHex(b);
}
function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r,g,b), min = Math.min(r,g,b);
  let h, s, l = (max + min) / 2;
  if (max === min) { h = s = 0; }
  else {
    const d = max - min;
    s = l > .5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4;
    }
    h = h / 6;
  }
  return { h: Math.round(h*360), s: Math.round(s*100), l: Math.round(l*100) };
}
function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const lin = [r, g, b].map((c) => {
    const cs = c / 255;
    return cs <= 0.03928 ? cs / 12.92 : Math.pow((cs + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}
function contrastRatio(hexA, hexB) {
  const L1 = luminance(hexA), L2 = luminance(hexB);
  const [a,b] = L1 > L2 ? [L1, L2] : [L2, L1];
  return (a + 0.05) / (b + 0.05);
}
function bestText(hex) { return luminance(hex) > 0.35 ? '#0b1220' : '#ffffff'; }
function wcagBadge(hex) {
  const on = bestText(hex);
  const ratio = contrastRatio(hex, on);
  const label = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA (Large)' : 'Fail';
  return { label, ratio: Number(ratio.toFixed(2)) };
}

async function copy(text, ok='Kopiert', err='Kopieren blockiert') {
  try { await navigator.clipboard.writeText(text); toast(ok); }
  catch { toast(err, 'alert-triangle'); }
}
function download(name, dataStr) {
  const a = document.createElement('a');
  a.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
}
function toast(msg, icon='check') {
  const el = document.createElement('div');
  el.className = 'fade-in pointer-events-auto inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-950/95 text-slate-100 border border-slate-800/80 shadow-glow';
  el.innerHTML = `<i data-lucide="${icon}" class="w-4 h-4"></i><span>${msg}</span>`;
  toasts.appendChild(el);
  if (window.lucide) lucide.createIcons();
  setTimeout(() => { el.style.transition = 'opacity .2s, transform .2s'; el.style.opacity = '0'; el.style.transform = 'translateY(6px)'; }, 1400);
  setTimeout(() => el.remove(), 1700);
}

// ---------- state ----------
function save(){ localStorage.setItem(STATE_KEY, JSON.stringify(state)); }
function load(){
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return false;
    const obj = JSON.parse(raw);
    if (!obj || !Array.isArray(obj.items)) return false;
    state = { ...state, ...obj };
    return true;
  } catch { return false; }
}
function setTheme(t){
  state.theme = t;
  document.documentElement.classList.toggle('dark', t === 'dark');
  save();
  btnTheme.innerHTML = `<i data-lucide="${t === 'dark' ? 'sun' : 'moon'}" class="w-4 h-4"></i><span>Theme</span>`;
  if (window.lucide) lucide.createIcons();
}
function ensureItems(n){
  if (state.items.length < n) {
    for (let i = state.items.length; i < n; i++) state.items.push({ hex: randomHex(), locked: false });
  } else if (state.items.length > n) state.items.length = n;
}

// ---------- UI ----------
function makePopover(items){
  const pop = document.createElement('div');
  pop.className = 'absolute right-2 top-2 z-20 rounded-xl border border-slate-700/60 bg-slate-950/95 text-slate-100 shadow-ring p-2 backdrop-blur-xs';
  items.forEach(btn => pop.appendChild(btn));
  return pop;
}

function render(){
  ensureItems(state.columns);
  grid.innerHTML = '';

  state.items.forEach((item) => {
    const card = document.createElement('section');
    card.className = 'card';

    const swatch = document.createElement('div');
    swatch.className = 'aspect-[4/5] sm:aspect-[3/4] md:aspect-[2/3] lg:aspect-[3/4] flex items-end p-3 transition-colors';
    swatch.style.background = item.hex;

    const overlay = document.createElement('div');
    const on = bestText(item.hex);
    overlay.className = 'w-full flex items-center justify-between bg-black/25 backdrop-blur-xs rounded-xl px-3 py-2';
    overlay.style.color = on;

    // Left: hex input + wcag badge
    const left = document.createElement('div');
    left.className = 'flex items-center gap-2';

    const hexInput = document.createElement('input');
    hexInput.type = 'text';
    hexInput.value = item.hex.toUpperCase();
    hexInput.spellcheck = false;
    hexInput.inputMode = 'text';
    hexInput.pattern = '#[0-9A-Fa-f]{6}';
    hexInput.className = 'bg-transparent outline-none font-mono text-sm tracking-wider w-[8ch] cursor-text focus:ring-2 focus:ring-cyan-400/40 rounded';
    hexInput.addEventListener('focus', (e)=> e.target.select());
    hexInput.addEventListener('change', () => {
      let v = hexInput.value.trim();
      if (!v.startsWith('#')) v = '#' + v;
      if (hexRegex.test(v)) {
        item.hex = v.toUpperCase();
        updateCard();
        save();
      } else {
        hexInput.value = item.hex.toUpperCase();
        toast('Ungültiger HEX', 'alert-circle');
      }
    });

    const badge = document.createElement('span');
    const { label, ratio } = wcagBadge(item.hex);
    badge.textContent = `${label} · ${ratio}`;
    badge.className = 'text-[11px] px-2 py-0.5 rounded-lg border border-white/20 bg-white/10';

    left.appendChild(hexInput);
    left.appendChild(badge);

    // Right controls
    const right = document.createElement('div');
    right.className = 'flex items-center gap-1.5';

    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.value = item.hex;
    colorInput.className = 'hidden';
    colorInput.addEventListener('input', () => {
      item.hex = colorInput.value.toUpperCase();
      updateCard(); save();
    });

    const btnPick = document.createElement('button');
    btnPick.className = 'control';
    btnPick.innerHTML = '<i data-lucide="palette" class="w-4 h-4"></i>';
    btnPick.title = 'Color Picker';
    btnPick.addEventListener('click', () => colorInput.showPicker?.() ?? colorInput.click());

    const btnDrop = document.createElement('button');
    btnDrop.className = 'control';
    btnDrop.innerHTML = '<i data-lucide="pipette" class="w-4 h-4"></i>';
    btnDrop.title = 'Eyedropper';
    btnDrop.addEventListener('click', async () => {
      if ('EyeDropper' in window) {
        try {
          const ed = new window.EyeDropper();
          const res = await ed.open();
          item.hex = res.sRGBHex.toUpperCase();
          updateCard(); save();
        } catch {}
      } else {
        toast('Eyedropper nicht unterstützt', 'info');
      }
    });

    const btnCopyMenu = document.createElement('button');
    btnCopyMenu.className = 'relative control';
    btnCopyMenu.innerHTML = '<i data-lucide="clipboard" class="w-4 h-4"></i>';

    let popOpen = false;
    let pop;
    btnCopyMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      if (popOpen) { pop?.remove(); popOpen = false; return; }

      const rgb = hexToRgb(item.hex);
      const hsl = rgbToHsl(rgb);

      const mk = (icon, label, text) => {
        const b = document.createElement('button');
        b.className = 'flex items-center gap-2 w-full text-left px-2 py-1 rounded-lg hover:bg-white/10';
        b.innerHTML = `<i data-lucide="${icon}" class="w-4 h-4"></i><span>${label}</span>`;
        b.onclick = () => copy(text, `${label} kopiert`);
        return b;
      };

      const btnHex = mk('hash', 'HEX', item.hex.toUpperCase());
      const btnRgb = mk('square', 'RGB', `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`);
      const btnHsl = mk('circle', 'HSL', `hsl(${hsl.h} ${hsl.s}% ${hsl.l}%)`);

      pop = makePopover([btnHex, btnRgb, btnHsl]);
      card.appendChild(pop);
      if (window.lucide) lucide.createIcons();
      popOpen = true;
    });
    document.addEventListener('click', () => { if (popOpen) { pop?.remove(); popOpen = false; } }, { capture: true });

    const btnLock = document.createElement('button');
    btnLock.className = 'control';
    btnLock.innerHTML = `<i data-lucide="${item.locked ? 'lock' : 'unlock'}" class="w-4 h-4"></i>`;
    btnLock.title = 'Lock/Unlock';
    btnLock.addEventListener('click', () => {
      item.locked = !item.locked; save();
      btnLock.innerHTML = `<i data-lucide="${item.locked ? 'lock' : 'unlock'}" class="w-4 h-4"></i>`;
      if (window.lucide) lucide.createIcons();
    });

    right.appendChild(colorInput);
    right.appendChild(btnPick);
    right.appendChild(btnDrop);
    right.appendChild(btnCopyMenu);
    right.appendChild(btnLock);

    overlay.appendChild(left);
    overlay.appendChild(right);
    swatch.appendChild(overlay);
    card.appendChild(swatch);
    grid.appendChild(card);

    function updateCard(){
      swatch.style.background = item.hex;
      colorInput.value = item.hex;
      hexInput.value = item.hex.toUpperCase();
      const on = bestText(item.hex);
      overlay.style.color = on;
      const { label, ratio } = wcagBadge(item.hex);
      badge.textContent = `${label} · ${ratio}`;
      if (window.lucide) lucide.createIcons();
    }
  });

  if (window.lucide) lucide.createIcons();
}

function randomize(){
  state.items = state.items.map((it) => (it.locked ? it : { ...it, hex: randomHex() }));
  render(); save();
}

// ---------- toolbar ----------
btnRandom?.addEventListener('click', randomize);
btnPlus?.addEventListener('click', () => {
  state.columns = clamp(state.columns + 1, 1, 10);
  ensureItems(state.columns); render(); save();
});
btnMinus?.addEventListener('click', () => {
  state.columns = clamp(state.columns - 1, 1, 10);
  ensureItems(state.columns); render(); save();
});
btnTheme?.addEventListener('click', () => setTheme(state.theme === 'dark' ? 'light' : 'dark'));

btnExport?.addEventListener('click', () => {
  const payload = { version: 1, palette: state.items.map(x => x.hex) };
  download('palette.json', JSON.stringify(payload, null, 2));
  toast('Export erstellt');
});
fileImport?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    const list = Array.isArray(data?.palette) ? data.palette : (Array.isArray(data) ? data : null);
    if (!list) throw new Error('invalid');
    const hexes = list.map(v => (typeof v === 'string' && hexRegex.test(v.startsWith('#')? v : '#'+v)) ? (v.startsWith('#')? v.toUpperCase() : ('#'+v).toUpperCase()) : null).filter(Boolean);
    if (hexes.length === 0) throw new Error('empty');
    state.columns = Math.min(Math.max(hexes.length, 1), 10);
    state.items = hexes.slice(0,10).map(h => ({ hex: h, locked: false }));
    render(); save();
    toast('Import erfolgreich');
  } catch {
    toast('Import fehlgeschlagen', 'alert-triangle');
  } finally {
    e.target.value = '';
  }
});
btnCssVars?.addEventListener('click', () => {
  const vars = state.items.map((x,i)=>`--color-${i+1}: ${x.hex};`).join('\n');
  copy(`:root{\n${vars}\n}`, 'CSS Variablen kopiert');
});

// Keyboard
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space') { e.preventDefault(); randomize(); }
});

// ---------- init ----------
(function init(){
  const existed = load();
  if (!existed) {
    state.items = Array.from({ length: state.columns }, () => ({ hex: randomHex(), locked: false }));
  }
  setTheme(state.theme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  render();
})();
