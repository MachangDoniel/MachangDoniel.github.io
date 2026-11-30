import { BTN_PRIMARY, BTN_SECONDARY, INPUT_CLS, bindDropzone, downloadBlob, escapeHtml, toast } from '../utils.js';

/* ------------------------------------------------------------------
 * Structured QR / Barcode Payload Parser
 * ------------------------------------------------------------------ */
function parseEmvCoTlv(str) {
  const tags = {};
  let i = 0;
  while (i + 4 <= str.length) {
    const tag = str.slice(i, i + 2);
    const len = parseInt(str.slice(i + 2, i + 4), 10);
    if (Number.isNaN(len) || i + 4 + len > str.length) break;
    tags[tag] = str.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return i === str.length && tags['00'] ? tags : null;
}

function parseStructuredPayload(raw) {
  const s = raw.trim();

  // 1. Wi-Fi
  if (s.toUpperCase().startsWith('WIFI:')) {
    const get = (k) => (s.match(new RegExp(`${k}:([^;]*)`, 'i'))?.[1] || '');
    const ssid = get('S');
    const type = get('T') || 'nopass';
    const pass = get('P');
    return {
      kind: 'Wi-Fi Network',
      fields: [
        ['SSID', ssid],
        ['Security', type],
        ['Password', pass || '(None)']
      ],
      copyText: pass,
      copyLabel: 'Copy Wi-Fi Password'
    };
  }

  // 2. vCard / MeCard
  if (s.toUpperCase().includes('BEGIN:VCARD') || s.toUpperCase().startsWith('MECARD:')) {
    const fn = s.match(/FN:(.+)/i)?.[1] || s.match(/N:([^;]+)/i)?.[1] || 'Contact';
    const tel = s.match(/TEL[^:]*:(.+)/i)?.[1] || '';
    const email = s.match(/EMAIL[^:]*:(.+)/i)?.[1] || '';
    const org = s.match(/ORG:(.+)/i)?.[1] || '';
    const vcf = s.toUpperCase().includes('BEGIN:VCARD')
      ? s
      : `BEGIN:VCARD\nVERSION:3.0\nFN:${fn}\nTEL:${tel}\nEMAIL:${email}\nEND:VCARD`;
    return {
      kind: 'Contact Card (vCard)',
      fields: [['Name', fn], ['Phone', tel], ['Email', email], ['Org', org]].filter(([, v]) => v),
      downloadFile: { name: `${fn.replace(/\s+/g, '_')}.vcf`, content: vcf, mime: 'text/vcard', label: 'Save .vcf Contact' }
    };
  }

  // 3. Calendar Event
  if (s.toUpperCase().includes('BEGIN:VEVENT')) {
    const summary = s.match(/SUMMARY:(.+)/i)?.[1] || 'Event';
    const dtStart = s.match(/DTSTART[^:]*:(.+)/i)?.[1] || '';
    const dtEnd = s.match(/DTEND[^:]*:(.+)/i)?.[1] || '';
    const loc = s.match(/LOCATION:(.+)/i)?.[1] || '';
    const ics = s.includes('BEGIN:VCALENDAR') ? s : `BEGIN:VCALENDAR\nVERSION:2.0\n${s}\nEND:VCALENDAR`;
    return {
      kind: 'Calendar Event',
      fields: [['Summary', summary], ['Start', dtStart], ['End', dtEnd], ['Location', loc]].filter(([, v]) => v),
      downloadFile: { name: 'event.ics', content: ics, mime: 'text/calendar', label: 'Download .ics Event' }
    };
  }

  // 4. EMVCo / Bangla QR / Merchant QR
  if (s.startsWith('000201')) {
    const tlv = parseEmvCoTlv(s);
    if (tlv) {
      const fields = [
        ['Format', 'EMVCo / Merchant QR'],
        ['Merchant Name', tlv['59'] || '—'],
        ['City', tlv['60'] || '—'],
        ['Country', tlv['58'] || '—'],
        ['Currency (ISO)', tlv['53'] || '—'],
        ['Amount', tlv['54'] || 'Dynamic / Not Set']
      ];
      for (let t = 26; t <= 51; t++) {
        const k = String(t).padStart(2, '0');
        if (tlv[k]) fields.push([`Merchant Account (${k})`, tlv[k]]);
      }
      return { kind: 'EMVCo / Bangla Payment QR', fields };
    }
  }

  // 5. UPI Payment Link
  if (s.toLowerCase().startsWith('upi://pay')) {
    const u = new URL(s);
    return {
      kind: 'UPI Payment URI',
      fields: [
        ['Payee VPA', u.searchParams.get('pa') || '—'],
        ['Payee Name', u.searchParams.get('pn') || '—'],
        ['Amount', u.searchParams.get('am') || '—'],
        ['Currency', u.searchParams.get('cu') || 'INR'],
        ['Note', u.searchParams.get('tn') || '—']
      ]
    };
  }

  // 6. URL / Shortener Warning
  if (/^https?:\/\//i.test(s)) {
    const u = new URL(s);
    const shorteners = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'rb.gy', 'is.gd', 'ow.ly'];
    const isShort = shorteners.some((d) => u.hostname.includes(d));
    return {
      kind: isShort ? 'Shortened URL (Inspect Before Opening)' : 'Web Link',
      warning: isShort ? 'Shortened URLs hide the final destination. Verify before opening.' : (u.protocol === 'http:' ? 'Unencrypted HTTP link.' : ''),
      fields: [['Host', u.hostname], ['Path', u.pathname + u.search]],
      openUrl: s
    };
  }

  // 7. Geo / Mailto / SMS
  if (/^(geo:|mailto:|sms:)/i.test(s)) {
    return { kind: `${s.split(':')[0].toUpperCase()} URI`, fields: [['Payload', s]], openUrl: s };
  }

  return { kind: 'Plain Text / Code', fields: [['Content', s]] };
}

/* ------------------------------------------------------------------
 * 1. Bidirectional QR & Barcode Scanner + Structured Parser
 * ------------------------------------------------------------------ */
export function renderQrScannerParser(root) {
  root.innerHTML = `
    <div class="space-y-5">
      <div class="flex flex-wrap items-center gap-2">
        <button id="qs-cam-btn" class="${BTN_PRIMARY}">Start Webcam Scan</button>
        <button id="qs-cam-stop" class="${BTN_SECONDARY} hidden">Stop Camera</button>
        <button id="qs-sample-wifi" class="${BTN_SECONDARY} !text-xs">Try Wi-Fi Sample</button>
        <button id="qs-sample-emv" class="${BTN_SECONDARY} !text-xs">Try Bangla QR Sample</button>
        <span class="text-xs text-slate-500">or press <kbd class="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono">Ctrl+V</kbd> to paste screenshot</span>
      </div>

      <video id="qs-video" playsinline muted class="hidden w-full max-h-72 rounded-2xl bg-black border border-slate-800"></video>

      <div id="qs-drop" class="dropzone rounded-2xl p-6 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop an image, click to browse, or paste screenshot (Ctrl+V)</p>
        <p class="text-xs text-slate-500 mt-1">Supports QR, EAN-13, UPC, Code128, PDF417, DataMatrix & Aztec</p>
        <input id="qs-file" type="file" accept="image/*" class="hidden">
      </div>

      <div id="qs-result" class="hidden space-y-4 p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span id="qs-kind" class="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300"></span>
          <span id="qs-format" class="text-xs font-mono text-slate-500"></span>
        </div>
        <div id="qs-warn" class="hidden text-xs px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800"></div>
        <div id="qs-fields" class="divide-y divide-slate-200 dark:divide-slate-800 text-sm"></div>
        <div id="qs-actions" class="flex flex-wrap gap-2 pt-2"></div>
        <details class="text-xs">
          <summary class="cursor-pointer text-slate-500 font-mono">Raw Payload</summary>
          <pre id="qs-raw" class="mt-2 p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-auto whitespace-pre-wrap break-all"></pre>
        </details>
      </div>
    </div>
  `;

  let camStream = null;
  let rafId = null;
  const video = root.querySelector('#qs-video');
  const stopBtn = root.querySelector('#qs-cam-stop');

  function showParsed(raw, format = 'QR_CODE') {
    const parsed = parseStructuredPayload(raw);
    root.querySelector('#qs-result').classList.remove('hidden');
    root.querySelector('#qs-kind').textContent = parsed.kind;
    root.querySelector('#qs-format').textContent = format;
    root.querySelector('#qs-raw').textContent = raw;

    const warnEl = root.querySelector('#qs-warn');
    if (parsed.warning) {
      warnEl.textContent = parsed.warning;
      warnEl.classList.remove('hidden');
    } else {
      warnEl.classList.add('hidden');
    }

    root.querySelector('#qs-fields').innerHTML = parsed.fields.map(([k, v]) => `
      <div class="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
        <span class="text-xs font-mono text-slate-500">${escapeHtml(k)}</span>
        <span class="font-medium break-all">${escapeHtml(v)}</span>
      </div>
    `).join('');

    const actions = root.querySelector('#qs-actions');
    actions.innerHTML = '';
    const addBtn = (label, cls, fn) => {
      const b = document.createElement('button');
      b.className = cls;
      b.textContent = label;
      b.addEventListener('click', fn);
      actions.appendChild(b);
    };

    if (parsed.copyText) {
      addBtn(parsed.copyLabel, BTN_PRIMARY, async () => {
        await navigator.clipboard.writeText(parsed.copyText);
        toast('Copied!');
      });
    }
    if (parsed.downloadFile) {
      addBtn(parsed.downloadFile.label, BTN_PRIMARY, () => {
        downloadBlob(new Blob([parsed.downloadFile.content], { type: parsed.downloadFile.mime }), parsed.downloadFile.name);
      });
    }
    if (parsed.openUrl) {
      addBtn('Open Link', BTN_PRIMARY, () => window.open(parsed.openUrl, '_blank', 'noopener'));
    }
    addBtn('Copy Raw', BTN_SECONDARY, async () => {
      await navigator.clipboard.writeText(raw);
      toast('Raw payload copied');
    });
  }

  async function decodeSource(bitmap) {
    if ('BarcodeDetector' in window) {
      try {
        const detector = new window.BarcodeDetector();
        const codes = await detector.detect(bitmap);
        if (codes.length) return { text: codes[0].rawValue, format: codes[0].format };
      } catch { /* fallback below */ }
    }
    const c = document.createElement('canvas');
    c.width = bitmap.width; c.height = bitmap.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    const imgData = ctx.getImageData(0, 0, c.width, c.height);
    const jsQR = (await import('https://esm.sh/jsqr@1.4.0')).default;
    const res = jsQR(imgData.data, c.width, c.height);
    if (res) return { text: res.data, format: 'qr_code' };
    return null;
  }

  async function handleImageFile(file) {
    if (!file) return;
    const bmp = await createImageBitmap(file);
    const res = await decodeSource(bmp);
    if (res) showParsed(res.text, res.format);
    else toast('No QR or barcode detected in image', true);
  }

  bindDropzone(root.querySelector('#qs-drop'), root.querySelector('#qs-file'), ([f]) => handleImageFile(f));

  const onPaste = (e) => {
    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
    if (item) handleImageFile(item.getAsFile());
  };
  window.addEventListener('paste', onPaste);

  function stopCam() {
    cancelAnimationFrame(rafId);
    camStream?.getTracks().forEach((t) => t.stop());
    camStream = null;
    video.classList.add('hidden');
    stopBtn.classList.add('hidden');
  }

  root.querySelector('#qs-cam-btn').addEventListener('click', async () => {
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      video.srcObject = camStream;
      await video.play();
      video.classList.remove('hidden');
      stopBtn.classList.remove('hidden');

      const tick = async () => {
        if (!camStream) return;
        if (video.readyState >= 2) {
          const bmp = await createImageBitmap(video);
          const res = await decodeSource(bmp);
          bmp.close?.();
          if (res) {
            showParsed(res.text, res.format);
            stopCam();
            toast('Scanned successfully!');
            return;
          }
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    } catch (err) {
      toast(err.message, true);
    }
  });
  stopBtn.addEventListener('click', stopCam);
  root.querySelector('#qs-sample-wifi').addEventListener('click', () => showParsed('WIFI:T:WPA;S:Doniel-5G;P:MySecretPass2026;;', 'QR_CODE'));
  root.querySelector('#qs-sample-emv').addEventListener('click', () => showParsed('00020101021226340014com.banglaqr.010112017000000005204541153030505406500.005802BD5913DHAKA MART BD6005DHAKA6304ABCD', 'QR_CODE'));
}

/* ------------------------------------------------------------------
 * 2. Styled QR Studio & Payload Builders
 * ------------------------------------------------------------------ */
export async function renderQrStudio(root) {
  root.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div class="space-y-4">
        <div class="flex flex-wrap gap-2">
          <select id="st-type" class="${INPUT_CLS} !w-auto">
            <option value="url">URL / Text</option>
            <option value="wifi">Wi-Fi Network</option>
            <option value="vcard">vCard Contact</option>
            <option value="upi">UPI / Payment</option>
            <option value="wa">WhatsApp Chat</option>
          </select>
          <select id="st-ecc" class="${INPUT_CLS} !w-auto">
            <option value="M">ECC: M (15%)</option>
            <option value="L">ECC: L (7%)</option>
            <option value="Q">ECC: Q (25%)</option>
            <option value="H" selected>ECC: H (30% - Best for Logo)</option>
          </select>
        </div>

        <div id="st-fields" class="space-y-2.5"></div>

        <div class="grid grid-cols-2 gap-3">
          <label class="text-xs font-medium">Dot Color
            <input id="st-color" type="color" value="#2563eb" class="block w-full h-9 rounded-lg cursor-pointer mt-1">
          </label>
          <label class="text-xs font-medium">Dot Style
            <select id="st-dots" class="${INPUT_CLS} mt-1">
              <option value="rounded" selected>Rounded</option>
              <option value="dots">Dots</option>
              <option value="classy-rounded">Classy Rounded</option>
              <option value="square">Square</option>
            </select>
          </label>
        </div>

        <label class="block text-xs font-medium">Center Logo (optional PNG/SVG)
          <input id="st-logo" type="file" accept="image/*" class="mt-1 block w-full text-xs">
        </label>
      </div>

      <div class="flex flex-col items-center justify-center gap-4 p-6 rounded-2xl bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
        <div id="st-canvas-wrap" class="bg-white p-4 rounded-2xl shadow-sm"></div>
        <div class="flex gap-2">
          <button id="st-dl-png" class="${BTN_PRIMARY}">Download PNG</button>
          <button id="st-dl-svg" class="${BTN_SECONDARY}">Download SVG</button>
        </div>
      </div>
    </div>
  `;

  const QRCodeStyling = (await import('https://esm.sh/qr-code-styling@1.6.0-rc.1')).default;
  let logoUrl = '';
  const qr = new QRCodeStyling({
    width: 260,
    height: 260,
    data: 'https://machangdoniel.github.io/utility/',
    dotsOptions: { color: '#2563eb', type: 'rounded' },
    backgroundOptions: { color: '#ffffff' },
    qrOptions: { errorCorrectionLevel: 'H' },
    imageOptions: { crossOrigin: 'anonymous', margin: 6 }
  });
  qr.append(root.querySelector('#st-canvas-wrap'));

  const typeEl = root.querySelector('#st-type');
  const fieldsEl = root.querySelector('#st-fields');

  function buildPayload() {
    const t = typeEl.value;
    const g = (id) => root.querySelector(`#${id}`)?.value || '';
    if (t === 'wifi') return `WIFI:T:${g('f-sec')};S:${g('f-ssid')};P:${g('f-pass')};;`;
    if (t === 'vcard') return `BEGIN:VCARD\nVERSION:3.0\nFN:${g('f-name')}\nTEL:${g('f-tel')}\nEMAIL:${g('f-email')}\nEND:VCARD`;
    if (t === 'upi') return `upi://pay?pa=${encodeURIComponent(g('f-vpa'))}&pn=${encodeURIComponent(g('f-pn'))}&am=${encodeURIComponent(g('f-am'))}&cu=INR`;
    if (t === 'wa') return `https://wa.me/${g('f-wa').replace(/\D/g, '')}?text=${encodeURIComponent(g('f-msg'))}`;
    return g('f-url') || 'https://machangdoniel.github.io/utility/';
  }

  function updateQr() {
    qr.update({
      data: buildPayload(),
      image: logoUrl || undefined,
      qrOptions: { errorCorrectionLevel: root.querySelector('#st-ecc').value },
      dotsOptions: { color: root.querySelector('#st-color').value, type: root.querySelector('#st-dots').value }
    });
  }

  function renderFields() {
    const t = typeEl.value;
    if (t === 'wifi') {
      fieldsEl.innerHTML = `
        <input id="f-ssid" placeholder="Wi-Fi SSID" value="Home-5G" class="${INPUT_CLS}">
        <select id="f-sec" class="${INPUT_CLS}"><option value="WPA">WPA/WPA2</option><option value="WEP">WEP</option><option value="nopass">Open</option></select>
        <input id="f-pass" placeholder="Password" class="${INPUT_CLS}">`;
    } else if (t === 'vcard') {
      fieldsEl.innerHTML = `
        <input id="f-name" placeholder="Full Name" value="Doniel Tripura" class="${INPUT_CLS}">
        <input id="f-tel" placeholder="Phone Number" class="${INPUT_CLS}">
        <input id="f-email" placeholder="Email Address" class="${INPUT_CLS}">`;
    } else if (t === 'upi') {
      fieldsEl.innerHTML = `
        <input id="f-vpa" placeholder="UPI ID (name@bank)" class="${INPUT_CLS}">
        <input id="f-pn" placeholder="Payee Name" class="${INPUT_CLS}">
        <input id="f-am" type="number" placeholder="Amount (optional)" class="${INPUT_CLS}">`;
    } else if (t === 'wa') {
      fieldsEl.innerHTML = `
        <input id="f-wa" placeholder="Phone with country code (e.g. 8801...)" class="${INPUT_CLS}">
        <input id="f-msg" placeholder="Pre-filled message" class="${INPUT_CLS}">`;
    } else {
      fieldsEl.innerHTML = `<input id="f-url" value="https://machangdoniel.github.io/utility/" placeholder="Enter URL or text" class="${INPUT_CLS}">`;
    }
    fieldsEl.querySelectorAll('input,select').forEach((el) => el.addEventListener('input', updateQr));
    updateQr();
  }

  typeEl.addEventListener('change', renderFields);
  root.querySelector('#st-ecc').addEventListener('change', updateQr);
  root.querySelector('#st-color').addEventListener('input', updateQr);
  root.querySelector('#st-dots').addEventListener('change', updateQr);
  root.querySelector('#st-logo').addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (f) { logoUrl = URL.createObjectURL(f); updateQr(); }
  });
  root.querySelector('#st-dl-png').addEventListener('click', () => qr.download({ name: 'qr-styled', extension: 'png' }));
  root.querySelector('#st-dl-svg').addEventListener('click', () => qr.download({ name: 'qr-styled', extension: 'svg' }));

  renderFields();
}

/* ------------------------------------------------------------------
 * 3. Zero-Server Self-Contained File-in-URL (CompressionStream)
 * ------------------------------------------------------------------ */
export async function renderSelfContainedLink(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <p class="text-xs text-slate-500">Compresses your text/JSON/Markdown with browser-native <code>CompressionStream (gzip)</code> directly into the URL <code>#data=</code> fragment. Anyone opening the link decodes it locally—zero database required.</p>
      <textarea id="sc-text" rows="10" class="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 font-mono text-xs sm:text-sm" placeholder="Paste text, Markdown, or JSON here..."></textarea>
      <div class="flex flex-wrap gap-2">
        <button id="sc-gen" class="${BTN_PRIMARY}">Generate Shareable URL</button>
        <button id="sc-copy" class="${BTN_SECONDARY}">Copy URL</button>
      </div>
      <input id="sc-url" type="text" readonly class="${INPUT_CLS} font-mono text-xs" placeholder="Generated #data=... URL will appear here">
    </div>
  `;

  const textEl = root.querySelector('#sc-text');
  const urlEl = root.querySelector('#sc-url');

  async function compressToB64Url(str) {
    const cs = new CompressionStream('gzip');
    const writer = cs.writable.getWriter();
    writer.write(new TextEncoder().encode(str));
    writer.close();
    const buf = await new Response(cs.readable).arrayBuffer();
    const bin = String.fromCharCode(...new Uint8Array(buf));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  async function decompressFromB64Url(b64) {
    const pad = b64.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(pad + '='.repeat((4 - (pad.length % 4)) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const ds = new DecompressionStream('gzip');
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    return new Response(ds.readable).text();
  }

  if (window.location.hash.startsWith('#data=')) {
    try {
      const payload = window.location.hash.slice(6);
      textEl.value = await decompressFromB64Url(payload);
      toast('Decoded self-contained URL payload!');
    } catch {
      toast('Could not decode URL payload', true);
    }
  }

  root.querySelector('#sc-gen').addEventListener('click', async () => {
    const encoded = await compressToB64Url(textEl.value);
    const fullUrl = `${window.location.origin}${window.location.pathname}#data=${encoded}`;
    urlEl.value = fullUrl;
    window.history.replaceState(null, '', `#data=${encoded}`);
    toast(`URL generated (${encoded.length} chars)`);
  });

  root.querySelector('#sc-copy').addEventListener('click', async () => {
    if (!urlEl.value) return;
    await navigator.clipboard.writeText(urlEl.value);
    toast('Copied self-contained URL');
  });
}
