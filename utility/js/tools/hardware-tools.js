import { BTN_PRIMARY, BTN_SECONDARY, INPUT_CLS, bindDropzone, downloadBlob, escapeHtml, formatBytes, toast } from '../utils.js';

/* ------------------------------------------------------------------
 * 1. Hardware, Display, Keyboard, Gamepad & Audio Testers
 * ------------------------------------------------------------------ */
export function renderHardwareTesters(root) {
  root.innerHTML = `
    <div class="space-y-6">
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Webcam & Mic -->
        <div class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="font-bold text-sm">Webcam & Mic Waveform</h3>
            <button id="hw-av-start" class="${BTN_PRIMARY} !py-1.5 !px-3 !text-xs">Start Test</button>
          </div>
          <video id="hw-cam" autoplay muted playsinline class="w-full h-40 rounded-xl bg-black object-cover"></video>
          <canvas id="hw-wave" width="400" height="60" class="w-full h-14 rounded-xl bg-slate-950"></canvas>
        </div>

        <!-- Speaker L/R & Hz Sweep -->
        <div class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 class="font-bold text-sm">Speaker Left / Right & Frequency Generator</h3>
          <label class="block text-xs font-mono">Frequency: <span id="hw-hz-val">440</span> Hz
            <input id="hw-hz" type="range" min="40" max="12000" value="440" class="w-full mt-1">
          </label>
          <div class="flex flex-wrap gap-2">
            <button data-pan="-1" class="${BTN_SECONDARY} !text-xs">Test Left</button>
            <button data-pan="0" class="${BTN_PRIMARY} !text-xs">Test Both</button>
            <button data-pan="1" class="${BTN_SECONDARY} !text-xs">Test Right</button>
            <button id="hw-tone-stop" class="${BTN_SECONDARY} !text-xs !text-red-500">Stop</button>
          </div>
        </div>

        <!-- Keyboard Ghosting & Keycode -->
        <div class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 class="font-bold text-sm">Keyboard Ghosting & Keycode Tester</h3>
          <p class="text-xs text-slate-500">Press multiple keys simultaneously to test N-key rollover:</p>
          <div id="hw-keys" class="min-h-[64px] p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5 font-mono text-xs"></div>
        </div>

        <!-- Display Dead Pixel & Gamepad -->
        <div class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 class="font-bold text-sm">Display Dead-Pixel & Gamepad Tester</h3>
          <button id="hw-pixel-btn" class="${BTN_PRIMARY} !text-xs">Launch Fullscreen Dead-Pixel Test</button>
          <div id="hw-pad" class="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-500">
            Connect a gamepad and press any button...
          </div>
        </div>
      </div>
    </div>
  `;

  // Webcam + Mic Waveform
  let avStream = null;
  root.querySelector('#hw-av-start').addEventListener('click', async () => {
    try {
      avStream?.getTracks().forEach((t) => t.stop());
      avStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      root.querySelector('#hw-cam').srcObject = avStream;
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(avStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const canvas = root.querySelector('#hw-wave');
      const g = canvas.getContext('2d');
      const draw = () => {
        if (!document.body.contains(root) || !avStream) return;
        analyser.getByteTimeDomainData(data);
        g.fillStyle = '#090d16';
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.strokeStyle = '#3b82f6';
        g.lineWidth = 2;
        g.beginPath();
        data.forEach((v, i) => {
          const x = (i / data.length) * canvas.width;
          const y = (v / 255) * canvas.height;
          i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
        });
        g.stroke();
        requestAnimationFrame(draw);
      };
      draw();
    } catch (e) { toast(e.message, true); }
  });

  // Speaker Tone
  let audioCtx = null, osc = null;
  const hzEl = root.querySelector('#hw-hz');
  hzEl.addEventListener('input', () => {
    root.querySelector('#hw-hz-val').textContent = hzEl.value;
    if (osc) osc.frequency.value = Number(hzEl.value);
  });
  root.querySelectorAll('[data-pan]').forEach((b) => {
    b.addEventListener('click', () => {
      osc?.stop();
      audioCtx = audioCtx || new AudioContext();
      osc = audioCtx.createOscillator();
      const panner = audioCtx.createStereoPanner();
      panner.pan.value = Number(b.dataset.pan);
      osc.frequency.value = Number(hzEl.value);
      osc.connect(panner).connect(audioCtx.destination);
      osc.start();
    });
  });
  root.querySelector('#hw-tone-stop').addEventListener('click', () => { osc?.stop(); osc = null; });

  // Keyboard
  const pressed = new Set();
  const keysEl = root.querySelector('#hw-keys');
  const renderKeys = () => {
    keysEl.innerHTML = [...pressed].map((k) => `<span class="px-2 py-1 rounded bg-blue-600 text-white">${escapeHtml(k)}</span>`).join('') || '<span class="text-slate-400">Waiting for keydown...</span>';
  };
  const onDown = (e) => { if (!document.body.contains(root)) return; pressed.add(e.code); renderKeys(); };
  const onUp = (e) => { if (!document.body.contains(root)) return; pressed.delete(e.code); renderKeys(); };
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  renderKeys();

  // Dead Pixel Fullscreen
  root.querySelector('#hw-pixel-btn').addEventListener('click', () => {
    const colors = ['#ef4444', '#22c55e', '#3b82f6', '#ffffff', '#000000'];
    let idx = 0;
    const div = document.createElement('div');
    div.style.cssText = `position:fixed;inset:0;z-index:9999;background:${colors[0]};cursor:pointer;display:flex;align-items:end;justify-content:center;padding:20px;color:#888;font:12px monospace`;
    div.textContent = 'Click anywhere to cycle colors • Press ESC to exit';
    div.onclick = () => { idx = (idx + 1) % colors.length; div.style.background = colors[idx]; };
    document.body.appendChild(div);
    div.requestFullscreen?.().catch(() => {});
    const esc = (e) => { if (e.key === 'Escape') { div.remove(); window.removeEventListener('keydown', esc); } };
    window.addEventListener('keydown', esc);
  });

  // Gamepad
  const padEl = root.querySelector('#hw-pad');
  const pollPad = () => {
    if (!document.body.contains(root)) return;
    const pad = navigator.getGamepads?.()[0];
    if (pad) {
      const btns = pad.buttons.map((b, i) => (b.pressed ? `B${i}` : null)).filter(Boolean).join(', ');
      padEl.textContent = `${pad.id} | Pressed: ${btns || 'None'} | Axes: ${pad.axes.map((a) => a.toFixed(2)).join(', ')}`;
    }
    requestAnimationFrame(pollPad);
  };
  pollPad();
}

/* ------------------------------------------------------------------
 * 2. Archive Inspector (.zip / .apk / .ipa / .jar)
 * ------------------------------------------------------------------ */
export function renderArchiveInspector(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div id="ar-drop" class="dropzone rounded-2xl p-6 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop a .zip, .apk, .ipa, or .jar file to inspect & extract individual files</p>
        <input id="ar-file" type="file" accept=".zip,.apk,.ipa,.jar" class="hidden">
      </div>
      <div id="ar-list" class="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 max-h-96 overflow-auto hidden"></div>
    </div>
  `;

  const listEl = root.querySelector('#ar-list');
  bindDropzone(root.querySelector('#ar-drop'), root.querySelector('#ar-file'), async ([file]) => {
    if (!file) return;
    const JSZip = (await import('https://esm.sh/jszip@3.10.1')).default;
    const zip = await JSZip.loadAsync(file);
    const entries = Object.values(zip.files).filter((f) => !f.dir);
    listEl.classList.remove('hidden');
    listEl.innerHTML = entries.slice(0, 300).map((entry) => `
      <div class="px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-mono hover:bg-slate-50 dark:hover:bg-slate-900/50">
        <span class="truncate">${escapeHtml(entry.name)}</span>
        <button data-entry="${escapeHtml(entry.name)}" class="text-blue-600 dark:text-blue-400 shrink-0 hover:underline">Extract</button>
      </div>
    `).join('');

    listEl.querySelectorAll('[data-entry]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const entry = zip.file(btn.dataset.entry);
        if (!entry) return;
        const blob = await entry.async('blob');
        downloadBlob(blob, btn.dataset.entry.split('/').pop() || 'file');
      });
    });
    toast(`Loaded ${entries.length} entries from ${file.name}`);
  });
}

/* ------------------------------------------------------------------
 * 3. Smart Calculators (Cron, Epoch, CIDR, SVG->JSX/SwiftUI, CSS Gen)
 * ------------------------------------------------------------------ */
export function renderSmartCalculators(root) {
  root.innerHTML = `
    <div class="space-y-6">
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Unix Epoch & Cron -->
        <div class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 class="font-bold text-sm">Unix Epoch & Cron Explainer</h3>
          <div class="flex gap-2">
            <input id="calc-epoch" type="number" value="${Math.floor(Date.now() / 1000)}" class="${INPUT_CLS} font-mono">
            <button id="calc-now" class="${BTN_SECONDARY}">Now</button>
          </div>
          <div id="calc-epoch-out" class="text-xs font-mono text-blue-600 dark:text-blue-400"></div>
          <hr class="border-slate-200 dark:border-slate-800">
          <input id="calc-cron" type="text" value="*/15 9-17 * * 1-5" class="${INPUT_CLS} font-mono" placeholder="5-field cron">
          <div id="calc-cron-out" class="text-xs font-mono text-emerald-600 dark:text-emerald-400"></div>
        </div>

        <!-- Subnet / CIDR -->
        <div class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 class="font-bold text-sm">IPv4 Subnet / CIDR Calculator</h3>
          <input id="calc-cidr" type="text" value="192.168.1.10/24" class="${INPUT_CLS} font-mono">
          <div id="calc-cidr-out" class="text-xs font-mono space-y-1"></div>
        </div>

        <!-- SVG -> JSX / SwiftUI -->
        <div class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 class="font-bold text-sm">SVG → React JSX / SwiftUI Path</h3>
          <textarea id="calc-svg" rows="3" class="${INPUT_CLS} font-mono text-xs" placeholder='<svg viewBox="0 0 24 24"><path d="M12 2L2 22h20z" stroke-width="2"/></svg>'></textarea>
          <div class="flex gap-2">
            <button id="svg-jsx" class="${BTN_PRIMARY} !text-xs">→ React JSX</button>
            <button id="svg-swift" class="${BTN_SECONDARY} !text-xs">→ SwiftUI Path</button>
          </div>
          <textarea id="calc-svg-out" rows="3" readonly class="${INPUT_CLS} font-mono text-xs"></textarea>
        </div>

        <!-- CSS & Tailwind Gradient/Shadow -->
        <div class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 class="font-bold text-sm">CSS / Tailwind Gradient Generator</h3>
          <div class="flex gap-2">
            <input id="grad-a" type="color" value="#2563eb" class="h-9 w-16 rounded cursor-pointer">
            <input id="grad-b" type="color" value="#9333ea" class="h-9 w-16 rounded cursor-pointer">
            <input id="grad-deg" type="number" value="135" class="${INPUT_CLS} !w-24 font-mono">
          </div>
          <div id="grad-box" class="h-14 rounded-xl shadow-lg"></div>
          <code id="grad-css" class="block text-[11px] font-mono p-2 rounded bg-slate-100 dark:bg-slate-900 break-all"></code>
        </div>
      </div>
    </div>
  `;

  // Epoch
  const epEl = root.querySelector('#calc-epoch');
  const epOut = root.querySelector('#calc-epoch-out');
  const updateEpoch = () => {
    const d = new Date(Number(epEl.value) * 1000);
    epOut.textContent = Number.isNaN(d.getTime()) ? 'Invalid timestamp' : `UTC: ${d.toUTCString()} | Local: ${d.toLocaleString()}`;
  };
  epEl.addEventListener('input', updateEpoch);
  root.querySelector('#calc-now').addEventListener('click', () => { epEl.value = Math.floor(Date.now() / 1000); updateEpoch(); });
  updateEpoch();

  // Cron
  const cronEl = root.querySelector('#calc-cron');
  const cronOut = root.querySelector('#calc-cron-out');
  const explainCron = () => {
    const parts = cronEl.value.trim().split(/\s+/);
    if (parts.length !== 5) { cronOut.textContent = 'Enter 5 fields: min hour dom month dow'; return; }
    const [m, h, dom, mon, dow] = parts;
    cronOut.textContent = `Minute: ${m} | Hour: ${h} | Day-of-Month: ${dom} | Month: ${mon} | Day-of-Week: ${dow}`;
  };
  cronEl.addEventListener('input', explainCron);
  explainCron();

  // CIDR
  const cidrEl = root.querySelector('#calc-cidr');
  const cidrOut = root.querySelector('#calc-cidr-out');
  const updateCidr = () => {
    const [ipStr, maskStr] = cidrEl.value.trim().split('/');
    const prefix = Number(maskStr);
    const octets = (ipStr || '').split('.').map(Number);
    if (octets.length !== 4 || octets.some((o) => Number.isNaN(o) || o < 0 || o > 255) || Number.isNaN(prefix) || prefix < 0 || prefix > 32) {
      cidrOut.textContent = 'Invalid CIDR (e.g. 192.168.1.0/24)';
      return;
    }
    const ipInt = ((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0;
    const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    const net = (ipInt & mask) >>> 0;
    const bcast = (net | ~mask) >>> 0;
    const fmt = (n) => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.');
    const hosts = prefix >= 31 ? 0 : Math.pow(2, 32 - prefix) - 2;
    cidrOut.innerHTML = `
      <div>Network: <b>${fmt(net)}</b> | Broadcast: <b>${fmt(bcast)}</b></div>
      <div>Mask: <b>${fmt(mask)}</b> | Usable Hosts: <b>${hosts.toLocaleString()}</b></div>
    `;
  };
  cidrEl.addEventListener('input', updateCidr);
  updateCidr();

  // SVG
  const svgIn = root.querySelector('#calc-svg');
  const svgOut = root.querySelector('#calc-svg-out');
  root.querySelector('#svg-jsx').addEventListener('click', () => {
    svgOut.value = svgIn.value
      .replace(/\bclass=/g, 'className=')
      .replace(/stroke-width=/g, 'strokeWidth=')
      .replace(/stroke-linecap=/g, 'strokeLinecap=')
      .replace(/stroke-linejoin=/g, 'strokeLinejoin=')
      .replace(/fill-rule=/g, 'fillRule=');
  });
  root.querySelector('#svg-swift').addEventListener('click', () => {
    const ds = [...svgIn.value.matchAll(/d="([^"]+)"/g)].map((m) => m[1]);
    svgOut.value = ds.length
      ? ds.map((d, i) => `// Path ${i + 1}: "${d}"\nPath { path in /* parse SVG commands */ }`).join('\n')
      : 'No <path d="..."> found';
  });

  // Gradient
  const ga = root.querySelector('#grad-a');
  const gb = root.querySelector('#grad-b');
  const gd = root.querySelector('#grad-deg');
  const gbox = root.querySelector('#grad-box');
  const gcss = root.querySelector('#grad-css');
  const updateGrad = () => {
    const css = `linear-gradient(${gd.value}deg, ${ga.value}, ${gb.value})`;
    gbox.style.background = css;
    gcss.textContent = `background: ${css};`;
  };
  [ga, gb, gd].forEach((el) => el.addEventListener('input', updateGrad));
  updateGrad();
}
