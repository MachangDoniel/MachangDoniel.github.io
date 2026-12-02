import { BTN_PRIMARY, BTN_SECONDARY, INPUT_CLS, bindDropzone, downloadBlob, escapeHtml, formatBytes, loadScript, toast } from '../utils.js';

async function getPdfLib() {
  return import('https://esm.sh/pdf-lib@1.17.1');
}

async function getPdfJs() {
  const pdfjs = await import('https://esm.sh/pdfjs-dist@4.2.67/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = 'https://esm.sh/pdfjs-dist@4.2.67/build/pdf.worker.min.mjs';
  return pdfjs;
}

async function getJsZip() {
  return (await import('https://esm.sh/jszip@3.10.1')).default;
}

/* ------------------------------------------------------------------
 * 1. PDF Merge, Split & Page Organizer (500+ Page Lazy Thumbnails)
 * ------------------------------------------------------------------ */
export async function renderPdfOrganize(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div id="pdf-org-drop" class="dropzone rounded-2xl p-8 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop one or more PDF files here, or click to browse</p>
        <p class="text-xs text-slate-500 mt-1">Supports 500+ page PDFs with lazy virtualized thumbnails • 100% local</p>
        <input id="pdf-org-file" type="file" accept="application/pdf" multiple class="hidden">
      </div>

      <div id="pdf-org-controls" class="hidden space-y-4">
        <!-- Sticky Action Bar -->
        <div class="p-3.5 rounded-2xl bg-slate-100/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <button id="pdf-org-add" class="${BTN_SECONDARY} !py-1.5 !px-3 !text-xs">+ Add PDFs</button>
              <span id="pdf-org-summary" class="text-xs font-mono text-slate-600 dark:text-slate-300 px-2"></span>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button id="pdf-org-export-sel" disabled class="${BTN_SECONDARY} !py-1.5 !px-3 !text-xs">Extract Selected</button>
              <button id="pdf-org-export" class="${BTN_PRIMARY} !py-1.5 !px-4 !text-xs">Export All PDF</button>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
            <span class="text-[11px] font-mono text-slate-500">Select:</span>
            <button data-sel="all" class="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs hover:border-blue-400">All</button>
            <button data-sel="none" class="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs hover:border-blue-400">None</button>
            <button data-sel="odd" class="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs hover:border-blue-400">Odd</button>
            <button data-sel="even" class="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs hover:border-blue-400">Even</button>
            <div class="flex items-center gap-1 ml-1">
              <input id="pdf-org-range" type="text" placeholder="e.g. 1-20, 45" class="${INPUT_CLS} !w-36 !py-1 !px-2.5 !text-xs font-mono">
              <button id="pdf-org-apply-range" class="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-xs font-medium">Select Range</button>
            </div>
            <div class="flex items-center gap-1.5 ml-auto">
              <button id="pdf-org-rot-sel" disabled class="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs disabled:opacity-40">↻ Rotate Selected</button>
              <button id="pdf-org-del-sel" disabled class="px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/60 text-red-600 border border-red-200 dark:border-red-900 text-xs disabled:opacity-40">✕ Delete Selected</button>
            </div>
          </div>
        </div>

        <!-- Thumbnail Grid -->
        <div id="pdf-org-pages" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 max-h-[68vh] overflow-y-auto pr-1"></div>
      </div>

      <!-- Full Page Zoom Modal -->
      <div id="pdf-zoom-modal" class="fixed inset-0 z-50 hidden bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="glass-panel rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
          <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span id="pdf-zoom-title" class="text-sm font-mono font-bold">Page Preview</span>
            <button id="pdf-zoom-close" class="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-semibold">Close</button>
          </div>
          <div class="flex-1 overflow-auto p-4 bg-slate-100 dark:bg-slate-950 text-center">
            <canvas id="pdf-zoom-canvas" class="shadow-xl bg-white max-w-full w-auto h-auto mx-auto rounded"></canvas>
          </div>
        </div>
      </div>
    </div>
  `;

  let pages = []; // { fileIdx, pageIdx, rot, name, selected }
  let libDocs = [];
  let jsDocs = [];
  let lastClickedIdx = -1;
  let observer = null;
  let renderQueue = [];
  let activeRenders = 0;

  const controls = root.querySelector('#pdf-org-controls');
  const grid = root.querySelector('#pdf-org-pages');
  const summary = root.querySelector('#pdf-org-summary');
  const exportSelBtn = root.querySelector('#pdf-org-export-sel');
  const rotSelBtn = root.querySelector('#pdf-org-rot-sel');
  const delSelBtn = root.querySelector('#pdf-org-del-sel');
  const zoomModal = root.querySelector('#pdf-zoom-modal');
  const zoomCanvas = root.querySelector('#pdf-zoom-canvas');

  async function processRenderQueue() {
    while (activeRenders < 3 && renderQueue.length > 0) {
      const { canvas, fileIdx, pageIdx } = renderQueue.shift();
      if (!document.body.contains(canvas) || canvas.dataset.rendered === '1') continue;
      activeRenders++;
      try {
        const jsDoc = jsDocs[fileIdx];
        const page = await jsDoc.getPage(pageIdx + 1);
        const vp = page.getViewport({ scale: 0.38 });
        canvas.width = vp.width;
        canvas.height = vp.height;
        await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
        canvas.dataset.rendered = '1';
      } catch {
        // ignore cancelled/unmounted renders
      } finally {
        activeRenders--;
        processRenderQueue();
      }
    }
  }

  function updateSelectionUi() {
    const selCount = pages.filter((p) => p.selected).length;
    summary.textContent = `${libDocs.length} file(s) • ${pages.length} pages${selCount ? ` • ${selCount} selected` : ''}`;
    exportSelBtn.disabled = selCount === 0;
    rotSelBtn.disabled = selCount === 0;
    delSelBtn.disabled = selCount === 0;
  }

  async function openZoom(p, idx) {
    zoomModal.classList.remove('hidden');
    root.querySelector('#pdf-zoom-title').textContent = `Output #${idx + 1} — ${p.name} (Page ${p.pageIdx + 1})`;
    const page = await jsDocs[p.fileIdx].getPage(p.pageIdx + 1);
    const vp = page.getViewport({ scale: 1.6, rotation: (page.rotate + p.rot) % 360 });
    zoomCanvas.width = vp.width;
    zoomCanvas.height = vp.height;
    zoomCanvas.style.aspectRatio = `${vp.width} / ${vp.height}`;
    await page.render({ canvasContext: zoomCanvas.getContext('2d'), viewport: vp }).promise;
  }

  function renderPages() {
    if (observer) observer.disconnect();
    renderQueue = [];
    updateSelectionUi();

    grid.innerHTML = pages.map((p, i) => `
      <div data-card="${i}" class="group relative rounded-xl border ${p.selected ? 'border-blue-500 ring-2 ring-blue-500/30 bg-blue-50/40 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'} p-2 flex flex-col gap-2 cursor-pointer transition-all select-none">
        <div class="relative aspect-[3/4] w-full rounded-lg bg-slate-100 dark:bg-slate-950 overflow-hidden flex items-center justify-center">
          <canvas data-thumb="${i}" data-f="${p.fileIdx}" data-p="${p.pageIdx}" class="max-w-full max-h-full object-contain transition-transform" style="transform: rotate(${p.rot}deg)"></canvas>
          <span class="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-mono">#${i + 1}</span>
          ${p.selected ? '<span class="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-blue-600 text-white text-[11px] flex items-center justify-center font-bold">✓</span>' : ''}
          <button data-act="zoom" data-i="${i}" title="Zoom Preview" class="opacity-0 group-hover:opacity-100 absolute bottom-1.5 right-1.5 px-2 py-1 rounded-md bg-slate-900/80 text-white text-[10px] font-mono transition-opacity">Zoom</button>
        </div>
        <div class="flex items-center justify-between gap-1 text-[10px] text-slate-500 font-mono">
          <span class="truncate" title="${escapeHtml(p.name)} p${p.pageIdx + 1}">p${p.pageIdx + 1}</span>
          <div class="flex items-center gap-0.5">
            <button data-act="left" data-i="${i}" class="px-1.5 py-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800" title="Move Left">←</button>
            <button data-act="right" data-i="${i}" class="px-1.5 py-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800" title="Move Right">→</button>
            <button data-act="rot" data-i="${i}" class="px-1.5 py-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800" title="Rotate 90°">↻</button>
            <button data-act="del" data-i="${i}" class="px-1.5 py-0.5 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-950/60" title="Delete">✕</button>
          </div>
        </div>
      </div>
    `).join('');

    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const canvas = entry.target;
        observer.unobserve(canvas);
        if (canvas.dataset.rendered !== '1') {
          renderQueue.push({
            canvas,
            fileIdx: Number(canvas.dataset.f),
            pageIdx: Number(canvas.dataset.p)
          });
          processRenderQueue();
        }
      }
    }, { root: grid, rootMargin: '300px' });

    grid.querySelectorAll('canvas[data-thumb]').forEach((c) => observer.observe(c));

    grid.querySelectorAll('[data-card]').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('button[data-act]')) return;
        const idx = Number(card.dataset.card);
        if (e.shiftKey && lastClickedIdx >= 0) {
          const [a, b] = [Math.min(lastClickedIdx, idx), Math.max(lastClickedIdx, idx)];
          for (let k = a; k <= b; k++) pages[k].selected = true;
        } else {
          pages[idx].selected = !pages[idx].selected;
          lastClickedIdx = idx;
        }
        renderPages();
      });
    });

    grid.querySelectorAll('button[data-act]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const i = Number(btn.dataset.i);
        const act = btn.dataset.act;
        if (act === 'zoom') return openZoom(pages[i], i);
        if (act === 'del') pages.splice(i, 1);
        else if (act === 'rot') pages[i].rot = (pages[i].rot + 90) % 360;
        else if (act === 'left' && i > 0) [pages[i - 1], pages[i]] = [pages[i], pages[i - 1]];
        else if (act === 'right' && i < pages.length - 1) [pages[i + 1], pages[i]] = [pages[i], pages[i + 1]];
        renderPages();
      });
    });
  }

  async function loadPdfFiles(files) {
    const [{ PDFDocument }, pdfjs] = await Promise.all([getPdfLib(), getPdfJs()]);
    for (const f of files) {
      if (f.type !== 'application/pdf') continue;
      const buf = await f.arrayBuffer();
      const [libDoc, jsDoc] = await Promise.all([
        PDFDocument.load(buf.slice(0)),
        pdfjs.getDocument({ data: buf }).promise
      ]);
      const fileIdx = libDocs.length;
      libDocs.push(libDoc);
      jsDocs.push(jsDoc);
      for (let p = 0; p < libDoc.getPageCount(); p++) {
        pages.push({ fileIdx, pageIdx: p, rot: 0, name: f.name, selected: false });
      }
    }
    if (pages.length) {
      root.querySelector('#pdf-org-drop').classList.add('hidden');
      controls.classList.remove('hidden');
      renderPages();
      toast(`Loaded ${pages.length} total page(s)`);
    }
  }

  bindDropzone(root.querySelector('#pdf-org-drop'), root.querySelector('#pdf-org-file'), loadPdfFiles);
  root.querySelector('#pdf-org-add').addEventListener('click', () => root.querySelector('#pdf-org-file').click());
  root.querySelector('#pdf-zoom-close').addEventListener('click', () => zoomModal.classList.add('hidden'));

  root.querySelectorAll('[data-sel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.sel;
      pages.forEach((p, idx) => {
        if (mode === 'all') p.selected = true;
        else if (mode === 'none') p.selected = false;
        else if (mode === 'odd') p.selected = idx % 2 === 0;
        else if (mode === 'even') p.selected = idx % 2 === 1;
      });
      renderPages();
    });
  });

  root.querySelector('#pdf-org-apply-range').addEventListener('click', () => {
    const rangeStr = root.querySelector('#pdf-org-range').value.trim();
    if (!rangeStr) return;
    const idxs = new Set();
    rangeStr.split(',').forEach((part) => {
      const [a, b] = part.trim().split('-').map(Number);
      if (a && b) for (let k = Math.min(a, b); k <= Math.max(a, b); k++) idxs.add(k - 1);
      else if (a) idxs.add(a - 1);
    });
    pages.forEach((p, idx) => { p.selected = idxs.has(idx); });
    renderPages();
  });

  rotSelBtn.addEventListener('click', () => {
    pages.forEach((p) => { if (p.selected) p.rot = (p.rot + 90) % 360; });
    renderPages();
  });

  delSelBtn.addEventListener('click', () => {
    pages = pages.filter((p) => !p.selected);
    renderPages();
  });

  async function exportList(list, filename) {
    if (!list.length) return;
    const { PDFDocument, degrees } = await getPdfLib();
    const out = await PDFDocument.create();
    for (const item of list) {
      const [copied] = await out.copyPages(libDocs[item.fileIdx], [item.pageIdx]);
      if (item.rot) copied.setRotation(degrees((copied.getRotation().angle + item.rot) % 360));
      out.addPage(copied);
    }
    downloadBlob(new Blob([await out.save()], { type: 'application/pdf' }), filename);
    toast(`Exported ${list.length} page(s)`);
  }

  root.querySelector('#pdf-org-export').addEventListener('click', () => exportList(pages, 'organized.pdf'));
  exportSelBtn.addEventListener('click', () => exportList(pages.filter((p) => p.selected), 'extracted-pages.pdf'));
}

/* ------------------------------------------------------------------
 * 2. PDF Watermark, Page Numbers & Flatten (Distortion-Free Preview)
 * ------------------------------------------------------------------ */
export async function renderPdfWatermark(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div id="wm-drop" class="dropzone rounded-2xl p-6 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop a PDF file here or click to preview & stamp</p>
        <input id="wm-file" type="file" accept="application/pdf" class="hidden">
      </div>

      <div id="wm-work" class="hidden grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div class="space-y-3">
          <div id="wm-file-info" class="p-3 rounded-xl bg-slate-100 dark:bg-slate-900 text-xs font-mono flex items-center justify-between gap-2">
            <span id="wm-file-label" class="truncate"></span>
            <button id="wm-change" class="text-blue-600 dark:text-blue-400 shrink-0 hover:underline">Change</button>
          </div>
          <div>
            <label class="block text-xs text-slate-500 mb-1">Watermark Text</label>
            <input id="wm-text" type="text" value="CONFIDENTIAL" class="${INPUT_CLS}">
            <div class="flex flex-wrap gap-1.5 mt-1.5">
              <button type="button" data-wm-preset="CONFIDENTIAL" class="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-mono hover:bg-blue-600 hover:text-white transition-colors">CONFIDENTIAL</button>
              <button type="button" data-wm-preset="DRAFT" class="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-mono hover:bg-blue-600 hover:text-white transition-colors">DRAFT</button>
              <button type="button" data-wm-preset="COPY" class="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-mono hover:bg-blue-600 hover:text-white transition-colors">COPY</button>
              <button type="button" data-wm-preset="INTERNAL" class="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-mono hover:bg-blue-600 hover:text-white transition-colors">INTERNAL</button>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs text-slate-500 mb-1">Position</label>
              <select id="wm-pos" class="${INPUT_CLS} !py-2 text-xs">
                <option value="diagonal">Center Diagonal</option>
                <option value="tiled">Tiled Grid (3×3)</option>
                <option value="header">Top Header</option>
                <option value="footer">Bottom Footer</option>
              </select>
            </div>
            <div>
              <label class="block text-xs text-slate-500 mb-1">Color</label>
              <input id="wm-color" type="color" value="#64748b" class="w-full h-9 rounded-xl cursor-pointer border border-slate-200 dark:border-slate-800">
            </div>
          </div>
          <label class="block text-xs text-slate-500">Font Size: <span id="wm-size-val">48</span>px
            <input id="wm-size" type="range" min="14" max="110" step="2" value="48" class="w-full mt-1">
          </label>
          <label class="block text-xs text-slate-500">Opacity: <span id="wm-op-val">0.28</span>
            <input id="wm-op" type="range" min="0.08" max="0.85" step="0.04" value="0.28" class="w-full mt-1">
          </label>
          <label class="flex items-center gap-2 text-xs px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
            <input id="wm-skip1" type="checkbox"> Skip Page 1 (Cover Page)
          </label>
          <label class="flex items-center gap-2 text-xs px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
            <input id="wm-nums" type="checkbox" checked> Add Page Numbers (1 / N)
          </label>
          <label class="flex items-center gap-2 text-xs px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
            <input id="wm-flat" type="checkbox" checked> Flatten Form Fields
          </label>
          <button id="wm-run" class="${BTN_PRIMARY} w-full">Apply & Download PDF</button>
        </div>

        <div class="lg:col-span-2 space-y-2">
          <div class="flex items-center justify-between text-xs font-mono">
            <span class="text-slate-500">Live Preview (Exact Aspect Ratio)</span>
            <div class="flex items-center gap-2">
              <button id="wm-prev" class="${BTN_SECONDARY} !py-1 !px-2.5 !text-xs">Prev</button>
              <span id="wm-pnum">Page 1</span>
              <button id="wm-next" class="${BTN_SECONDARY} !py-1 !px-2.5 !text-xs">Next</button>
            </div>
          </div>
          <div class="p-4 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-auto max-h-[580px] text-center">
            <canvas id="wm-canvas" class="inline-block shadow-lg bg-white rounded"></canvas>
          </div>
        </div>
      </div>
    </div>
  `;

  let fileBuf = null, jsDoc = null, curPage = 1, baseImg = null, fileName = 'watermarked.pdf';
  let pagePtW = 595, pagePtH = 842;
  const PREVIEW_SCALE = 1.4;
  const canvas = root.querySelector('#wm-canvas');
  const ctx = canvas.getContext('2d');

  const hexToRgb01 = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  };

  function drawPreviewOverlay() {
    if (!baseImg) return;
    ctx.putImageData(baseImg, 0, 0);
    const skip1 = root.querySelector('#wm-skip1').checked;
    const text = (skip1 && curPage === 1) ? '' : root.querySelector('#wm-text').value.trim();
    const pos = root.querySelector('#wm-pos').value;
    const color = root.querySelector('#wm-color').value;
    const fontSize = Number(root.querySelector('#wm-size').value) * PREVIEW_SCALE;
    const opacity = Number(root.querySelector('#wm-op').value);
    const addNums = root.querySelector('#wm-nums').checked;

    if (text) {
      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.fillStyle = color;
      ctx.font = `bold ${fontSize}px Helvetica, Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (pos === 'diagonal') {
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(-35 * Math.PI / 180);
        ctx.fillText(text, 0, 0);
      } else if (pos === 'tiled') {
        for (let r = 0.2; r <= 0.85; r += 0.3) {
          for (let c = 0.2; c <= 0.85; c += 0.3) {
            ctx.save();
            ctx.translate(canvas.width * c, canvas.height * r);
            ctx.rotate(-35 * Math.PI / 180);
            ctx.fillText(text, 0, 0);
            ctx.restore();
          }
        }
      } else if (pos === 'header') {
        ctx.fillText(text, canvas.width / 2, 28 * PREVIEW_SCALE);
      } else {
        ctx.fillText(text, canvas.width / 2, canvas.height - 34 * PREVIEW_SCALE);
      }
      ctx.restore();
    }
    if (addNums) {
      ctx.save();
      ctx.fillStyle = '#475569';
      ctx.font = `bold ${10 * PREVIEW_SCALE}px Helvetica, Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(`${curPage} / ${jsDoc.numPages}`, canvas.width / 2, canvas.height - 16 * PREVIEW_SCALE);
      ctx.restore();
    }
  }

  async function loadPage(num) {
    curPage = num;
    root.querySelector('#wm-pnum').textContent = `Page ${num} / ${jsDoc.numPages}`;
    const page = await jsDoc.getPage(num);
    const baseVp = page.getViewport({ scale: 1 });
    pagePtW = baseVp.width; pagePtH = baseVp.height;
    const vp = page.getViewport({ scale: PREVIEW_SCALE });
    canvas.width = vp.width;
    canvas.height = vp.height;
    canvas.style.width = '100%';
    canvas.style.maxWidth = `${Math.round(520 * (vp.width / vp.height))}px`;
    canvas.style.height = 'auto';
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    baseImg = ctx.getImageData(0, 0, canvas.width, canvas.height);
    drawPreviewOverlay();
  }

  bindDropzone(root.querySelector('#wm-drop'), root.querySelector('#wm-file'), async ([file]) => {
    if (!file) return;
    fileBuf = await file.arrayBuffer();
    fileName = file.name.replace(/\.pdf$/i, '') + '_stamped.pdf';
    const pdfjs = await getPdfJs();
    jsDoc = await pdfjs.getDocument({ data: fileBuf.slice(0) }).promise;
    root.querySelector('#wm-file-label').textContent = `${file.name} • ${jsDoc.numPages} pages • ${formatBytes(file.size)}`;
    root.querySelector('#wm-drop').classList.add('hidden');
    root.querySelector('#wm-work').classList.remove('hidden');
    await loadPage(1);
  });

  root.querySelector('#wm-change').addEventListener('click', () => root.querySelector('#wm-file').click());
  root.querySelectorAll('[data-wm-preset]').forEach((b) => {
    b.addEventListener('click', () => {
      root.querySelector('#wm-text').value = b.dataset.wmPreset;
      drawPreviewOverlay();
    });
  });
  ['#wm-text', '#wm-pos', '#wm-color', '#wm-nums', '#wm-skip1'].forEach((s) => {
    root.querySelector(s).addEventListener('input', drawPreviewOverlay);
    root.querySelector(s).addEventListener('change', drawPreviewOverlay);
  });
  root.querySelector('#wm-size').addEventListener('input', (e) => {
    root.querySelector('#wm-size-val').textContent = e.target.value;
    drawPreviewOverlay();
  });
  root.querySelector('#wm-op').addEventListener('input', (e) => {
    root.querySelector('#wm-op-val').textContent = e.target.value;
    drawPreviewOverlay();
  });
  root.querySelector('#wm-prev').addEventListener('click', () => curPage > 1 && loadPage(curPage - 1));
  root.querySelector('#wm-next').addEventListener('click', () => jsDoc && curPage < jsDoc.numPages && loadPage(curPage + 1));

  root.querySelector('#wm-run').addEventListener('click', async () => {
    const { PDFDocument, rgb, degrees, StandardFonts } = await getPdfLib();
    const doc = await PDFDocument.load(fileBuf);
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const wmText = root.querySelector('#wm-text').value.trim();
    const pos = root.querySelector('#wm-pos').value;
    const [r, g, b] = hexToRgb01(root.querySelector('#wm-color').value);
    const size = Number(root.querySelector('#wm-size').value);
    const opacity = Number(root.querySelector('#wm-op').value);
    const addNums = root.querySelector('#wm-nums').checked;
    const skip1 = root.querySelector('#wm-skip1').checked;
    const flatten = root.querySelector('#wm-flat').checked;
    if (flatten) try { doc.getForm().flatten(); } catch {}

    const total = doc.getPageCount();
    doc.getPages().forEach((page, i) => {
      const { width, height } = page.getSize();
      if (wmText && !(skip1 && i === 0)) {
        const textW = font.widthOfTextAtSize(wmText, size);
        const drawCentered = (cx, cy, rotDeg) => {
          const rad = (rotDeg * Math.PI) / 180;
          page.drawText(wmText, {
            x: cx - (textW / 2) * Math.cos(rad),
            y: cy - (textW / 2) * Math.sin(rad),
            size, font, color: rgb(r, g, b), opacity, rotate: degrees(rotDeg)
          });
        };
        if (pos === 'diagonal') drawCentered(width / 2, height / 2, 35);
        else if (pos === 'tiled') {
          for (let ry = 0.2; ry <= 0.85; ry += 0.3) {
            for (let cx = 0.2; cx <= 0.85; cx += 0.3) drawCentered(width * cx, height * ry, 35);
          }
        } else if (pos === 'header') drawCentered(width / 2, height - 32, 0);
        else drawCentered(width / 2, 34, 0);
      }
      if (addNums) {
        const numText = `${i + 1} / ${total}`;
        const nw = font.widthOfTextAtSize(numText, 10);
        page.drawText(numText, { x: (width - nw) / 2, y: 14, size: 10, font, color: rgb(0.3, 0.35, 0.42) });
      }
    });
    downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), fileName);
    toast('PDF stamped & downloaded');
  });
}

/* ------------------------------------------------------------------
 * 3. Images <-> PDF Converter
 * ------------------------------------------------------------------ */
export async function renderPdfImages(root) {
  root.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div class="space-y-3 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
        <h3 class="font-bold text-sm uppercase tracking-wider text-slate-500">Images → PDF</h3>
        <div id="i2p-drop" class="dropzone rounded-2xl p-6 text-center cursor-pointer">
          <p class="text-sm font-medium">Drop JPG/PNG images to preview & combine into PDF</p>
          <input id="i2p-file" type="file" accept="image/png,image/jpeg" multiple class="hidden">
        </div>
        <div id="i2p-thumbs" class="grid grid-cols-4 gap-2"></div>
        <button id="i2p-build" class="${BTN_PRIMARY} hidden w-full">Create PDF</button>
      </div>
      <div class="space-y-3 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
        <h3 class="font-bold text-sm uppercase tracking-wider text-slate-500">PDF → PNG Images (.zip)</h3>
        <div id="p2i-drop" class="dropzone rounded-2xl p-6 text-center cursor-pointer">
          <p class="text-sm font-medium">Drop a PDF to render every page as high-res PNG</p>
          <input id="p2i-file" type="file" accept="application/pdf" class="hidden">
        </div>
        <div id="p2i-bar-wrap" class="hidden w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div id="p2i-bar" class="h-full bg-blue-600 transition-all" style="width:0%"></div>
        </div>
        <div id="p2i-status" class="text-xs font-mono text-slate-500"></div>
      </div>
    </div>
  `;

  let imgFiles = [];
  const thumbs = root.querySelector('#i2p-thumbs');
  const buildBtn = root.querySelector('#i2p-build');

  bindDropzone(root.querySelector('#i2p-drop'), root.querySelector('#i2p-file'), (files) => {
    imgFiles = [...imgFiles, ...files.filter((f) => f.type === 'image/png' || f.type === 'image/jpeg')];
    thumbs.innerHTML = imgFiles.map((f) => `<img src="${URL.createObjectURL(f)}" class="w-full h-16 object-cover rounded-lg border border-slate-200 dark:border-slate-700">`).join('');
    buildBtn.classList.toggle('hidden', imgFiles.length === 0);
  });

  buildBtn.addEventListener('click', async () => {
    const { PDFDocument } = await getPdfLib();
    const doc = await PDFDocument.create();
    for (const f of imgFiles) {
      const buf = await f.arrayBuffer();
      const img = f.type === 'image/png' ? await doc.embedPng(buf) : await doc.embedJpg(buf);
      const page = doc.addPage([img.width, img.height]);
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    }
    downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), 'images.pdf');
    toast(`Created PDF from ${imgFiles.length} image(s)`);
  });

  const status = root.querySelector('#p2i-status');
  const barWrap = root.querySelector('#p2i-bar-wrap');
  const bar = root.querySelector('#p2i-bar');
  bindDropzone(root.querySelector('#p2i-drop'), root.querySelector('#p2i-file'), async ([file]) => {
    if (!file) return;
    barWrap.classList.remove('hidden');
    const pdfjs = await getPdfJs();
    const JSZip = await getJsZip();
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const zip = new JSZip();
    for (let i = 1; i <= pdf.numPages; i++) {
      bar.style.width = `${Math.round((i / pdf.numPages) * 100)}%`;
      status.textContent = `Rendering page ${i} / ${pdf.numPages}...`;
      const page = await pdf.getPage(i);
      const vp = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = vp.width; canvas.height = vp.height;
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
      zip.file(`page-${String(i).padStart(3, '0')}.png`, await new Promise((res) => canvas.toBlob(res, 'image/png')));
    }
    downloadBlob(await zip.generateAsync({ type: 'blob' }), `${file.name.replace(/\.pdf$/i, '')}-pages.zip`);
    status.textContent = `Done! Exported ${pdf.numPages} PNGs.`;
  });
}

/* ------------------------------------------------------------------
 * 4. Client-Side PDF Compressor (with Sample Preview & Progress Bar)
 * ------------------------------------------------------------------ */
export async function renderPdfCompress(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div id="pc-drop" class="dropzone rounded-2xl p-6 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop a PDF to preview quality & compress locally</p>
        <input id="pc-file" type="file" accept="application/pdf" class="hidden">
      </div>
      <div id="pc-work" class="hidden space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900">
          <span id="pc-info" class="text-xs font-mono"></span>
          <div class="flex flex-wrap items-center gap-3">
            <label class="text-xs font-medium">Quality: <span id="pc-q-val">0.65</span>
              <input id="pc-q" type="range" min="0.2" max="0.95" step="0.05" value="0.65" class="ml-1 align-middle">
            </label>
            <select id="pc-scale" class="${INPUT_CLS} !w-auto !py-1.5 text-xs">
              <option value="1">72 DPI</option>
              <option value="1.5" selected>108 DPI</option>
              <option value="2">144 DPI</option>
            </select>
            <button id="pc-run" class="${BTN_PRIMARY} !py-1.5 !px-4 !text-xs">Compress All Pages</button>
          </div>
        </div>
        <div id="pc-bar-wrap" class="hidden w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div id="pc-bar" class="h-full bg-blue-600 transition-all" style="width:0%"></div>
        </div>
        <div id="pc-status" class="text-xs font-mono text-slate-500"></div>
        <div class="flex justify-center p-3 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <img id="pc-preview" class="max-h-96 rounded shadow bg-white" alt="Sample Page 1 Preview">
        </div>
      </div>
    </div>
  `;

  let currentFile = null;
  let pdf = null;
  const qEl = root.querySelector('#pc-q');
  const scaleEl = root.querySelector('#pc-scale');
  const status = root.querySelector('#pc-status');
  const preview = root.querySelector('#pc-preview');

  async function renderSample() {
    if (!pdf) return;
    const page = await pdf.getPage(1);
    const vp = page.getViewport({ scale: Number(scaleEl.value) });
    const c = document.createElement('canvas');
    c.width = vp.width; c.height = vp.height;
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', Number(qEl.value)));
    preview.src = URL.createObjectURL(blob);
    status.textContent = `Page 1 sample size: ${formatBytes(blob.size)} (~${formatBytes(blob.size * pdf.numPages)} est. total)`;
  }

  qEl.addEventListener('input', () => { root.querySelector('#pc-q-val').textContent = qEl.value; renderSample(); });
  scaleEl.addEventListener('change', renderSample);

  bindDropzone(root.querySelector('#pc-drop'), root.querySelector('#pc-file'), async ([file]) => {
    if (!file) return;
    currentFile = file;
    const pdfjs = await getPdfJs();
    pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    root.querySelector('#pc-info').textContent = `${file.name} • ${pdf.numPages} pages • ${formatBytes(file.size)}`;
    root.querySelector('#pc-work').classList.remove('hidden');
    await renderSample();
  });

  root.querySelector('#pc-run').addEventListener('click', async () => {
    if (!pdf) return;
    const { PDFDocument } = await getPdfLib();
    const out = await PDFDocument.create();
    const barWrap = root.querySelector('#pc-bar-wrap');
    const bar = root.querySelector('#pc-bar');
    barWrap.classList.remove('hidden');

    for (let i = 1; i <= pdf.numPages; i++) {
      bar.style.width = `${Math.round((i / pdf.numPages) * 100)}%`;
      status.textContent = `Compressing page ${i} / ${pdf.numPages}...`;
      const page = await pdf.getPage(i);
      const vp = page.getViewport({ scale: Number(scaleEl.value) });
      const canvas = document.createElement('canvas');
      canvas.width = vp.width; canvas.height = vp.height;
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
      const jpgBlob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', Number(qEl.value)));
      const img = await out.embedJpg(await jpgBlob.arrayBuffer());
      out.addPage([vp.width, vp.height]).drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
    }
    const bytes = await out.save();
    status.textContent = `Done: ${formatBytes(currentFile.size)} → ${formatBytes(bytes.byteLength)}`;
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), currentFile.name.replace(/\.pdf$/i, '_compressed.pdf'));
  });
}

/* ------------------------------------------------------------------
 * 5. True PDF Redactor
 * ------------------------------------------------------------------ */
export async function renderPdfRedact(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div id="rd-drop" class="dropzone rounded-2xl p-6 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop a PDF to redact sensitive regions permanently</p>
        <input id="rd-file" type="file" accept="application/pdf" class="hidden">
      </div>
      <div id="rd-workspace" class="hidden space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <button id="rd-prev" class="${BTN_SECONDARY} !py-1.5 !px-3">Prev</button>
            <input id="rd-jump" type="number" min="1" value="1" class="${INPUT_CLS} !w-20 !py-1 text-center font-mono text-xs">
            <span id="rd-total" class="text-xs font-mono text-slate-500">/ 1</span>
            <button id="rd-next" class="${BTN_SECONDARY} !py-1.5 !px-3">Next</button>
            <button id="rd-clear" class="${BTN_SECONDARY} !py-1.5 !px-3">Clear Page Boxes</button>
          </div>
          <button id="rd-export" class="${BTN_PRIMARY}">Burn Redactions & Export PDF</button>
        </div>
        <p class="text-xs text-slate-500">Click and drag on the page below to draw permanent black redaction boxes.</p>
        <div class="overflow-auto border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-100 dark:bg-slate-950 p-2 text-center">
          <canvas id="rd-canvas" class="inline-block max-w-full w-auto h-auto cursor-crosshair shadow-md bg-white"></canvas>
        </div>
      </div>
    </div>
  `;

  let pdf = null, currentPage = 1, baseImg = null, dragging = false, startX = 0, startY = 0;
  const boxesByPage = new Map();
  const canvas = root.querySelector('#rd-canvas');
  const ctx = canvas.getContext('2d');
  const jumpEl = root.querySelector('#rd-jump');

  function redraw(previewRect = null) {
    if (!baseImg) return;
    ctx.putImageData(baseImg, 0, 0);
    ctx.fillStyle = '#000000';
    for (const r of (boxesByPage.get(currentPage) || [])) ctx.fillRect(r.x, r.y, r.w, r.h);
    if (previewRect) {
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(previewRect.x, previewRect.y, previewRect.w, previewRect.h);
    }
  }

  async function loadPage(num) {
    currentPage = Math.max(1, Math.min(pdf.numPages, num));
    jumpEl.value = currentPage;
    root.querySelector('#rd-total').textContent = `/ ${pdf.numPages}`;
    const page = await pdf.getPage(currentPage);
    const vp = page.getViewport({ scale: 1.5 });
    canvas.width = vp.width; canvas.height = vp.height;
    canvas.style.aspectRatio = `${vp.width} / ${vp.height}`;
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    baseImg = ctx.getImageData(0, 0, canvas.width, canvas.height);
    redraw();
  }

  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    startX = (e.clientX - rect.left) * (canvas.width / rect.width);
    startY = (e.clientY - rect.top) * (canvas.height / rect.height);
    dragging = true;
  });
  canvas.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const rect = canvas.getBoundingClientRect();
    const curX = (e.clientX - rect.left) * (canvas.width / rect.width);
    const curY = (e.clientY - rect.top) * (canvas.height / rect.height);
    redraw({ x: Math.min(startX, curX), y: Math.min(startY, curY), w: Math.abs(curX - startX), h: Math.abs(curY - startY) });
  });
  canvas.addEventListener('mouseup', (e) => {
    if (!dragging) return;
    dragging = false;
    const rect = canvas.getBoundingClientRect();
    const curX = (e.clientX - rect.left) * (canvas.width / rect.width);
    const curY = (e.clientY - rect.top) * (canvas.height / rect.height);
    const box = { x: Math.min(startX, curX), y: Math.min(startY, curY), w: Math.abs(curX - startX), h: Math.abs(curY - startY) };
    if (box.w > 4 && box.h > 4) {
      if (!boxesByPage.has(currentPage)) boxesByPage.set(currentPage, []);
      boxesByPage.get(currentPage).push(box);
    }
    redraw();
  });

  bindDropzone(root.querySelector('#rd-drop'), root.querySelector('#rd-file'), async ([file]) => {
    if (!file) return;
    const pdfjs = await getPdfJs();
    pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    boxesByPage.clear();
    root.querySelector('#rd-workspace').classList.remove('hidden');
    await loadPage(1);
  });

  root.querySelector('#rd-prev').addEventListener('click', () => currentPage > 1 && loadPage(currentPage - 1));
  root.querySelector('#rd-next').addEventListener('click', () => pdf && currentPage < pdf.numPages && loadPage(currentPage + 1));
  jumpEl.addEventListener('change', () => pdf && loadPage(Number(jumpEl.value) || 1));
  root.querySelector('#rd-clear').addEventListener('click', () => { boxesByPage.delete(currentPage); redraw(); });

  root.querySelector('#rd-export').addEventListener('click', async () => {
    if (!pdf) return;
    const { PDFDocument } = await getPdfLib();
    const out = await PDFDocument.create();
    const off = document.createElement('canvas');
    const octx = off.getContext('2d');
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const vp = page.getViewport({ scale: 1.5 });
      off.width = vp.width; off.height = vp.height;
      await page.render({ canvasContext: octx, viewport: vp }).promise;
      octx.fillStyle = '#000000';
      for (const r of (boxesByPage.get(i) || [])) octx.fillRect(r.x, r.y, r.w, r.h);
      const pngBlob = await new Promise((res) => off.toBlob(res, 'image/png'));
      const img = await out.embedPng(await pngBlob.arrayBuffer());
      out.addPage([vp.width, vp.height]).drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
    }
    downloadBlob(new Blob([await out.save()], { type: 'application/pdf' }), 'redacted.pdf');
    toast('Redacted PDF exported');
  });
}

/* ------------------------------------------------------------------
 * 6. Browser OCR (Bangla + English via Tesseract.js)
 * ------------------------------------------------------------------ */
export async function renderOcrTool(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center gap-3">
        <label class="text-xs font-semibold">Language:</label>
        <select id="ocr-lang" class="${INPUT_CLS} !w-auto">
          <option value="eng">English (eng)</option>
          <option value="ben">Bangla (ben)</option>
          <option value="ben+eng" selected>Bangla + English (ben+eng)</option>
        </select>
      </div>
      <div id="ocr-drop" class="dropzone rounded-2xl p-6 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop an Image or Scanned PDF to extract text locally</p>
        <input id="ocr-file" type="file" accept="image/*,application/pdf" class="hidden">
      </div>
      <div id="ocr-status" class="text-xs font-mono text-blue-600 dark:text-blue-400"></div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 flex items-center justify-center min-h-[240px]">
          <img id="ocr-preview" class="hidden max-h-80 rounded shadow" alt="Document preview">
          <span id="ocr-placeholder" class="text-xs text-slate-400">Document preview appears here</span>
        </div>
        <textarea id="ocr-out" rows="12" class="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none" placeholder="Extracted text will appear here..."></textarea>
      </div>
      <div class="flex gap-2">
        <button id="ocr-copy" class="${BTN_PRIMARY}">Copy Text</button>
        <button id="ocr-dl" class="${BTN_SECONDARY}">Download .txt</button>
      </div>
    </div>
  `;

  const status = root.querySelector('#ocr-status');
  const out = root.querySelector('#ocr-out');
  const prevImg = root.querySelector('#ocr-preview');
  const placeholder = root.querySelector('#ocr-placeholder');

  bindDropzone(root.querySelector('#ocr-drop'), root.querySelector('#ocr-file'), async ([file]) => {
    if (!file) return;
    status.textContent = 'Loading Tesseract.js Wasm engine...';
    await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
    const worker = await window.Tesseract.createWorker(root.querySelector('#ocr-lang').value, 1, {
      logger: (m) => { if (m.status) status.textContent = `${m.status} ${m.progress ? Math.round(m.progress * 100) + '%' : ''}`; }
    });

    let fullText = '';
    if (file.type === 'application/pdf') {
      const pdfjs = await getPdfJs();
      const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      for (let i = 1; i <= pdf.numPages; i++) {
        status.textContent = `OCR on PDF page ${i} / ${pdf.numPages}...`;
        const page = await pdf.getPage(i);
        const vp = page.getViewport({ scale: 2 });
        const c = document.createElement('canvas');
        c.width = vp.width; c.height = vp.height;
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        if (i === 1) {
          prevImg.src = c.toDataURL();
          prevImg.classList.remove('hidden');
          placeholder.classList.add('hidden');
        }
        const { data: { text } } = await worker.recognize(c);
        fullText += `--- Page ${i} ---\n${text}\n\n`;
      }
    } else {
      prevImg.src = URL.createObjectURL(file);
      prevImg.classList.remove('hidden');
      placeholder.classList.add('hidden');
      const { data: { text } } = await worker.recognize(file);
      fullText = text;
    }
    await worker.terminate();
    out.value = fullText.trim();
    status.textContent = 'OCR complete!';
  });

  root.querySelector('#ocr-copy').addEventListener('click', async () => {
    await navigator.clipboard.writeText(out.value);
    toast('Copied OCR text');
  });
  root.querySelector('#ocr-dl').addEventListener('click', () => {
    downloadBlob(new Blob([out.value], { type: 'text/plain;charset=utf-8' }), 'ocr-output.txt');
  });
}
