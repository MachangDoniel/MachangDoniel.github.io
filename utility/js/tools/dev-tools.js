import { BTN_PRIMARY, BTN_SECONDARY, INPUT_CLS, bindDropzone, downloadBlob, escapeHtml, formatBytes, toast } from '../utils.js';

const TEXTAREA_CLS = 'w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 font-mono text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40';

/* ------------------------------------------------------------------
 * 1. JSON / YAML / XML Formatter & Validator
 * ------------------------------------------------------------------ */
export async function renderDataFormatter(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center gap-2">
        <select id="fmt-mode" class="${INPUT_CLS} !w-auto">
          <option value="json">JSON</option>
          <option value="yaml">YAML</option>
          <option value="xml">XML</option>
        </select>
        <button id="fmt-pretty" class="${BTN_PRIMARY}">Format / Validate</button>
        <button id="fmt-minify" class="${BTN_SECONDARY}">Minify</button>
        <button id="fmt-to-json" class="${BTN_SECONDARY}">→ JSON</button>
        <button id="fmt-to-yaml" class="${BTN_SECONDARY}">→ YAML</button>
        <button id="fmt-sample" class="${BTN_SECONDARY}">Sample</button>
        <button id="fmt-copy" class="${BTN_SECONDARY} ml-auto">Copy Output</button>
      </div>
      <div id="fmt-status" class="text-xs font-mono px-3 py-2 rounded-lg hidden"></div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div>
          <label class="block text-xs font-semibold text-slate-500 mb-1.5">Input</label>
          <textarea id="fmt-in" rows="14" class="${TEXTAREA_CLS}" placeholder='{"hello": "world", "items": [1, 2, 3]}'></textarea>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-500 mb-1.5">Output</label>
          <textarea id="fmt-out" rows="14" readonly class="${TEXTAREA_CLS}"></textarea>
        </div>
      </div>
    </div>
  `;

  const modeEl = root.querySelector('#fmt-mode');
  const inEl = root.querySelector('#fmt-in');
  const outEl = root.querySelector('#fmt-out');
  const statusEl = root.querySelector('#fmt-status');
  let yamlMod = null;

  async function getYaml() {
    if (!yamlMod) yamlMod = await import('https://esm.sh/js-yaml@4.1.0');
    return yamlMod;
  }

  function showStatus(msg, ok = true) {
    statusEl.textContent = msg;
    statusEl.className = `text-xs font-mono px-3 py-2 rounded-lg ${ok ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300' : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'}`;
    statusEl.classList.remove('hidden');
  }

  function formatXml(xml) {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const err = doc.querySelector('parsererror');
    if (err) throw new Error(err.textContent.split('\n')[0] || 'Invalid XML');
    const reg = /(>)(<)(\/*)/g;
    let formatted = '';
    let pad = 0;
    const raw = xml.replace(/>\s+</g, '><').replace(reg, '$1\n$2$3');
    raw.split('\n').forEach((node) => {
      let indent = 0;
      if (node.match(/.+<\/\w[^>]*>$/)) indent = 0;
      else if (node.match(/^<\/\w/)) { if (pad > 0) pad -= 1; }
      else if (node.match(/^<\w([^>]*[^/])?>.*$/)) indent = 1;
      formatted += `${'  '.repeat(pad)}${node}\n`;
      pad += indent;
    });
    return formatted.trim();
  }

  root.querySelector('#fmt-pretty').addEventListener('click', async () => {
    try {
      const m = modeEl.value;
      const v = inEl.value.trim();
      if (!v) return;
      if (m === 'json') {
        outEl.value = JSON.stringify(JSON.parse(v), null, 2);
      } else if (m === 'yaml') {
        const y = await getYaml();
        outEl.value = y.dump(y.load(v), { indent: 2 });
      } else {
        outEl.value = formatXml(v);
      }
      showStatus(`Valid ${m.toUpperCase()} formatted successfully`);
    } catch (e) {
      showStatus(e.message, false);
    }
  });

  root.querySelector('#fmt-minify').addEventListener('click', () => {
    try {
      const m = modeEl.value;
      const v = inEl.value.trim();
      if (!v) return;
      if (m === 'json') outEl.value = JSON.stringify(JSON.parse(v));
      else if (m === 'xml') outEl.value = v.replace(/>\s+</g, '><').trim();
      else outEl.value = v;
      showStatus('Minified');
    } catch (e) {
      showStatus(e.message, false);
    }
  });

  root.querySelector('#fmt-to-json').addEventListener('click', async () => {
    try {
      const v = inEl.value.trim();
      if (!v) return;
      if (modeEl.value === 'yaml') {
        const y = await getYaml();
        outEl.value = JSON.stringify(y.load(v), null, 2);
        showStatus('Converted YAML → JSON');
      } else if (modeEl.value === 'json') {
        outEl.value = JSON.stringify(JSON.parse(v), null, 2);
      } else {
        throw new Error('Use YAML or JSON input for → JSON');
      }
    } catch (e) {
      showStatus(e.message, false);
    }
  });

  root.querySelector('#fmt-to-yaml').addEventListener('click', async () => {
    try {
      const v = inEl.value.trim();
      if (!v) return;
      const y = await getYaml();
      const obj = modeEl.value === 'json' ? JSON.parse(v) : y.load(v);
      outEl.value = y.dump(obj, { indent: 2 });
      showStatus('Converted → YAML');
    } catch (e) {
      showStatus(e.message, false);
    }
  });

  root.querySelector('#fmt-sample').addEventListener('click', () => {
    modeEl.value = 'json';
    inEl.value = JSON.stringify({ name: 'DT Utilities', clientSide: true, engines: ['Wasm', 'WebGPU', 'SubtleCrypto'], version: 2 }, null, 2);
    root.querySelector('#fmt-pretty').click();
  });

  root.querySelector('#fmt-copy').addEventListener('click', async () => {
    await navigator.clipboard.writeText(outEl.value);
    toast('Copied output to clipboard');
  });
}

/* ------------------------------------------------------------------
 * 2. JWT Decoder & Base64 / URL Codec
 * ------------------------------------------------------------------ */
export function renderJwtAndCodec(root) {
  root.innerHTML = `
    <div class="space-y-6">
      <!-- JWT -->
      <div class="space-y-3">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-bold text-sm uppercase tracking-wider text-slate-500">JWT Token Debugger (jwt.io style)</h3>
          <button id="jwt-sample" class="${BTN_SECONDARY} !py-1 !px-2.5 !text-xs">Try Sample JWT</button>
        </div>
        <textarea id="jwt-in" rows="3" class="${TEXTAREA_CLS}" placeholder="Paste JWT token (eyJhbGciOi...)"></textarea>
        <div id="jwt-colored" class="hidden p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 font-mono text-xs break-all"></div>
        <div id="jwt-meta" class="text-xs font-mono hidden"></div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label class="block text-xs font-semibold text-rose-500 mb-1">Header</label>
            <pre id="jwt-header" class="${TEXTAREA_CLS} min-h-[120px] overflow-auto"></pre>
          </div>
          <div>
            <label class="block text-xs font-semibold text-purple-500 mb-1">Payload</label>
            <pre id="jwt-payload" class="${TEXTAREA_CLS} min-h-[120px] overflow-auto"></pre>
          </div>
        </div>
      </div>

      <hr class="border-slate-200 dark:border-slate-800">

      <!-- Base64 & URL -->
      <div class="space-y-3">
        <h3 class="font-bold text-sm uppercase tracking-wider text-slate-500">Base64 & URL Encoder / Decoder</h3>
        <div class="flex flex-wrap gap-2">
          <button id="b64-enc" class="${BTN_PRIMARY}">Base64 Encode</button>
          <button id="b64-dec" class="${BTN_SECONDARY}">Base64 Decode</button>
          <button id="url-enc" class="${BTN_SECONDARY}">URL Encode</button>
          <button id="url-dec" class="${BTN_SECONDARY}">URL Decode</button>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <textarea id="codec-in" rows="5" class="${TEXTAREA_CLS}" placeholder="Input text..."></textarea>
          <textarea id="codec-out" rows="5" readonly class="${TEXTAREA_CLS}" placeholder="Result..."></textarea>
        </div>
      </div>
    </div>
  `;

  const jwtIn = root.querySelector('#jwt-in');
  const jwtColored = root.querySelector('#jwt-colored');
  const jwtHeader = root.querySelector('#jwt-header');
  const jwtPayload = root.querySelector('#jwt-payload');
  const jwtMeta = root.querySelector('#jwt-meta');

  function b64UrlDecode(str) {
    const pad = str.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(pad + '='.repeat((4 - (pad.length % 4)) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  function decodeJwt() {
    const raw = jwtIn.value.trim();
    if (!raw) {
      jwtHeader.textContent = '';
      jwtPayload.textContent = '';
      jwtMeta.classList.add('hidden');
      jwtColored.classList.add('hidden');
      return;
    }
    try {
      const parts = raw.split('.');
      if (parts.length < 2) throw new Error('Invalid JWT format');
      jwtColored.innerHTML = `<span class="text-rose-500">${escapeHtml(parts[0])}</span>.<span class="text-purple-500">${escapeHtml(parts[1])}</span>${parts[2] ? `.<span class="text-cyan-500">${escapeHtml(parts[2])}</span>` : ''}`;
      jwtColored.classList.remove('hidden');
      const h = JSON.parse(b64UrlDecode(parts[0]));
      const p = JSON.parse(b64UrlDecode(parts[1]));
      jwtHeader.textContent = JSON.stringify(h, null, 2);
      jwtPayload.textContent = JSON.stringify(p, null, 2);
      if (p.exp) {
        const expDate = new Date(p.exp * 1000);
        const expired = Date.now() > expDate.getTime();
        jwtMeta.textContent = `exp: ${expDate.toLocaleString()} (${expired ? 'EXPIRED' : 'VALID'})`;
        jwtMeta.className = `text-xs font-mono px-3 py-1.5 rounded-lg inline-block ${expired ? 'bg-red-50 dark:bg-red-950/50 text-red-600' : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600'}`;
        jwtMeta.classList.remove('hidden');
      } else {
        jwtMeta.classList.add('hidden');
      }
    } catch (e) {
      jwtHeader.textContent = e.message;
      jwtPayload.textContent = '';
      jwtMeta.classList.add('hidden');
      jwtColored.classList.add('hidden');
    }
  }

  jwtIn.addEventListener('input', decodeJwt);
  root.querySelector('#jwt-sample').addEventListener('click', () => {
    jwtIn.value = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkRvbmllbCBUcmlwdXJhIiwicm9sZSI6ImFkbWluIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjE5OTk5OTk5OTl9.signature_placeholder';
    decodeJwt();
  });

  const cIn = root.querySelector('#codec-in');
  const cOut = root.querySelector('#codec-out');
  root.querySelector('#b64-enc').addEventListener('click', () => {
    const bytes = new TextEncoder().encode(cIn.value);
    cOut.value = btoa(String.fromCharCode(...bytes));
  });
  root.querySelector('#b64-dec').addEventListener('click', () => {
    try {
      const bin = atob(cIn.value.trim());
      cOut.value = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    } catch {
      toast('Invalid Base64 string', true);
    }
  });
  root.querySelector('#url-enc').addEventListener('click', () => { cOut.value = encodeURIComponent(cIn.value); });
  root.querySelector('#url-dec').addEventListener('click', () => {
    try { cOut.value = decodeURIComponent(cIn.value); } catch { toast('Invalid URL encoding', true); }
  });
}

/* ------------------------------------------------------------------
 * 3. Regex Tester with Live Highlighting
 * ------------------------------------------------------------------ */
export function renderRegexTester(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap gap-2 items-center">
        <div class="flex-1 min-w-[220px] flex items-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3">
          <span class="text-slate-400 font-mono">/</span>
          <input id="rx-pattern" type="text" value="([a-z0-9._%+-]+)@([a-z0-9.-]+\\.[a-z]{2,})" class="w-full px-2 py-2.5 bg-transparent font-mono text-sm focus:outline-none">
          <span class="text-slate-400 font-mono">/</span>
        </div>
        <input id="rx-flags" type="text" value="gi" class="${INPUT_CLS} !w-24 font-mono text-center" placeholder="flags">
        <span id="rx-count" class="text-xs font-mono px-3 py-2 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-300">0 matches</span>
      </div>
      <textarea id="rx-text" rows="5" class="${TEXTAREA_CLS}">Contact doniel@example.com or support@machangdoniel.github.io for info.</textarea>
      <div>
        <label class="block text-xs font-semibold text-slate-500 mb-1.5">Highlighted Matches</label>
        <div id="rx-highlight" class="${TEXTAREA_CLS} min-h-[90px] whitespace-pre-wrap break-words"></div>
      </div>
      <div id="rx-groups" class="text-xs font-mono space-y-1"></div>
    </div>
  `;

  const patEl = root.querySelector('#rx-pattern');
  const flagEl = root.querySelector('#rx-flags');
  const textEl = root.querySelector('#rx-text');
  const hiEl = root.querySelector('#rx-highlight');
  const countEl = root.querySelector('#rx-count');
  const groupsEl = root.querySelector('#rx-groups');

  function run() {
    const text = textEl.value;
    try {
      const flags = flagEl.value.includes('g') ? flagEl.value : `${flagEl.value}g`;
      const re = new RegExp(patEl.value, flags);
      const matches = [...text.matchAll(re)];
      countEl.textContent = `${matches.length} match${matches.length === 1 ? '' : 'es'}`;

      let out = '';
      let last = 0;
      matches.forEach((m) => {
        if (!m[0].length) return;
        out += escapeHtml(text.slice(last, m.index));
        out += `<mark class="bg-amber-300/60 dark:bg-amber-500/40 text-inherit rounded px-0.5">${escapeHtml(m[0])}</mark>`;
        last = m.index + m[0].length;
      });
      out += escapeHtml(text.slice(last));
      hiEl.innerHTML = out || escapeHtml(text);

      groupsEl.innerHTML = matches.slice(0, 15).map((m, idx) =>
        `<div class="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-900">Match #${idx + 1}: <b>${escapeHtml(m[0])}</b> ${m.length > 1 ? `| Groups: ${m.slice(1).map((g) => escapeHtml(g ?? '')).join(', ')}` : ''}</div>`
      ).join('');
    } catch (e) {
      countEl.textContent = 'Invalid Regex';
      hiEl.textContent = e.message;
      groupsEl.innerHTML = '';
    }
  }

  [patEl, flagEl, textEl].forEach((el) => el.addEventListener('input', run));
  run();
}

/* ------------------------------------------------------------------
 * 4. JSON to Swift / Kotlin / TypeScript Model Generator
 * ------------------------------------------------------------------ */
export function renderModelGen(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center gap-2">
        <input id="mg-name" type="text" value="UserProfile" class="${INPUT_CLS} !w-44 font-mono" placeholder="Root Type Name">
        <select id="mg-lang" class="${INPUT_CLS} !w-44">
          <option value="swift">Swift (Codable)</option>
          <option value="kotlin">Kotlin (data class)</option>
          <option value="ts">TypeScript (interface)</option>
        </select>
        <button id="mg-run" class="${BTN_PRIMARY}">Generate</button>
        <button id="mg-copy" class="${BTN_SECONDARY} ml-auto">Copy Code</button>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <textarea id="mg-in" rows="14" class="${TEXTAREA_CLS}">{
  "id": 101,
  "name": "Doniel Tripura",
  "isVerified": true,
  "rating": 4.9,
  "tags": ["swift", "ios", "wasm"],
  "meta": { "city": "Dhaka", "country": "BD" }
}</textarea>
        <textarea id="mg-out" rows="14" readonly class="${TEXTAREA_CLS}"></textarea>
      </div>
    </div>
  `;

  const pascal = (s) => s.replace(/(^\w|[_-]\w)/g, (m) => m.replace(/[_-]/, '').toUpperCase());
  const camel = (s) => {
    const p = pascal(s);
    return p.charAt(0).toLowerCase() + p.slice(1);
  };

  function generateModels(obj, rootName, lang) {
    const structs = [];
    function inferType(val, key) {
      if (val === null || val === undefined) return lang === 'ts' ? 'unknown' : lang === 'swift' ? 'String?' : 'Any?';
      if (Array.isArray(val)) {
        const inner = val.length ? inferType(val[0], key.replace(/s$/, '') || 'Item') : (lang === 'ts' ? 'unknown' : 'Any');
        if (lang === 'swift') return `[${inner}]`;
        if (lang === 'kotlin') return `List<${inner}>`;
        return `${inner}[]`;
      }
      if (typeof val === 'object') {
        const subName = pascal(key);
        buildStruct(val, subName);
        return subName;
      }
      if (typeof val === 'number') {
        if (lang === 'ts') return 'number';
        return Number.isInteger(val) ? 'Int' : 'Double';
      }
      if (typeof val === 'boolean') return lang === 'ts' ? 'boolean' : lang === 'swift' ? 'Bool' : 'Boolean';
      return lang === 'ts' ? 'string' : 'String';
    }

    function buildStruct(o, name) {
      const entries = Object.entries(o);
      if (lang === 'swift') {
        const fields = entries.map(([k, v]) => `    let ${camel(k)}: ${inferType(v, k)}`).join('\n');
        structs.push(`struct ${name}: Codable {\n${fields}\n}`);
      } else if (lang === 'kotlin') {
        const fields = entries.map(([k, v]) => `    val ${camel(k)}: ${inferType(v, k)}`).join(',\n');
        structs.push(`data class ${name}(\n${fields}\n)`);
      } else {
        const fields = entries.map(([k, v]) => `  ${k}: ${inferType(v, k)};`).join('\n');
        structs.push(`export interface ${name} {\n${fields}\n}`);
      }
    }

    buildStruct(obj, rootName || 'RootModel');
    return structs.join('\n\n');
  }

  const run = () => {
    try {
      const obj = JSON.parse(root.querySelector('#mg-in').value);
      const name = root.querySelector('#mg-name').value.trim() || 'RootModel';
      const lang = root.querySelector('#mg-lang').value;
      root.querySelector('#mg-out').value = generateModels(obj, name, lang);
    } catch (e) {
      toast(`Invalid JSON: ${e.message}`, true);
    }
  };

  root.querySelector('#mg-run').addEventListener('click', run);
  root.querySelector('#mg-lang').addEventListener('change', run);
  root.querySelector('#mg-copy').addEventListener('click', async () => {
    await navigator.clipboard.writeText(root.querySelector('#mg-out').value);
    toast('Copied generated model');
  });
  run();
}

/* ------------------------------------------------------------------
 * 5. Side-by-Side Text / Code Diff Checker (Diffchecker.com Style)
 * ------------------------------------------------------------------ */
export function renderDiffChecker(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label class="block text-xs font-semibold text-slate-500 mb-1.5">Original Text</label>
          <textarea id="diff-a" rows="7" class="${TEXTAREA_CLS}">const version = "1.0.0";\nconst mode = "server";\nconsole.log(version);</textarea>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-500 mb-1.5">Modified Text</label>
          <textarea id="diff-b" rows="7" class="${TEXTAREA_CLS}">const version = "2.0.0";\nconst mode = "client-wasm";\nconst offline = true;\nconsole.log(version);</textarea>
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <button id="diff-btn" class="${BTN_PRIMARY}">Compare Side-by-Side</button>
        <div id="diff-stats" class="flex items-center gap-2 text-xs font-mono"></div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950/70 font-mono text-xs max-h-[380px] overflow-y-auto">
        <div id="diff-left" class="border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800"></div>
        <div id="diff-right"></div>
      </div>
    </div>
  `;

  function computeDiff(aLines, bLines) {
    const n = aLines.length, m = bLines.length;
    const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = aLines[i] === bLines[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const res = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (aLines[i] === bLines[j]) { res.push({ type: 'eq', a: aLines[i], b: bLines[j], lnA: i + 1, lnB: j + 1 }); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) { res.push({ type: 'del', a: aLines[i], b: '', lnA: i + 1, lnB: '' }); i++; }
      else { res.push({ type: 'add', a: '', b: bLines[j], lnA: '', lnB: j + 1 }); j++; }
    }
    while (i < n) res.push({ type: 'del', a: aLines[i], b: '', lnA: i + 1, lnB: '' }), i++;
    while (j < m) res.push({ type: 'add', a: '', b: bLines[j], lnA: '', lnB: j + 1 }), j++;
    return res;
  }

  const run = () => {
    const a = root.querySelector('#diff-a').value.split('\n');
    const b = root.querySelector('#diff-b').value.split('\n');
    const diff = computeDiff(a, b);
    const adds = diff.filter((d) => d.type === 'add').length;
    const dels = diff.filter((d) => d.type === 'del').length;
    root.querySelector('#diff-stats').innerHTML = `
      <span class="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">+${adds} additions</span>
      <span class="px-2.5 py-1 rounded-lg bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300">-${dels} removals</span>
    `;
    root.querySelector('#diff-left').innerHTML = diff.map((d) => {
      const cls = d.type === 'del' ? 'diff-removed' : d.type === 'add' ? 'opacity-40' : 'text-slate-600 dark:text-slate-400';
      return `<div class="px-3 py-1 border-b border-slate-200/40 dark:border-slate-800/40 ${cls} whitespace-pre overflow-x-auto"><span class="opacity-50 select-none mr-2 inline-block w-6 text-right">${d.lnA}</span>${d.type === 'del' ? '- ' : '  '}${escapeHtml(d.a)}</div>`;
    }).join('');
    root.querySelector('#diff-right').innerHTML = diff.map((d) => {
      const cls = d.type === 'add' ? 'diff-added' : d.type === 'del' ? 'opacity-40' : 'text-slate-600 dark:text-slate-400';
      return `<div class="px-3 py-1 border-b border-slate-200/40 dark:border-slate-800/40 ${cls} whitespace-pre overflow-x-auto"><span class="opacity-50 select-none mr-2 inline-block w-6 text-right">${d.lnB}</span>${d.type === 'add' ? '+ ' : '  '}${escapeHtml(d.b)}</div>`;
    }).join('');
  };

  root.querySelector('#diff-btn').addEventListener('click', run);
  run();
}

/* ------------------------------------------------------------------
 * 6. Markdown Live Preview, Word Counter & Case Converter
 * ------------------------------------------------------------------ */
export async function renderMarkdownTool(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap gap-1">
          <button data-md-ins="# " class="px-2 py-1 rounded bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold">H1</button>
          <button data-md-wrap="**" class="px-2 py-1 rounded bg-slate-200 dark:bg-slate-800 text-xs font-bold">B</button>
          <button data-md-wrap="*" class="px-2 py-1 rounded bg-slate-200 dark:bg-slate-800 text-xs italic">I</button>
          <button data-md-wrap="\`" class="px-2 py-1 rounded bg-slate-200 dark:bg-slate-800 text-xs font-mono">&lt;/&gt;</button>
          <button data-md-ins="- " class="px-2 py-1 rounded bg-slate-200 dark:bg-slate-800 text-xs font-mono">List</button>
          <span id="md-stats" class="text-xs font-mono text-slate-500 ml-2 self-center">0 words • 0 chars</span>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button data-case="upper" class="${BTN_SECONDARY} !py-1.5 !px-2.5 !text-xs">UPPER</button>
          <button data-case="lower" class="${BTN_SECONDARY} !py-1.5 !px-2.5 !text-xs">lower</button>
          <button data-case="title" class="${BTN_SECONDARY} !py-1.5 !px-2.5 !text-xs">Title Case</button>
          <button data-case="camel" class="${BTN_SECONDARY} !py-1.5 !px-2.5 !text-xs">camelCase</button>
          <button data-case="snake" class="${BTN_SECONDARY} !py-1.5 !px-2.5 !text-xs">snake_case</button>
          <button id="md-print" class="${BTN_PRIMARY} !py-1.5 !px-3 !text-xs">Print / PDF</button>
        </div>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <textarea id="md-in" rows="15" class="${TEXTAREA_CLS}"># DT Utilities\n\nWrite **Markdown** here and preview it *instantly*.\n\n- Zero server uploads\n- Word & character stats\n- Case conversion tools</textarea>
        <div id="md-preview" class="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 overflow-auto max-h-[380px] space-y-2 text-sm leading-relaxed"></div>
      </div>
    </div>
  `;

  const inEl = root.querySelector('#md-in');
  const prevEl = root.querySelector('#md-preview');
  const statsEl = root.querySelector('#md-stats');
  let markedMod = null;

  async function render() {
    const val = inEl.value;
    const words = val.trim() ? val.trim().split(/\s+/).length : 0;
    statsEl.textContent = `${words} words • ${val.length} chars • ${val.split('\n').length} lines`;
    if (!markedMod) {
      markedMod = await import('https://esm.sh/marked@12.0.2');
    }
    prevEl.innerHTML = markedMod.marked.parse(val);
  }

  inEl.addEventListener('input', render);
  root.querySelectorAll('[data-md-wrap]').forEach((b) => {
    b.addEventListener('click', () => {
      const w = b.dataset.mdWrap;
      const s = inEl.selectionStart, e = inEl.selectionEnd;
      const sel = inEl.value.slice(s, e) || 'text';
      inEl.setRangeText(`${w}${sel}${w}`, s, e, 'select');
      render();
    });
  });
  root.querySelectorAll('[data-md-ins]').forEach((b) => {
    b.addEventListener('click', () => {
      const s = inEl.selectionStart;
      inEl.setRangeText(`\n${b.dataset.mdIns}`, s, s, 'end');
      render();
    });
  });
  root.querySelectorAll('[data-case]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = btn.dataset.case;
      const v = inEl.value;
      if (c === 'upper') inEl.value = v.toUpperCase();
      else if (c === 'lower') inEl.value = v.toLowerCase();
      else if (c === 'title') inEl.value = v.replace(/\w\S*/g, (t) => t[0].toUpperCase() + t.slice(1).toLowerCase());
      else if (c === 'camel') inEl.value = v.toLowerCase().replace(/[^a-zA-Z0-9]+(.)/g, (_, chr) => chr.toUpperCase());
      else if (c === 'snake') inEl.value = v.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
      render();
    });
  });
  root.querySelector('#md-print').addEventListener('click', () => window.print());
  render();
}

/* ------------------------------------------------------------------
 * 7. QR Code Generator & Scanner
 * ------------------------------------------------------------------ */
export async function renderQrTool(root) {
  root.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div class="space-y-4">
        <h3 class="font-bold text-sm uppercase tracking-wider text-slate-500">Generate QR Code</h3>
        <input id="qr-text" type="text" value="https://machangdoniel.github.io/utility/" class="${INPUT_CLS}">
        <div class="flex items-center gap-3">
          <canvas id="qr-canvas" class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white p-2"></canvas>
          <div class="space-y-2">
            <button id="qr-dl-png" class="${BTN_PRIMARY}">Download PNG</button>
          </div>
        </div>
      </div>

      <div class="space-y-4">
        <h3 class="font-bold text-sm uppercase tracking-wider text-slate-500">Scan QR / Barcode from Image</h3>
        <div id="qr-drop" class="dropzone rounded-2xl p-6 text-center cursor-pointer">
          <p class="text-sm font-medium">Drop an image containing a QR code or click to browse</p>
          <input id="qr-file" type="file" accept="image/*" class="hidden">
        </div>
        <div id="qr-scan-out" class="${TEXTAREA_CLS} min-h-[80px] break-all">Decoded result will appear here...</div>
      </div>
    </div>
  `;

  const qrText = root.querySelector('#qr-text');
  const canvas = root.querySelector('#qr-canvas');
  const QRCode = await import('https://esm.sh/qrcode@1.5.3');

  const drawQr = () => {
    QRCode.toCanvas(canvas, qrText.value || ' ', { width: 180, margin: 1 }).catch(() => {});
  };
  qrText.addEventListener('input', drawQr);
  drawQr();

  root.querySelector('#qr-dl-png').addEventListener('click', () => {
    canvas.toBlob((blob) => blob && downloadBlob(blob, 'qrcode.png'));
  });

  const scanOut = root.querySelector('#qr-scan-out');
  bindDropzone(root.querySelector('#qr-drop'), root.querySelector('#qr-file'), async ([file]) => {
    if (!file) return;
    const bmp = await createImageBitmap(file);
    if ('BarcodeDetector' in window) {
      const detector = new window.BarcodeDetector();
      const codes = await detector.detect(bmp);
      if (codes.length) {
        scanOut.textContent = codes.map((c) => c.rawValue).join('\n');
        return;
      }
    }
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(bmp, 0, 0);
    const imgData = ctx.getImageData(0, 0, c.width, c.height);
    const jsQR = (await import('https://esm.sh/jsqr@1.4.0')).default;
    const code = jsQR(imgData.data, c.width, c.height);
    scanOut.textContent = code ? code.data : 'No QR code detected in this image.';
  });
}

/* ------------------------------------------------------------------
 * 8. Password, UUID & SubtleCrypto Hash Calculator
 * ------------------------------------------------------------------ */
export function renderSecurityTool(root) {
  root.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div class="space-y-4">
        <h3 class="font-bold text-sm uppercase tracking-wider text-slate-500">Password & UUIDv4 Generator</h3>
        <div class="flex items-center gap-3">
          <label class="text-xs font-medium">Length: <span id="pw-len-val">20</span></label>
          <input id="pw-len" type="range" min="8" max="64" value="20" class="flex-1">
        </div>
        <div class="flex gap-2">
          <button id="pw-gen" class="${BTN_PRIMARY}">Generate Password</button>
          <button id="uuid-gen" class="${BTN_SECONDARY}">Generate UUIDv4</button>
        </div>
        <input id="pw-out" type="text" readonly class="${INPUT_CLS} font-mono">
      </div>

      <div class="space-y-4">
        <h3 class="font-bold text-sm uppercase tracking-wider text-slate-500">Local Hash Calculator (SubtleCrypto)</h3>
        <textarea id="hash-in" rows="3" class="${TEXTAREA_CLS}" placeholder="Type text to hash..."></textarea>
        <div id="hash-drop" class="dropzone rounded-xl p-3 text-center text-xs cursor-pointer">Or drop any file to hash locally</div>
        <input id="hash-file" type="file" class="hidden">
        <div id="hash-out" class="space-y-2 text-xs font-mono"></div>
      </div>
    </div>
  `;

  const pwOut = root.querySelector('#pw-out');
  const pwLen = root.querySelector('#pw-len');
  const pwLenVal = root.querySelector('#pw-len-val');

  function genPassword() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()-_=+';
    const arr = new Uint32Array(Number(pwLen.value));
    crypto.getRandomValues(arr);
    pwOut.value = Array.from(arr, (x) => chars[x % chars.length]).join('');
  }
  pwLen.addEventListener('input', () => { pwLenVal.textContent = pwLen.value; genPassword(); });
  root.querySelector('#pw-gen').addEventListener('click', genPassword);
  root.querySelector('#uuid-gen').addEventListener('click', () => { pwOut.value = crypto.randomUUID(); });
  genPassword();

  const hashOut = root.querySelector('#hash-out');
  async function computeHashes(buffer, label = 'Text') {
    const algos = ['SHA-256', 'SHA-512', 'SHA-1'];
    const rows = await Promise.all(algos.map(async (alg) => {
      const digest = await crypto.subtle.digest(alg, buffer);
      const hex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
      return `<div class="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-900 break-all"><span class="text-blue-600 dark:text-blue-400 font-bold">${alg} (${label}):</span> ${hex}</div>`;
    }));
    hashOut.innerHTML = rows.join('');
  }

  root.querySelector('#hash-in').addEventListener('input', (e) => {
    computeHashes(new TextEncoder().encode(e.target.value), 'Text');
  });
  bindDropzone(root.querySelector('#hash-drop'), root.querySelector('#hash-file'), async ([file]) => {
    if (!file) return;
    computeHashes(await file.arrayBuffer(), `${file.name} (${formatBytes(file.size)})`);
  });
}
