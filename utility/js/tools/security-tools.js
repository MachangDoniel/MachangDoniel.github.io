import { BTN_PRIMARY, BTN_SECONDARY, INPUT_CLS, bindDropzone, downloadBlob, formatBytes, toast } from '../utils.js';

/* ------------------------------------------------------------------
 * 1. In-Browser AES-256-GCM File Encryptor / Decryptor
 * ------------------------------------------------------------------ */
export function renderFileEncryptor(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap gap-3 items-center">
        <input id="enc-pass" type="password" placeholder="Enter strong encryption password..." class="${INPUT_CLS} flex-1 min-w-[220px]">
        <select id="enc-mode" class="${INPUT_CLS} !w-auto">
          <option value="encrypt">Encrypt File → .enc</option>
          <option value="decrypt">Decrypt .enc → Original</option>
        </select>
      </div>
      <div id="enc-drop" class="dropzone rounded-2xl p-8 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop any file (or .enc file) to encrypt/decrypt locally</p>
        <p class="text-xs text-slate-500 mt-1">Uses hardware-accelerated Web Crypto API (PBKDF2 + AES-256-GCM)</p>
        <input id="enc-file" type="file" class="hidden">
      </div>
      <div id="enc-status" class="text-xs font-mono text-slate-500"></div>
    </div>
  `;

  async function deriveKey(password, salt) {
    const baseKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  const status = root.querySelector('#enc-status');

  bindDropzone(root.querySelector('#enc-drop'), root.querySelector('#enc-file'), async ([file]) => {
    if (!file) return;
    status.textContent = `Loaded: ${file.name} (${formatBytes(file.size)})`;
    const pass = root.querySelector('#enc-pass').value;
    if (!pass) return toast('Enter a password first', true);
    const mode = root.querySelector('#enc-mode').value;

    try {
      if (mode === 'encrypt') {
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const key = await deriveKey(pass, salt);
        const nameBytes = new TextEncoder().encode(file.name);
        const plain = new Uint8Array(await file.arrayBuffer());
        const payload = new Uint8Array(2 + nameBytes.length + plain.length);
        new DataView(payload.buffer).setUint16(0, nameBytes.length);
        payload.set(nameBytes, 2);
        payload.set(plain, 2 + nameBytes.length);

        const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, payload));
        const out = new Uint8Array(16 + 12 + cipher.length);
        out.set(salt, 0);
        out.set(iv, 16);
        out.set(cipher, 28);
        downloadBlob(new Blob([out], { type: 'application/octet-stream' }), `${file.name}.enc`);
        status.textContent = `Encrypted ${file.name} (${formatBytes(out.length)})`;
      } else {
        const raw = new Uint8Array(await file.arrayBuffer());
        const salt = raw.slice(0, 16);
        const iv = raw.slice(16, 28);
        const cipher = raw.slice(28);
        const key = await deriveKey(pass, salt);
        const decrypted = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher));
        const nameLen = new DataView(decrypted.buffer).getUint16(0);
        const origName = new TextDecoder().decode(decrypted.slice(2, 2 + nameLen));
        const origData = decrypted.slice(2 + nameLen);
        downloadBlob(new Blob([origData]), origName || 'decrypted-file');
        status.textContent = `Decrypted → ${origName} (${formatBytes(origData.length)})`;
      }
    } catch {
      status.textContent = 'Decryption failed — wrong password or corrupted .enc file.';
      toast('Operation failed', true);
    }
  });
}

/* ------------------------------------------------------------------
 * 2. PNG LSB Steganography (Hide & Extract Text)
 * ------------------------------------------------------------------ */
export function renderSteganography(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <textarea id="sg-text" rows="3" class="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 font-mono text-xs sm:text-sm" placeholder="Secret message to hide (leave blank if extracting)..."></textarea>
      <div class="flex flex-wrap gap-2">
        <select id="sg-mode" class="${INPUT_CLS} !w-auto">
          <option value="hide">Hide Message in Image → PNG</option>
          <option value="extract">Extract Hidden Message from PNG</option>
        </select>
      </div>
      <div id="sg-drop" class="dropzone rounded-2xl p-8 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop a PNG/JPG to hide text, or a stego PNG to extract</p>
        <input id="sg-file" type="file" accept="image/*" class="hidden">
      </div>
      <div id="sg-file-info" class="hidden text-xs font-mono text-slate-500"></div>
      <div id="sg-out" class="text-xs font-mono p-3 rounded-xl bg-slate-100 dark:bg-slate-900 hidden break-all"></div>
    </div>
  `;

  const outEl = root.querySelector('#sg-out');

  bindDropzone(root.querySelector('#sg-drop'), root.querySelector('#sg-file'), async ([file]) => {
    if (!file) return;
    const fInfo = root.querySelector('#sg-file-info');
    fInfo.textContent = `Loaded: ${file.name} (${formatBytes(file.size)})`;
    fInfo.classList.remove('hidden');
    const bmp = await createImageBitmap(file);
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(bmp, 0, 0);
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const d = img.data;

    if (root.querySelector('#sg-mode').value === 'hide') {
      const msgBytes = new TextEncoder().encode(root.querySelector('#sg-text').value);
      const totalBits = (4 + msgBytes.length) * 8;
      if (totalBits > (d.length / 4) * 3) return toast('Image too small for this message', true);

      const header = new Uint8Array(4);
      new DataView(header.buffer).setUint32(0, msgBytes.length);
      const payload = new Uint8Array(4 + msgBytes.length);
      payload.set(header, 0);
      payload.set(msgBytes, 4);

      let bitIdx = 0;
      for (let i = 0; i < d.length && bitIdx < totalBits; i++) {
        if ((i + 1) % 4 === 0) continue; // skip alpha channel
        const byteIdx = Math.floor(bitIdx / 8);
        const bit = (payload[byteIdx] >> (7 - (bitIdx % 8))) & 1;
        d[i] = (d[i] & 0xfe) | bit;
        bitIdx++;
      }
      ctx.putImageData(img, 0, 0);
      c.toBlob((blob) => downloadBlob(blob, 'stego.png'), 'image/png');
      toast('Hidden message embedded in stego.png');
    } else {
      const readBits = (count, offsetBits = 0) => {
        const bytes = new Uint8Array(Math.ceil(count / 8));
        let bitIdx = 0;
        let seen = 0;
        for (let i = 0; i < d.length && bitIdx < count; i++) {
          if ((i + 1) % 4 === 0) continue;
          if (seen++ < offsetBits) continue;
          const bit = d[i] & 1;
          bytes[Math.floor(bitIdx / 8)] |= bit << (7 - (bitIdx % 8));
          bitIdx++;
        }
        return bytes;
      };
      const len = new DataView(readBits(32, 0).buffer).getUint32(0);
      if (len <= 0 || len > 500000) {
        outEl.textContent = 'No valid hidden message found.';
        outEl.classList.remove('hidden');
        return;
      }
      const msg = new TextDecoder().decode(readBits(len * 8, 32));
      outEl.textContent = `Extracted Message: ${msg}`;
      outEl.classList.remove('hidden');
    }
  });
}

/* ------------------------------------------------------------------
 * 3. Client-Side TOTP / 2FA Authenticator
 * ------------------------------------------------------------------ */
export function renderTotpTool(root) {
  root.innerHTML = `
    <div class="space-y-4 max-w-lg">
      <label class="block text-xs font-semibold text-slate-500">Base32 2FA Secret Key</label>
      <input id="totp-secret" type="text" value="JBSWY3DPEHPK3PXP" class="${INPUT_CLS} font-mono uppercase">
      <div class="p-6 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div>
          <div id="totp-code" class="text-4xl font-extrabold font-mono tracking-widest text-blue-600 dark:text-blue-400">------</div>
          <div id="totp-timer" class="text-xs font-mono text-slate-500 mt-1">Refreshing in --s</div>
        </div>
        <button id="totp-copy" class="${BTN_PRIMARY}">Copy Code</button>
      </div>
    </div>
  `;

  function base32ToBytes(b32) {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    const clean = b32.toUpperCase().replace(/[^A-Z2-7]/g, '');
    let bits = '';
    for (const c of clean) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
    const out = new Uint8Array(Math.floor(bits.length / 8));
    for (let i = 0; i < out.length; i++) out[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
    return out;
  }

  async function updateCode() {
    const secret = root.querySelector('#totp-secret')?.value;
    const codeEl = root.querySelector('#totp-code');
    const timerEl = root.querySelector('#totp-timer');
    if (!codeEl || !timerEl) return;

    const epoch = Math.floor(Date.now() / 1000);
    const rem = 30 - (epoch % 30);
    timerEl.textContent = `Refreshing in ${rem}s`;

    try {
      const keyBytes = base32ToBytes(secret);
      const counter = Math.floor(epoch / 30);
      const buf = new ArrayBuffer(8);
      new DataView(buf).setUint32(4, counter);
      const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
      const hmac = new Uint8Array(await crypto.subtle.sign('HMAC', key, buf));
      const offset = hmac[hmac.length - 1] & 0x0f;
      const bin = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
      codeEl.textContent = String(bin % 1000000).padStart(6, '0');
    } catch {
      codeEl.textContent = 'INVALID';
    }
  }

  const iv = setInterval(() => {
    if (!document.body.contains(root)) return clearInterval(iv);
    updateCode();
  }, 1000);

  root.querySelector('#totp-secret').addEventListener('input', updateCode);
  root.querySelector('#totp-copy').addEventListener('click', async () => {
    await navigator.clipboard.writeText(root.querySelector('#totp-code').textContent);
    toast('Copied 2FA code');
  });
  updateCode();
}

/* ------------------------------------------------------------------
 * 4. Password Entropy & HaveIBeenPwned k-Anonymity Check
 * ------------------------------------------------------------------ */
export function renderPasswordBreach(root) {
  root.innerHTML = `
    <div class="space-y-4 max-w-xl">
      <div class="flex gap-2">
        <input id="hb-pass" type="password" placeholder="Type password to test locally..." class="${INPUT_CLS} flex-1">
        <button id="hb-check" class="${BTN_PRIMARY}">Check Breaches</button>
      </div>
      <div id="hb-entropy" class="text-xs font-mono text-slate-500">Entropy: 0 bits</div>
      <div id="hb-result" class="hidden p-4 rounded-xl text-sm font-medium border"></div>
      <p class="text-xs text-slate-500">Privacy guarantee: Only the first 5 characters of the SHA-1 hash are sent to HaveIBeenPwned's k-Anonymity API; your password never leaves your browser.</p>
    </div>
  `;

  const passEl = root.querySelector('#hb-pass');
  const entEl = root.querySelector('#hb-entropy');
  const resEl = root.querySelector('#hb-result');

  passEl.addEventListener('input', () => {
    const p = passEl.value;
    let pool = 0;
    if (/[a-z]/.test(p)) pool += 26;
    if (/[A-Z]/.test(p)) pool += 26;
    if (/[0-9]/.test(p)) pool += 10;
    if (/[^a-zA-Z0-9]/.test(p)) pool += 32;
    const bits = p.length && pool ? Math.round(p.length * Math.log2(pool)) : 0;
    const rating = bits < 40 ? 'Weak' : bits < 65 ? 'Moderate' : bits < 85 ? 'Strong' : 'Very Strong';
    entEl.textContent = `Entropy: ~${bits} bits (${rating})`;
  });

  root.querySelector('#hb-check').addEventListener('click', async () => {
    const p = passEl.value;
    if (!p) return;
    const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(p));
    const hex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const prefix = hex.slice(0, 5);
    const suffix = hex.slice(5);

    const resp = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`);
    const text = await resp.text();
    const match = text.split('\n').find((line) => line.startsWith(suffix));
    resEl.classList.remove('hidden');
    if (match) {
      const count = Number(match.split(':')[1]).toLocaleString();
      resEl.className = 'p-4 rounded-xl text-sm font-medium border bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300';
      resEl.textContent = `Exposed! This password appeared ${count} times in known data breaches.`;
    } else {
      resEl.className = 'p-4 rounded-xl text-sm font-medium border bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300';
      resEl.textContent = 'Clean! Not found in HaveIBeenPwned breach corpus.';
    }
  });
}
