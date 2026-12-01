import { BTN_PRIMARY, BTN_SECONDARY, INPUT_CLS, bindDropzone, downloadBlob, toast } from '../utils.js';

function solveHomography(src, dst) {
  // Solve 8x8 system for H mapping dst(x,y) -> src(u,v)
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = dst[i];
    const [u, v] = src[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const n = 8;
  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) maxRow = k;
    [A[i], A[maxRow]] = [A[maxRow], A[i]];
    [b[i], b[maxRow]] = [b[maxRow], b[i]];
    const div = A[i][i] || 1e-12;
    for (let j = i; j < n; j++) A[i][j] /= div;
    b[i] /= div;
    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const f = A[k][i];
      for (let j = i; j < n; j++) A[k][j] -= f * A[i][j];
      b[k] -= f * b[i];
    }
  }
  return [...b, 1];
}

/* ------------------------------------------------------------------
 * 1. CamScanner-Style 4-Corner Perspective Document Scanner
 * ------------------------------------------------------------------ */
export function renderDocScanner(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div id="ds-drop" class="dropzone rounded-2xl p-6 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop or snap a tilted photo of a document, receipt, or ID card</p>
        <input id="ds-file" type="file" accept="image/*" capture="environment" class="hidden">
      </div>

      <div id="ds-work" class="hidden space-y-4">
        <div class="flex flex-wrap items-center gap-3">
          <select id="ds-filter" class="${INPUT_CLS} !w-auto">
            <option value="magic">Magic Color (Enhanced)</option>
            <option value="bw">High-Contrast B&W Scan</option>
            <option value="orig">Original Color</option>
          </select>
          <button id="ds-warp" class="${BTN_PRIMARY}">Warp & Enhance</button>
          <button id="ds-dl-png" class="${BTN_SECONDARY} hidden">Download PNG</button>
          <button id="ds-dl-pdf" class="${BTN_SECONDARY} hidden">Export PDF</button>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <p class="text-xs font-mono text-slate-500 mb-1.5">Drag the 4 blue corner handles onto the document edges:</p>
            <canvas id="ds-src" class="w-full h-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 touch-none"></canvas>
          </div>
          <div>
            <p class="text-xs font-mono text-slate-500 mb-1.5">Rectified Scan Preview:</p>
            <canvas id="ds-out" class="max-w-full h-auto mx-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white"></canvas>
          </div>
        </div>
      </div>
    </div>
  `;

  const srcCanvas = root.querySelector('#ds-src');
  const outCanvas = root.querySelector('#ds-out');
  const sctx = srcCanvas.getContext('2d');
  let bmp = null;
  let corners = [];
  let activeIdx = -1;

  function drawOverlay() {
    if (!bmp) return;
    sctx.drawImage(bmp, 0, 0, srcCanvas.width, srcCanvas.height);
    sctx.strokeStyle = '#3b82f6';
    sctx.lineWidth = Math.max(2, srcCanvas.width / 250);
    sctx.beginPath();
    corners.forEach(([x, y], i) => (i === 0 ? sctx.moveTo(x, y) : sctx.lineTo(x, y)));
    sctx.closePath();
    sctx.stroke();

    const r = Math.max(10, srcCanvas.width / 45);
    corners.forEach(([x, y]) => {
      sctx.fillStyle = '#2563eb';
      sctx.beginPath();
      sctx.arc(x, y, r, 0, Math.PI * 2);
      sctx.fill();
      sctx.strokeStyle = '#ffffff';
      sctx.stroke();
    });
  }

  function getPos(e) {
    const rect = srcCanvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return [
      (clientX - rect.left) * (srcCanvas.width / rect.width),
      (clientY - rect.top) * (srcCanvas.height / rect.height)
    ];
  }

  srcCanvas.addEventListener('pointerdown', (e) => {
    const [px, py] = getPos(e);
    const hitR = Math.max(20, srcCanvas.width / 25);
    activeIdx = corners.findIndex(([x, y]) => Math.hypot(x - px, y - py) < hitR);
    if (activeIdx >= 0) srcCanvas.setPointerCapture(e.pointerId);
  });
  srcCanvas.addEventListener('pointermove', (e) => {
    if (activeIdx < 0) return;
    corners[activeIdx] = getPos(e);
    drawOverlay();
  });
  srcCanvas.addEventListener('pointerup', () => { activeIdx = -1; });

  bindDropzone(root.querySelector('#ds-drop'), root.querySelector('#ds-file'), async ([file]) => {
    if (!file) return;
    bmp = await createImageBitmap(file);
    const maxDim = 1200;
    const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    srcCanvas.width = Math.round(bmp.width * scale);
    srcCanvas.height = Math.round(bmp.height * scale);
    const padX = srcCanvas.width * 0.1;
    const padY = srcCanvas.height * 0.1;
    corners = [
      [padX, padY],
      [srcCanvas.width - padX, padY],
      [srcCanvas.width - padX, srcCanvas.height - padY],
      [padX, srcCanvas.height - padY]
    ];
    root.querySelector('#ds-work').classList.remove('hidden');
    drawOverlay();
  });

  root.querySelector('#ds-warp').addEventListener('click', () => {
    if (!bmp) return;
    const w = Math.round(Math.max(
      Math.hypot(corners[1][0] - corners[0][0], corners[1][1] - corners[0][1]),
      Math.hypot(corners[2][0] - corners[3][0], corners[2][1] - corners[3][1])
    ));
    const h = Math.round(Math.max(
      Math.hypot(corners[3][0] - corners[0][0], corners[3][1] - corners[0][1]),
      Math.hypot(corners[2][0] - corners[1][0], corners[2][1] - corners[1][1])
    ));

    outCanvas.width = Math.max(100, w);
    outCanvas.height = Math.max(100, h);

    const tmp = document.createElement('canvas');
    tmp.width = srcCanvas.width; tmp.height = srcCanvas.height;
    tmp.getContext('2d').drawImage(bmp, 0, 0, tmp.width, tmp.height);
    const srcData = tmp.getContext('2d').getImageData(0, 0, tmp.width, tmp.height);

    const octx = outCanvas.getContext('2d');
    const dstData = octx.createImageData(outCanvas.width, outCanvas.height);
    const H = solveHomography(corners, [[0, 0], [outCanvas.width, 0], [outCanvas.width, outCanvas.height], [0, outCanvas.height]]);
    const mode = root.querySelector('#ds-filter').value;

    for (let y = 0; y < outCanvas.height; y++) {
      for (let x = 0; x < outCanvas.width; x++) {
        const denom = H[6] * x + H[7] * y + 1;
        const sx = Math.round((H[0] * x + H[1] * y + H[2]) / denom);
        const sy = Math.round((H[3] * x + H[4] * y + H[5]) / denom);
        const di = (y * outCanvas.width + x) * 4;
        if (sx >= 0 && sx < tmp.width && sy >= 0 && sy < tmp.height) {
          const si = (sy * tmp.width + sx) * 4;
          let r = srcData.data[si], g = srcData.data[si + 1], b = srcData.data[si + 2];
          if (mode === 'bw') {
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const v = lum > 140 ? 255 : 0;
            r = g = b = v;
          } else if (mode === 'magic') {
            r = Math.min(255, Math.max(0, (r - 128) * 1.35 + 140));
            g = Math.min(255, Math.max(0, (g - 128) * 1.35 + 140));
            b = Math.min(255, Math.max(0, (b - 128) * 1.35 + 140));
          }
          dstData.data[di] = r; dstData.data[di + 1] = g; dstData.data[di + 2] = b; dstData.data[di + 3] = 255;
        }
      }
    }
    octx.putImageData(dstData, 0, 0);
    root.querySelector('#ds-dl-png').classList.remove('hidden');
    root.querySelector('#ds-dl-pdf').classList.remove('hidden');
    toast('Document rectified!');
  });

  root.querySelector('#ds-dl-png').addEventListener('click', () => {
    outCanvas.toBlob((b) => b && downloadBlob(b, 'scanned-doc.png'));
  });
  root.querySelector('#ds-dl-pdf').addEventListener('click', async () => {
    const { PDFDocument } = await import('https://esm.sh/pdf-lib@1.17.1');
    const doc = await PDFDocument.create();
    const png = await new Promise((res) => outCanvas.toBlob(res, 'image/png'));
    const img = await doc.embedPng(await png.arrayBuffer());
    const p = doc.addPage([img.width, img.height]);
    p.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), 'scanned-doc.pdf');
  });
}

/* ------------------------------------------------------------------
 * 2. Handwritten Signature & Receipt Ink Extractor
 * ------------------------------------------------------------------ */
export function renderSignatureExtractor(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center gap-4">
        <label class="text-xs font-medium flex items-center gap-2">
          Paper Threshold: <span id="sg-th-val">165</span>
          <input id="sg-th" type="range" min="60" max="240" value="165">
        </label>
        <button id="sg-dl" disabled class="${BTN_PRIMARY}">Download Transparent PNG</button>
      </div>
      <div id="sig-drop" class="dropzone rounded-2xl p-6 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop a photo of a handwritten signature on white paper</p>
        <input id="sig-file" type="file" accept="image/*" class="hidden">
      </div>
      <canvas id="sig-canvas" class="hidden max-w-full max-h-80 w-auto h-auto mx-auto rounded-xl border border-slate-200 dark:border-slate-800" style="background: repeating-conic-gradient(#cbd5e1 0% 25%, transparent 0% 50%) 50% / 16px 16px"></canvas>
    </div>
  `;

  let bmp = null;
  const thEl = root.querySelector('#sg-th');
  const thVal = root.querySelector('#sg-th-val');
  const canvas = root.querySelector('#sig-canvas');
  const dlBtn = root.querySelector('#sg-dl');

  function process() {
    if (!bmp) return;
    canvas.width = bmp.width; canvas.height = bmp.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bmp, 0, 0);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    const th = Number(thEl.value);
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (lum > th) {
        d[i + 3] = 0;
      } else {
        d[i] = 15; d[i + 1] = 23; d[i + 2] = 42;
        d[i + 3] = Math.min(255, Math.round((th - lum) * 3));
      }
    }
    ctx.putImageData(img, 0, 0);
    canvas.classList.remove('hidden');
    dlBtn.disabled = false;
  }

  thEl.addEventListener('input', () => { thVal.textContent = thEl.value; process(); });
  bindDropzone(root.querySelector('#sig-drop'), root.querySelector('#sig-file'), async ([file]) => {
    if (!file) return;
    bmp = await createImageBitmap(file);
    process();
  });
  dlBtn.addEventListener('click', () => {
    canvas.toBlob((b) => b && downloadBlob(b, 'signature-transparent.png'));
  });
}
