import { refreshIcons, toast } from './utils.js';

const CATEGORY_META = {
  pdf: { label: 'PDF & Scanners', color: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-50 dark:bg-rose-950/50' },
  image: { label: 'Image & Graphics', color: 'text-purple-600 dark:text-purple-400', bg: 'bg-purple-50 dark:bg-purple-950/50' },
  media: { label: 'Audio & Video', color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-950/50' },
  qr: { label: 'QR & P2P Share', color: 'text-cyan-600 dark:text-cyan-400', bg: 'bg-cyan-50 dark:bg-cyan-950/50' },
  sec: { label: 'Privacy & Crypto', color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/50' },
  hw: { label: 'Hardware & Archives', color: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-50 dark:bg-indigo-950/50' },
  dev: { label: 'Dev, Text & Calc', color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-950/50' }
};

export const TOOLS = [
  // PDF & Scanners
  { id: 'doc-scanner', cat: 'pdf', module: './tools/scanner-tools.js', fn: 'renderDocScanner', icon: 'scan', badge: '4-Corner Warp', title: 'CamScanner Document Scanner', desc: 'Snap or drop a tilted receipt/ID photo, drag 4 corners for perspective warp & Magic Color scan to PDF.' },
  { id: 'sig-extractor', cat: 'pdf', module: './tools/scanner-tools.js', fn: 'renderSignatureExtractor', icon: 'pen-tool', badge: 'Transparent PNG', title: 'Receipt & Signature Extractor', desc: 'Convert a photo of a handwritten signature on paper into a crisp transparent PNG stamp.' },
  { id: 'pdf-merge-split', cat: 'pdf', module: './tools/pdf-tools.js', fn: 'renderPdfOrganize', icon: 'files', badge: 'pdf-lib', title: 'PDF Merge, Split & Organize', desc: 'Merge PDFs, delete/reorder/rotate pages, or extract specific page ranges losslessly.' },
  { id: 'pdf-watermark', cat: 'pdf', module: './tools/pdf-tools.js', fn: 'renderPdfWatermark', icon: 'stamp', badge: 'pdf-lib', title: 'PDF Watermark, Page Numbers & Flatten', desc: 'Stamp diagonal text watermarks, add page numbers, or flatten form fields.' },
  { id: 'pdf-images', cat: 'pdf', module: './tools/pdf-tools.js', fn: 'renderPdfImages', icon: 'images', badge: 'PDF.js', title: 'Images ↔ PDF Converter', desc: 'Convert JPG/PNG images into a multi-page PDF, or render PDF pages to PNG/JPG.' },
  { id: 'pdf-compress', cat: 'pdf', module: './tools/pdf-tools.js', fn: 'renderPdfCompress', icon: 'minimize-2', badge: 'PDF.js + pdf-lib', title: 'Client-Side PDF Compressor', desc: 'Rasterize scanned pages at target DPI, re-encode as compressed JPEG, and rebuild.' },
  { id: 'pdf-redact', cat: 'pdf', module: './tools/pdf-tools.js', fn: 'renderPdfRedact', icon: 'eye-off', badge: 'RAM Raster', title: 'True PDF Redactor', desc: 'Draw black boxes over sensitive info and burn them into rasterized pages permanently.' },
  { id: 'pdf-ocr', cat: 'pdf', module: './tools/pdf-tools.js', fn: 'renderOcrTool', icon: 'scan-text', badge: 'Tesseract.js', title: 'Browser OCR (Bangla + English)', desc: 'Extract searchable text from scanned PDFs, IDs, or document photos locally.' },

  // Image & Graphics
  { id: 'img-edit', cat: 'image', module: './tools/image-tools.js', fn: 'renderImageEditor', icon: 'crop', badge: 'Canvas', title: 'Bulk Resize, Crop & Rotate', desc: 'Resize, flip/rotate, or crop with Passport, NID, and Social Media aspect presets.' },
  { id: 'img-convert', cat: 'image', module: './tools/image-tools.js', fn: 'renderImageConvert', icon: 'file-image', badge: 'WebP / AVIF', title: 'Format Converter & Compressor', desc: 'Convert PNG, JPG, WebP, AVIF, and SVG in bulk with live quality & size preview.' },
  { id: 'img-bg-remove', cat: 'image', module: './tools/image-tools.js', fn: 'renderBgRemover', icon: 'sparkles', badge: 'WebGPU / AI', title: 'AI Background Remover', desc: 'Run segmentation models locally via Transformers.js to remove image backgrounds.' },
  { id: 'img-exif', cat: 'image', module: './tools/image-tools.js', fn: 'renderExifTool', icon: 'shield-alert', badge: 'exifr', title: 'EXIF Metadata Viewer & Stripper', desc: 'Inspect camera/GPS tags and download a clean photo with all metadata stripped.' },
  { id: 'img-palette-icons', cat: 'image', module: './tools/image-tools.js', fn: 'renderPaletteAndIcons', icon: 'palette', badge: 'JSZip', title: 'Color Palette & App Icon Pack', desc: 'Extract dominant colors or generate iOS, Android & Web favicons + manifest in a .zip.' },

  // Audio & Video
  { id: 'media-recorder', cat: 'media', module: './tools/media-tools.js', fn: 'renderRecorder', icon: 'video', badge: 'MediaRecorder', title: 'Screen & Webcam Recorder', desc: 'Record screen, browser tab, or webcam + mic locally and export WebM/MP4 directly.' },
  { id: 'media-ffmpeg', cat: 'media', module: './tools/media-tools.js', fn: 'renderFfmpegSuite', icon: 'film', badge: 'FFmpeg Wasm', title: 'Audio/Video Trim, Convert & GIF', desc: 'Trim clips, extract MP3/WAV, compress for WhatsApp/Discord, or convert video to GIF.' },
  { id: 'media-whisper', cat: 'media', module: './tools/media-tools.js', fn: 'renderWhisperTool', icon: 'mic', badge: 'Whisper Web', title: 'Offline Speech-to-Text & SRT', desc: 'Transcribe voice notes or generate .srt subtitles locally using Whisper via WebGPU/Wasm.' },

  // QR & P2P Share
  { id: 'qr-parser', cat: 'qr', module: './tools/qr-tools.js', fn: 'renderQrScannerParser', icon: 'scan-line', badge: 'ZXing + EMVCo', title: 'Bidirectional QR & Barcode Scanner', desc: 'Scan via webcam, image, or Ctrl+V. Parses Wi-Fi, vCard (.vcf), Calendar (.ics), & Bangla/EMVCo QR.' },
  { id: 'qr-studio', cat: 'qr', module: './tools/qr-tools.js', fn: 'renderQrStudio', icon: 'qr-code', badge: 'qr-code-styling', title: 'Styled QR Studio & Builders', desc: 'Custom logos, rounded dots, gradients, L/M/Q/H ECC, plus Wi-Fi, vCard, UPI & WhatsApp builders.' },
  { id: 'link-in-url', cat: 'qr', module: './tools/qr-tools.js', fn: 'renderSelfContainedLink', icon: 'link', badge: 'CompressionStream', title: 'Zero-Server File-in-URL', desc: 'Compress notes, JSON, or snippets into a #data= URL hash that decodes anywhere with zero backend.' },
  { id: 'p2p-share', cat: 'qr', module: './tools/p2p-tools.js', fn: 'renderP2pShare', icon: 'share-2', badge: 'WebRTC / Trystero', title: 'Serverless P2P File & Screen Share', desc: 'AirDrop-style encrypted WebRTC transfer with 4-digit room/QR pairing, clipboard drop & live stream.' },

  // Privacy & Crypto
  { id: 'sec-encrypt', cat: 'sec', module: './tools/security-tools.js', fn: 'renderFileEncryptor', icon: 'shield', badge: 'AES-256-GCM', title: 'In-Browser File Encryptor (.enc)', desc: 'Lock sensitive files (NID scans, contracts) with PBKDF2 + AES-256-GCM via SubtleCrypto.' },
  { id: 'sec-stego', cat: 'sec', module: './tools/security-tools.js', fn: 'renderSteganography', icon: 'eye', badge: 'LSB PNG', title: 'PNG Steganography (Hide & Extract)', desc: 'Hide secret text messages inside the least-significant bits of a PNG image and extract them.' },
  { id: 'sec-totp', cat: 'sec', module: './tools/security-tools.js', fn: 'renderTotpTool', icon: 'clock', badge: 'HMAC-SHA1', title: 'Client-Side 2FA / TOTP Authenticator', desc: 'Paste any Base32 2FA secret key to generate rotating 6-digit codes locally with live countdown.' },
  { id: 'sec-hibp', cat: 'sec', module: './tools/security-tools.js', fn: 'renderPasswordBreach', icon: 'key', badge: 'k-Anonymity', title: 'Password Entropy & Breach Check', desc: 'Check password entropy and verify against HaveIBeenPwned safely using 5-char SHA-1 prefix.' },

  // Hardware & Archives
  { id: 'hw-testers', cat: 'hw', module: './tools/hardware-tools.js', fn: 'renderHardwareTesters', icon: 'cpu', badge: 'Web APIs', title: 'Hardware, Display & Audio Testers', desc: 'Webcam/Mic waveform, Dead-pixel display test, Keyboard ghosting, Gamepad & L/R speaker Hz sweep.' },
  { id: 'hw-archive', cat: 'hw', module: './tools/hardware-tools.js', fn: 'renderArchiveInspector', icon: 'folder-archive', badge: 'JSZip', title: 'Archive Inspector (.zip / .apk / .ipa)', desc: 'Browse folder trees inside .zip, .apk, .ipa, or .jar files and extract single files locally.' },

  // Dev, Text & Calc
  { id: 'dev-calc', cat: 'dev', module: './tools/hardware-tools.js', fn: 'renderSmartCalculators', icon: 'calculator', badge: 'Instant', title: 'Cron, Epoch, CIDR, SVG & CSS Gen', desc: 'Cron explainer, Unix timestamp converter, IPv4 CIDR calculator, SVG→JSX/SwiftUI & CSS shadow/gradient.' },
  { id: 'dev-format', cat: 'dev', module: './tools/dev-tools.js', fn: 'renderDataFormatter', icon: 'braces', badge: 'Instant', title: 'JSON / YAML / XML Formatter', desc: 'Validate, pretty-print, minify, and convert between JSON, YAML, and XML.' },
  { id: 'dev-jwt-codec', cat: 'dev', module: './tools/dev-tools.js', fn: 'renderJwtAndCodec', icon: 'key-round', badge: 'Instant', title: 'JWT Decoder & Base64 / URL Codec', desc: 'Inspect JWT headers, payloads, and expiration times, or encode/decode Base64 & URLs.' },
  { id: 'dev-regex', cat: 'dev', module: './tools/dev-tools.js', fn: 'renderRegexTester', icon: 'regex', badge: 'Instant', title: 'Regex Tester & Highlighter', desc: 'Test regular expressions with flags, live match highlighting, and capture groups.' },
  { id: 'dev-models', cat: 'dev', module: './tools/dev-tools.js', fn: 'renderModelGen', icon: 'code-2', badge: 'Instant', title: 'JSON → Swift / Kotlin / TS', desc: 'Generate Codable Swift structs, Kotlin data classes, or TypeScript interfaces from JSON.' },
  { id: 'dev-diff', cat: 'dev', module: './tools/dev-tools.js', fn: 'renderDiffChecker', icon: 'git-compare', badge: 'Instant', title: 'Side-by-Side Diff Checker', desc: 'Compare two text or code snippets with line-by-line added/removed highlighting.' },
  { id: 'dev-markdown', cat: 'dev', module: './tools/dev-tools.js', fn: 'renderMarkdownTool', icon: 'file-text', badge: 'Instant', title: 'Markdown Preview, Counter & Case', desc: 'Live Markdown-to-HTML/PDF previewer, word/character counter, and case converter.' },
  { id: 'dev-security', cat: 'dev', module: './tools/dev-tools.js', fn: 'renderSecurityTool', icon: 'lock', badge: 'SubtleCrypto', title: 'Password, UUID & Hash Calculator', desc: 'Generate CSPRNG passwords/UUIDv4s and compute SHA-256, SHA-512, and SHA-1 hashes.' }
];

let activeCategory = 'all';
let searchQuery = '';

function initTheme() {
  const btn = document.getElementById('theme-toggle-btn');
  if (!btn) return;
  btn.addEventListener('click', () => {
    document.documentElement.classList.toggle('dark');
    localStorage.setItem('theme', document.documentElement.classList.contains('dark') ? 'dark' : 'light');
  });
}

function initPwa() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  let deferredPrompt = null;
  const installBtn = document.getElementById('pwa-install-btn');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    installBtn?.classList.remove('hidden');
    installBtn?.classList.add('inline-flex');
  });
  installBtn?.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    installBtn.classList.add('hidden');
  });
}

const RECENT_KEY = 'dt_recent_tools';

function getRecentIds() {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { return []; }
}

function pushRecentId(id) {
  const next = [id, ...getRecentIds().filter((x) => x !== id)].slice(0, 5);
  localStorage.setItem(RECENT_KEY, JSON.stringify(next));
}

function updateCategoryCounts() {
  document.querySelectorAll('#category-pills [data-cat]').forEach((btn) => {
    const cat = btn.dataset.cat;
    if (!btn.dataset.baseLabel) btn.dataset.baseLabel = btn.textContent.trim();
    const count = cat === 'all' ? TOOLS.length : TOOLS.filter((t) => t.cat === cat).length;
    btn.textContent = `${btn.dataset.baseLabel} (${count})`;
  });
}

function renderCardHtml(t) {
  const meta = CATEGORY_META[t.cat];
  return `
    <button type="button" data-tool-id="${t.id}" class="tool-card glass-panel rounded-2xl p-5 text-left flex flex-col justify-between gap-4 group">
      <div class="space-y-3">
        <div class="flex items-start justify-between gap-2">
          <div class="w-11 h-11 rounded-xl ${meta.bg} ${meta.color} flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
            <i data-lucide="${t.icon}" class="w-5 h-5"></i>
          </div>
          <span class="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/70">
            ${t.badge}
          </span>
        </div>
        <div>
          <h3 class="font-bold text-base text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">${t.title}</h3>
          <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">${t.desc}</p>
        </div>
      </div>
      <div class="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs">
        <span class="font-medium ${meta.color}">${meta.label}</span>
        <span class="text-slate-400 group-hover:text-blue-500 flex items-center gap-1 transition-colors">
          Open <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i>
        </span>
      </div>
    </button>
  `;
}

function renderGrid() {
  const grid = document.getElementById('tools-grid');
  const empty = document.getElementById('empty-state');
  const q = searchQuery.trim().toLowerCase();

  const filtered = TOOLS.filter((t) => {
    const matchesCat = activeCategory === 'all' || t.cat === activeCategory;
    const matchesQ = !q || t.title.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q) || t.badge.toLowerCase().includes(q);
    return matchesCat && matchesQ;
  });

  if (!filtered.length) {
    grid.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  if (activeCategory === 'all' && !q) {
    grid.className = 'space-y-8';
    const recents = getRecentIds().map((id) => TOOLS.find((t) => t.id === id)).filter(Boolean);
    let html = '';
    if (recents.length) {
      html += `
        <section class="space-y-3">
          <div class="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-500">
            <i data-lucide="history" class="w-3.5 h-3.5 text-blue-500"></i>
            <span>Recently Used</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            ${recents.map((t) => {
              const m = CATEGORY_META[t.cat];
              return `
                <button type="button" data-tool-id="${t.id}" class="tool-card glass-panel rounded-xl p-3 text-left flex items-center gap-3 group">
                  <div class="w-9 h-9 rounded-lg ${m.bg} ${m.color} flex items-center justify-center shrink-0">
                    <i data-lucide="${t.icon}" class="w-4 h-4"></i>
                  </div>
                  <div class="min-w-0">
                    <div class="font-semibold text-xs truncate group-hover:text-blue-500">${t.title}</div>
                    <div class="text-[10px] font-mono text-slate-400">${t.badge}</div>
                  </div>
                </button>`;
            }).join('')}
          </div>
        </section>`;
    }

    for (const [catKey, meta] of Object.entries(CATEGORY_META)) {
      const items = filtered.filter((t) => t.cat === catKey);
      if (!items.length) continue;
      html += `
        <section class="space-y-3">
          <div class="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800/70 pb-2">
            <h2 class="font-bold text-sm sm:text-base flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full ${meta.bg} border border-current ${meta.color}"></span>
              <span>${meta.label}</span>
              <span class="text-xs font-mono text-slate-400">(${items.length})</span>
            </h2>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            ${items.map(renderCardHtml).join('')}
          </div>
        </section>`;
    }
    grid.innerHTML = html;
  } else {
    grid.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4';
    grid.innerHTML = filtered.map(renderCardHtml).join('');
  }

  grid.querySelectorAll('[data-tool-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.location.hash = `/${btn.dataset.toolId}`;
    });
  });

  refreshIcons();
}

function renderWorkspaceSidebar(activeId) {
  const sb = document.getElementById('ws-sidebar');
  if (!sb) return;
  const activeTool = TOOLS.find((t) => t.id === activeId);
  const activeCat = activeTool?.cat;

  // Show same-category tools first, then other categories collapsed/compact
  const sameCat = TOOLS.filter((t) => t.cat === activeCat);
  const otherCats = TOOLS.filter((t) => t.cat !== activeCat);
  const renderItem = (t) => {
    const isAct = t.id === activeId;
    const m = CATEGORY_META[t.cat];
    return `
      <a href="#/${t.id}" class="flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs transition-all ${isAct ? 'bg-blue-600 text-white font-semibold shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'}">
        <i data-lucide="${t.icon}" class="w-3.5 h-3.5 shrink-0 ${isAct ? 'text-white' : m.color}"></i>
        <span class="truncate">${t.title}</span>
      </a>`;
  };

  sb.innerHTML = `
    <div class="space-y-0.5">${sameCat.map(renderItem).join('')}</div>
    <div class="my-2 border-t border-slate-200/70 dark:border-slate-800/70"></div>
    <div class="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-400">Other Tools</div>
    <div class="space-y-0.5">${otherCats.map(renderItem).join('')}</div>
  `;
}

async function openTool(toolId) {
  const tool = TOOLS.find((t) => t.id === toolId);
  if (!tool) {
    showCatalog();
    return;
  }
  pushRecentId(tool.id);
  renderWorkspaceSidebar(tool.id);

  const catalog = document.getElementById('catalog-view');
  const ws = document.getElementById('workspace-view');
  const wsBody = document.getElementById('ws-body');
  const meta = CATEGORY_META[tool.cat];

  document.getElementById('ws-category').textContent = meta.label;
  document.getElementById('ws-title').textContent = tool.title;
  document.getElementById('ws-heading').textContent = tool.title;
  document.getElementById('ws-desc').textContent = tool.desc;
  document.getElementById('ws-badge').textContent = tool.badge;

  catalog.classList.add('hidden');
  ws.classList.remove('hidden');
  wsBody.innerHTML = `
    <div class="py-12 text-center space-y-3">
      <div class="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
      <p class="text-sm text-slate-500">Lazy-loading ${tool.title} module...</p>
    </div>
  `;
  window.scrollTo({ top: 0, behavior: 'smooth' });

  try {
    const mod = await import(tool.module);
    if (typeof mod[tool.fn] !== 'function') throw new Error(`Renderer ${tool.fn} not found`);
    wsBody.innerHTML = '';
    await mod[tool.fn](wsBody);
    refreshIcons();
  } catch (err) {
    console.error(err);
    wsBody.innerHTML = `<div class="p-6 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-red-700 dark:text-red-300 text-sm">Failed to load tool: ${err.message}</div>`;
    toast('Failed to load tool module', true);
  }
}

function showCatalog() {
  document.getElementById('workspace-view').classList.add('hidden');
  document.getElementById('catalog-view').classList.remove('hidden');
  renderGrid();
}

function handleRoute() {
  const hash = window.location.hash;
  if (hash.startsWith('#data=')) {
    openTool('link-in-url');
    return;
  }
  const slashMatch = hash.match(/^#\/([a-z0-9-]+)/i);
  const queryMatch = hash.match(/tool=([a-z0-9-]+)/i);
  const id = slashMatch?.[1] || queryMatch?.[1];
  if (id) openTool(id);
  else showCatalog();
}

function initGlobalDrop() {
  const overlay = document.getElementById('global-drop-overlay');
  const modal = document.getElementById('global-drop-modal');
  const listEl = document.getElementById('global-drop-list');
  const nameEl = document.getElementById('global-drop-filename');
  let dragDepth = 0;

  window.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    dragDepth++;
    overlay.classList.remove('hidden');
  });
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) overlay.classList.add('hidden');
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    if (e.target.closest('.dropzone')) {
      dragDepth = 0;
      overlay.classList.add('hidden');
      return;
    }
    e.preventDefault();
    dragDepth = 0;
    overlay.classList.add('hidden');
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    let suggestedIds = [];
    if (ext === 'pdf') suggestedIds = ['pdf-merge-split', 'pdf-compress', 'pdf-redact', 'pdf-ocr', 'pdf-images', 'sec-encrypt'];
    else if (['png', 'jpg', 'jpeg', 'webp', 'avif', 'svg'].includes(ext)) suggestedIds = ['img-edit', 'img-convert', 'doc-scanner', 'sig-extractor', 'qr-parser', 'img-bg-remove', 'sec-stego'];
    else if (['mp4', 'webm', 'mov', 'mp3', 'wav', 'm4a', 'ogg'].includes(ext)) suggestedIds = ['media-ffmpeg', 'media-whisper', 'p2p-share'];
    else if (['zip', 'apk', 'ipa', 'jar'].includes(ext)) suggestedIds = ['hw-archive', 'p2p-share', 'sec-encrypt'];
    else if (ext === 'enc') suggestedIds = ['sec-encrypt'];
    else suggestedIds = ['p2p-share', 'sec-encrypt', 'dev-security'];

    nameEl.textContent = file.name;
    listEl.innerHTML = suggestedIds.map((id) => TOOLS.find((t) => t.id === id)).filter(Boolean).map((t) => {
      const meta = CATEGORY_META[t.cat];
      return `
      <button type="button" data-pick="${t.id}" class="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-500 text-left bg-white dark:bg-slate-900 transition-all flex items-center gap-3 group">
        <div class="w-9 h-9 rounded-xl ${meta.bg} ${meta.color} flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
          <i data-lucide="${t.icon}" class="w-4 h-4"></i>
        </div>
        <div class="min-w-0">
          <div class="font-semibold text-xs truncate">${t.title}</div>
          <div class="text-[11px] text-slate-500 mt-0.5">${t.badge}</div>
        </div>
      </button>`;
    }).join('');

    listEl.querySelectorAll('[data-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        modal.classList.add('hidden');
        window.location.hash = `/${btn.dataset.pick}`;
      });
    });
    modal.classList.remove('hidden');
    refreshIcons();
  });

  document.getElementById('global-drop-close')?.addEventListener('click', () => modal.classList.add('hidden'));
}

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initPwa();
  initGlobalDrop();
  updateCategoryCounts();
  renderGrid();
  handleRoute();

  window.addEventListener('hashchange', handleRoute);

  document.getElementById('back-to-grid-btn')?.addEventListener('click', () => { window.location.hash = ''; });
  document.getElementById('brand-home-link')?.addEventListener('click', (e) => { e.preventDefault(); window.location.hash = ''; });
  document.getElementById('ws-copy-link')?.addEventListener('click', async () => {
    await navigator.clipboard.writeText(window.location.href);
    toast('Copied direct link to this tool');
  });

  document.querySelectorAll('#category-pills [data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCategory = btn.dataset.cat;
      document.querySelectorAll('#category-pills .cat-pill').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      renderGrid();
    });
  });

  const syncSearch = (val) => {
    searchQuery = val;
    const desktop = document.getElementById('tool-search');
    const mobile = document.getElementById('tool-search-mobile');
    if (desktop && desktop.value !== val) desktop.value = val;
    if (mobile && mobile.value !== val) mobile.value = val;
    if (val.trim() && !document.getElementById('workspace-view').classList.contains('hidden')) {
      window.location.hash = '';
    }
    renderGrid();
  };

  document.getElementById('tool-search')?.addEventListener('input', (e) => syncSearch(e.target.value));
  document.getElementById('tool-search-mobile')?.addEventListener('input', (e) => syncSearch(e.target.value));

  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
      e.preventDefault();
      document.getElementById('tool-search')?.focus();
    }
  });
});
