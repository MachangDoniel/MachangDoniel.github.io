import { BTN_PRIMARY, BTN_SECONDARY, INPUT_CLS, bindDropzone, downloadBlob, escapeHtml, formatBytes, toast } from '../utils.js';

async function getJsZip() {
  return (await import('https://esm.sh/jszip@3.10.1')).default;
}

/* ------------------------------------------------------------------
 * 1. Bulk Resize, Crop & Rotate/Flip
 * ------------------------------------------------------------------ */
export function renderImageEditor(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div id="ie-drop" class="dropzone rounded-2xl p-6 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop one or more images to resize, crop, rotate or flip</p>
        <input id="ie-file" type="file" accept="image/*" multiple class="hidden">
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label class="block text-xs text-slate-500 mb-1">Aspect Preset (Crop)</label>
          <select id="ie-aspect" class="${INPUT_CLS}">
            <option value="free">Original / No Crop</option>
            <option value="0.777">Passport (35:45)</option>
            <option value="0.8">NID / Portrait (4:5)</option>
            <option value="1">Square (1:1)</option>
            <option value="1.777">Widescreen (16:9)</option>
          </select>
        </div>
        <div>
          <label class="block text-xs text-slate-500 mb-1">Max Width (px, optional)</label>
          <input id="ie-width" type="number" placeholder="Auto" class="${INPUT_CLS}">
        </div>
        <div>
          <label class="block text-xs text-slate-500 mb-1">Rotate</label>
          <select id="ie-rot" class="${INPUT_CLS}">
            <option value="0">0°</option>
            <option value="90">90° CW</option>
            <option value="180">180°</option>
            <option value="270">270° CW</option>
          </select>
        </div>
        <div class="flex items-end gap-2">
          <label class="flex items-center gap-2 text-xs px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 w-full">
            <input id="ie-flip" type="checkbox"> Flip Horizontal
          </label>
        </div>
      </div>
      <button id="ie-run" disabled class="${BTN_PRIMARY}">Process & Download</button>
      <div id="ie-info" class="text-xs font-mono text-slate-500"></div>
      <div id="ie-prev-wrap" class="hidden p-3 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center space-y-2">
        <span class="block text-[11px] font-mono text-slate-500">Live Preview (First Image)</span>
        <canvas id="ie-preview" class="inline-block max-w-full max-h-72 w-auto h-auto rounded-lg shadow bg-white"></canvas>
      </div>
    </div>
  `;

  let files = [];
  let firstBmp = null;
  const runBtn = root.querySelector('#ie-run');
  const info = root.querySelector('#ie-info');
  const prevWrap = root.querySelector('#ie-prev-wrap');
  const prevCanvas = root.querySelector('#ie-preview');

  async function renderBitmapWithSettings(bmp) {
    const aspect = root.querySelector('#ie-aspect').value;
    const maxW = Number(root.querySelector('#ie-width').value) || 0;
    const rot = Number(root.querySelector('#ie-rot').value);
    const flip = root.querySelector('#ie-flip').checked;

    let sx = 0, sy = 0, sw = bmp.width, sh = bmp.height;
    if (aspect !== 'free') {
      const target = Number(aspect);
      const cur = sw / sh;
      if (cur > target) {
        sw = Math.round(sh * target);
        sx = Math.round((bmp.width - sw) / 2);
      } else {
        sh = Math.round(sw / target);
        sy = Math.round((bmp.height - sh) / 2);
      }
    }
    let dw = sw, dh = sh;
    if (maxW > 0 && dw > maxW) {
      dh = Math.round(dh * (maxW / dw));
      dw = maxW;
    }
    const canvas = document.createElement('canvas');
    const swap = rot === 90 || rot === 270;
    canvas.width = swap ? dh : dw;
    canvas.height = swap ? dw : dh;
    const ctx = canvas.getContext('2d');
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rot * Math.PI) / 180);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(bmp, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
    return canvas;
  }

  async function updatePreview() {
    if (!firstBmp) return;
    const out = await renderBitmapWithSettings(firstBmp);
    prevCanvas.width = out.width;
    prevCanvas.height = out.height;
    prevCanvas.getContext('2d').drawImage(out, 0, 0);
    prevWrap.classList.remove('hidden');
    info.textContent = `${files.length} image(s) queued • Output: ${out.width} × ${out.height}px`;
  }

  ['#ie-aspect', '#ie-width', '#ie-rot', '#ie-flip'].forEach((sel) => {
    root.querySelector(sel).addEventListener('input', updatePreview);
    root.querySelector(sel).addEventListener('change', updatePreview);
  });

  bindDropzone(root.querySelector('#ie-drop'), root.querySelector('#ie-file'), async (list) => {
    files = list.filter((f) => f.type.startsWith('image/'));
    runBtn.disabled = !files.length;
    if (files.length) {
      firstBmp = await createImageBitmap(files[0]);
      await updatePreview();
    }
  });

  runBtn.addEventListener('click', async () => {
    const zip = files.length > 1 ? new (await getJsZip())() : null;
    for (const f of files) {
      const bmp = await createImageBitmap(f);
      const canvas = await renderBitmapWithSettings(bmp);
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
      const outName = f.name.replace(/\.[^.]+$/, '') + '_edited.png';
      if (zip) zip.file(outName, blob);
      else downloadBlob(blob, outName);
    }

    if (zip) {
      downloadBlob(await zip.generateAsync({ type: 'blob' }), 'edited-images.zip');
    }
    toast(`Processed ${files.length} image(s)`);
  });
}

/* ------------------------------------------------------------------
 * 2. Squoosh-Style Format Converter & Smart Compressor
 * ------------------------------------------------------------------ */
export function renderImageConvert(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div id="ic-drop" class="dropzone rounded-2xl p-6 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop PNG, JPG, WebP, or SVG files for Squoosh-style live comparison & compression</p>
        <input id="ic-file" type="file" accept="image/*" multiple class="hidden">
      </div>

      <div id="ic-work" class="hidden space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div class="flex flex-wrap items-center gap-3">
            <select id="ic-fmt" class="${INPUT_CLS} !w-auto !py-1.5 text-xs font-semibold">
              <option value="image/webp">WebP</option>
              <option value="image/jpeg">JPEG</option>
              <option value="image/png">PNG</option>
              <option value="image/avif">AVIF</option>
            </select>
            <label class="text-xs font-mono flex items-center gap-2">
              Quality: <span id="ic-q-val" class="font-bold text-blue-600 dark:text-blue-400">82%</span>
              <input id="ic-q" type="range" min="0.1" max="1" step="0.02" value="0.82">
            </label>
          </div>
          <div class="flex items-center gap-3">
            <span id="ic-savings" class="text-xs font-mono px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold"></span>
            <button id="ic-dl" class="${BTN_PRIMARY} !py-1.5 !px-4 !text-xs">Download</button>
          </div>
        </div>

        <!-- Squoosh Split Before/After Slider -->
        <div id="ic-stage" class="relative w-full max-w-3xl mx-auto rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 select-none touch-none cursor-ew-resize">
          <img id="ic-after" class="block w-full h-auto max-h-[420px] object-contain mx-auto pointer-events-none" alt="Compressed">
          <img id="ic-before" class="absolute inset-0 w-full h-full object-contain mx-auto pointer-events-none" style="clip-path: inset(0 50% 0 0)" alt="Original">
          <div id="ic-divider" class="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.8)] pointer-events-none" style="left:50%">
            <div class="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center text-xs font-bold">⇄</div>
          </div>
          <span class="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-mono pointer-events-none">ORIGINAL</span>
          <span class="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-blue-600/90 text-white text-[10px] font-mono pointer-events-none">COMPRESSED</span>
        </div>

        <div id="ic-log" class="space-y-1 text-xs font-mono"></div>
      </div>
    </div>
  `;

  let files = [];
  let firstBmp = null;
  let lastBlob = null;
  const qEl = root.querySelector('#ic-q');
  const qVal = root.querySelector('#ic-q-val');
  const fmtEl = root.querySelector('#ic-fmt');
  const stage = root.querySelector('#ic-stage');
  const beforeImg = root.querySelector('#ic-before');
  const afterImg = root.querySelector('#ic-after');
  const divider = root.querySelector('#ic-divider');
  const savingsEl = root.querySelector('#ic-savings');
  const log = root.querySelector('#ic-log');

  let dragging = false;
  const setSplit = (clientX) => {
    const rect = stage.getBoundingClientRect();
    const pct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    beforeImg.style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
    divider.style.left = `${pct}%`;
  };
  stage.addEventListener('pointerdown', (e) => { dragging = true; stage.setPointerCapture(e.pointerId); setSplit(e.clientX); });
  stage.addEventListener('pointermove', (e) => { if (dragging) setSplit(e.clientX); });
  stage.addEventListener('pointerup', () => { dragging = false; });

  async function updatePreview() {
    if (!firstBmp || !files.length) return;
    const mime = fmtEl.value;
    const quality = Number(qEl.value);
    const c = document.createElement('canvas');
    c.width = firstBmp.width; c.height = firstBmp.height;
    c.getContext('2d').drawImage(firstBmp, 0, 0);
    lastBlob = await new Promise((res) => c.toBlob(res, mime, quality));
    if (!lastBlob) {
      savingsEl.textContent = `${mime.split('/')[1].toUpperCase()} unsupported`;
      return;
    }
    afterImg.src = URL.createObjectURL(lastBlob);
    const orig = files[0].size;
    const diff = Math.round(((orig - lastBlob.size) / orig) * 100);
    savingsEl.textContent = `${formatBytes(orig)} → ${formatBytes(lastBlob.size)} (${diff >= 0 ? '-' + diff : '+' + Math.abs(diff)}%)`;
  }

  qEl.addEventListener('input', () => { qVal.textContent = `${Math.round(Number(qEl.value) * 100)}%`; updatePreview(); });
  fmtEl.addEventListener('change', updatePreview);

  bindDropzone(root.querySelector('#ic-drop'), root.querySelector('#ic-file'), async (list) => {
    files = list.filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    beforeImg.src = URL.createObjectURL(files[0]);
    firstBmp = await createImageBitmap(files[0]);
    root.querySelector('#ic-work').classList.remove('hidden');
    await updatePreview();
  });

  root.querySelector('#ic-dl').addEventListener('click', async () => {
    if (!files.length) return;
    const mime = fmtEl.value;
    const ext = mime.split('/')[1];
    const quality = Number(qEl.value);
    if (files.length === 1 && lastBlob) {
      downloadBlob(lastBlob, files[0].name.replace(/\.[^.]+$/, '') + `.${ext}`);
      return;
    }
    const zip = new (await getJsZip())();
    log.innerHTML = '';
    for (const f of files) {
      const bmp = await createImageBitmap(f);
      const c = document.createElement('canvas');
      c.width = bmp.width; c.height = bmp.height;
      c.getContext('2d').drawImage(bmp, 0, 0);
      const blob = await new Promise((res) => c.toBlob(res, mime, quality));
      if (blob) {
        const outName = f.name.replace(/\.[^.]+$/, '') + `.${ext}`;
        zip.file(outName, blob);
        log.innerHTML += `<div class="text-emerald-600">${escapeHtml(f.name)} → ${escapeHtml(outName)} (${formatBytes(blob.size)})</div>`;
      }
    }
    downloadBlob(await zip.generateAsync({ type: 'blob' }), `converted-${ext}.zip`);
  });
}

/* ------------------------------------------------------------------
 * 3. AI Background Remover (Transformers.js)
 * ------------------------------------------------------------------ */
export function renderBgRemover(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div id="bg-drop" class="dropzone rounded-2xl p-8 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop a photo to remove its background locally (AI)</p>
        <p class="text-xs text-slate-500 mt-1">First run downloads the quantized segmentation model (~40 MB, cached in browser)</p>
        <input id="bg-file" type="file" accept="image/*" class="hidden">
      </div>
      <div id="bg-status" class="text-xs font-mono text-blue-600 dark:text-blue-400"></div>
      <div id="bg-preview" class="hidden space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 text-xs font-mono">
            <span class="text-slate-500">Backdrop:</span>
            <button data-bg="checker" class="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">Transparent</button>
            <button data-bg="#ffffff" class="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-900">White</button>
            <button data-bg="#0f172a" class="px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-900 text-white">Dark</button>
            <button data-bg="#2563eb" class="px-2.5 py-1 rounded-lg bg-blue-600 text-white">Blue</button>
            <input id="bg-custom-color" type="color" value="#10b981" class="w-7 h-7 rounded cursor-pointer" title="Custom Color">
          </div>
          <button id="bg-dl" class="${BTN_PRIMARY} hidden !py-1.5 !px-4 !text-xs">Download PNG</button>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <img id="bg-orig" class="rounded-xl border border-slate-200 dark:border-slate-800 max-w-full max-h-80 w-auto h-auto mx-auto object-contain" alt="Original">
          <canvas id="bg-out" class="rounded-xl border border-slate-200 dark:border-slate-800 max-w-full max-h-80 w-auto h-auto mx-auto" style="background: repeating-conic-gradient(#cbd5e1 0% 25%, transparent 0% 50%) 50% / 16px 16px"></canvas>
        </div>
      </div>
    </div>
  `;

  const status = root.querySelector('#bg-status');
  const preview = root.querySelector('#bg-preview');
  const origImg = root.querySelector('#bg-orig');
  const outCanvas = root.querySelector('#bg-out');
  const dlBtn = root.querySelector('#bg-dl');
  let segmenter = null;

  bindDropzone(root.querySelector('#bg-drop'), root.querySelector('#bg-file'), async ([file]) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    origImg.src = url;
    preview.classList.remove('hidden');
    dlBtn.classList.add('hidden');

    try {
      if (!segmenter) {
        status.textContent = 'Loading Transformers.js & Xenova/modnet model...';
        const { pipeline, env } = await import('https://esm.sh/@huggingface/transformers@3.1.2');
        env.allowLocalModels = false;
        const device = navigator.gpu ? 'webgpu' : 'wasm';
        const filesMap = new Map();
        let maxPct = 0;
        segmenter = await pipeline('image-segmentation', 'Xenova/modnet', {
          device,
          progress_callback: (p) => {
            if (p.status === 'progress' && p.file) {
              filesMap.set(p.file, { loaded: p.loaded || 0, total: p.total || 0 });
              let totalLoaded = 0, totalSize = 0;
              for (const f of filesMap.values()) { totalLoaded += f.loaded; totalSize += f.total; }
              const rawPct = totalSize > 0 ? Math.round((totalLoaded / totalSize) * 100) : Math.round(p.progress || 0);
              maxPct = Math.max(maxPct, rawPct);
              status.textContent = `Downloading model: ${maxPct}% (${p.file.split('/').pop()})`;
            }
          }
        });
      }
      status.textContent = 'Running local AI segmentation...';
      const output = await segmenter(url);
      const mask = output[0].mask;

      const bmp = await createImageBitmap(file);
      outCanvas.width = bmp.width;
      outCanvas.height = bmp.height;
      const ctx = outCanvas.getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      const imgData = ctx.getImageData(0, 0, bmp.width, bmp.height);

      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = mask.width; maskCanvas.height = mask.height;
      const mctx = maskCanvas.getContext('2d');
      const mData = mctx.createImageData(mask.width, mask.height);
      for (let i = 0; i < mask.data.length; i++) {
        const v = mask.data[i];
        mData.data[i * 4 + 3] = v;
      }
      mctx.putImageData(mData, 0, 0);

      const scaledMask = document.createElement('canvas');
      scaledMask.width = bmp.width; scaledMask.height = bmp.height;
      const smctx = scaledMask.getContext('2d');
      smctx.drawImage(maskCanvas, 0, 0, bmp.width, bmp.height);
      const sm = smctx.getImageData(0, 0, bmp.width, bmp.height).data;

      for (let i = 0; i < imgData.data.length; i += 4) {
        imgData.data[i + 3] = sm[i + 3];
      }
      ctx.putImageData(imgData, 0, 0);
      status.textContent = 'Background removed locally!';
      dlBtn.classList.remove('hidden');
    } catch (err) {
      status.textContent = `Error: ${err.message}`;
    }
  });

  dlBtn.addEventListener('click', () => {
    outCanvas.toBlob((blob) => blob && downloadBlob(blob, 'no-background.png'));
  });
  root.querySelectorAll('[data-bg]').forEach((b) => {
    b.addEventListener('click', () => {
      outCanvas.style.background = b.dataset.bg === 'checker'
        ? 'repeating-conic-gradient(#cbd5e1 0% 25%, transparent 0% 50%) 50% / 16px 16px'
        : b.dataset.bg;
    });
  });
  root.querySelector('#bg-custom-color').addEventListener('input', (e) => {
    outCanvas.style.background = e.target.value;
  });
}

/* ------------------------------------------------------------------
 * 4. EXIF Metadata Viewer & Stripper
 * ------------------------------------------------------------------ */
export function renderExifTool(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div id="ex-drop" class="dropzone rounded-2xl p-8 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop a photo to inspect & strip EXIF / GPS metadata</p>
        <input id="ex-file" type="file" accept="image/*" class="hidden">
      </div>
      <div id="ex-actions" class="hidden flex items-center justify-between gap-3">
        <span id="ex-summary" class="text-xs font-mono text-slate-500"></span>
        <button id="ex-strip" class="${BTN_PRIMARY}">Strip All Metadata & Download Clean Copy</button>
      </div>
      <pre id="ex-out" class="hidden p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 font-mono text-xs overflow-auto max-h-80"></pre>
    </div>
  `;

  let currentFile = null;
  const actions = root.querySelector('#ex-actions');
  const out = root.querySelector('#ex-out');

  bindDropzone(root.querySelector('#ex-drop'), root.querySelector('#ex-file'), async ([file]) => {
    if (!file) return;
    currentFile = file;
    const exifr = (await import('https://esm.sh/exifr@7.1.3')).default;
    const data = await exifr.parse(file, { gps: true }).catch(() => null);
    actions.classList.remove('hidden');
    out.classList.remove('hidden');
    root.querySelector('#ex-summary').textContent = `${file.name} (${formatBytes(file.size)})`;
    out.textContent = data ? JSON.stringify(data, null, 2) : 'No EXIF metadata found in this image.';
  });

  root.querySelector('#ex-strip').addEventListener('click', async () => {
    if (!currentFile) return;
    const bmp = await createImageBitmap(currentFile);
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    c.getContext('2d').drawImage(bmp, 0, 0);
    const mime = currentFile.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise((res) => c.toBlob(res, mime, 0.94));
    downloadBlob(blob, currentFile.name.replace(/(\.[^.]+)$/, '_clean$1'));
    toast('Clean image downloaded with zero metadata');
  });
}

/* ------------------------------------------------------------------
 * 5. Color Palette Extractor & App Icon / Favicon Pack Generator
 * ------------------------------------------------------------------ */
export function renderPaletteAndIcons(root) {
  root.innerHTML = `
    <div class="space-y-5">
      <div id="pi-drop" class="dropzone rounded-2xl p-8 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop a logo or image to extract colors & generate Favicon/App Icon pack</p>
        <input id="pi-file" type="file" accept="image/*" class="hidden">
      </div>
      <div id="pi-result" class="hidden space-y-5">
        <div class="flex items-center gap-3">
          <img id="pi-thumb" class="w-16 h-16 rounded-xl object-contain border border-slate-200 dark:border-slate-800 bg-white p-1" alt="Uploaded icon">
          <span id="pi-file-info" class="text-xs font-mono text-slate-500"></span>
        </div>
        <div>
          <h3 class="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Extracted Dominant Colors (click to copy)</h3>
          <div id="pi-swatches" class="flex flex-wrap gap-3"></div>
        </div>
        <div class="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <p class="text-xs text-slate-500">Generates 16x16, 32x32, 180x180 (Apple), 192x192, 512x512 PNGs + site.webmanifest</p>
          <button id="pi-zip" class="${BTN_PRIMARY}">Download Icon Pack (.zip)</button>
        </div>
      </div>
    </div>
  `;

  let currentBmp = null;

  bindDropzone(root.querySelector('#pi-drop'), root.querySelector('#pi-file'), async ([file]) => {
    if (!file) return;
    root.querySelector('#pi-thumb').src = URL.createObjectURL(file);
    root.querySelector('#pi-file-info').textContent = `${file.name} (${formatBytes(file.size)})`;
    currentBmp = await createImageBitmap(file);
    const c = document.createElement('canvas');
    c.width = 48; c.height = 48;
    const ctx = c.getContext('2d');
    ctx.drawImage(currentBmp, 0, 0, 48, 48);
    const data = ctx.getImageData(0, 0, 48, 48).data;

    const buckets = new Map();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const r = Math.round(data[i] / 24) * 24;
      const g = Math.round(data[i + 1] / 24) * 24;
      const b = Math.round(data[i + 2] / 24) * 24;
      const hex = '#' + [r, g, b].map((v) => Math.min(255, v).toString(16).padStart(2, '0')).join('');
      buckets.set(hex, (buckets.get(hex) || 0) + 1);
    }

    const top = [...buckets.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map((x) => x[0]);
    const swatches = root.querySelector('#pi-swatches');
    swatches.innerHTML = top.map((hex) => `
      <button type="button" data-hex="${hex}" class="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-mono hover:border-blue-400">
        <span class="w-5 h-5 rounded-md border border-black/10" style="background:${hex}"></span>
        ${hex}
      </button>
    `).join('');
    swatches.querySelectorAll('[data-hex]').forEach((b) => {
      b.addEventListener('click', async () => {
        await navigator.clipboard.writeText(b.dataset.hex);
        toast(`Copied ${b.dataset.hex}`);
      });
    });

    root.querySelector('#pi-result').classList.remove('hidden');
  });

  root.querySelector('#pi-zip').addEventListener('click', async () => {
    if (!currentBmp) return;
    const JSZip = await getJsZip();
    const zip = new JSZip();
    const sizes = [
      { s: 16, name: 'favicon-16x16.png' },
      { s: 32, name: 'favicon-32x32.png' },
      { s: 180, name: 'apple-touch-icon.png' },
      { s: 192, name: 'android-chrome-192x192.png' },
      { s: 512, name: 'android-chrome-512x512.png' }
    ];

    for (const { s, name } of sizes) {
      const c = document.createElement('canvas');
      c.width = s; c.height = s;
      c.getContext('2d').drawImage(currentBmp, 0, 0, s, s);
      const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
      zip.file(name, blob);
    }
    zip.file('site.webmanifest', JSON.stringify({
      name: 'App',
      icons: [
        { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
        { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' }
      ],
      display: 'standalone'
    }, null, 2));

    downloadBlob(await zip.generateAsync({ type: 'blob' }), 'app-icons.zip');
    toast('Icon pack .zip downloaded');
  });
}
