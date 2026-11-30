import { BTN_PRIMARY, BTN_SECONDARY, INPUT_CLS, bindDropzone, downloadBlob, escapeHtml, formatBytes, toast } from '../utils.js';

export async function renderP2pShare(root) {
  const randomCode = String(Math.floor(1000 + Math.random() * 9000));
  const urlRoom = new URLSearchParams(window.location.hash.split('?')[1] || '').get('room');
  const initialRoom = urlRoom || randomCode;

  root.innerHTML = `
    <div class="space-y-6">
      <!-- Room Pairing -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 items-center p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
        <div class="md:col-span-2 space-y-3">
          <div class="flex flex-wrap items-center gap-2">
            <label class="text-xs font-mono text-slate-500">Room Code:</label>
            <input id="p2p-room" type="text" value="${escapeHtml(initialRoom)}" class="${INPUT_CLS} !w-32 font-mono text-center font-bold tracking-widest">
            <button id="p2p-join" class="${BTN_PRIMARY}">Connect Room</button>
            <button id="p2p-copy-link" class="${BTN_SECONDARY}">Copy Invite Link</button>
          </div>
          <div id="p2p-status" class="text-xs font-mono text-amber-600 dark:text-amber-400">Not connected — click Connect Room (uses serverless WebRTC)</div>
        </div>
        <div class="flex flex-col items-center">
          <canvas id="p2p-qr" class="rounded-xl bg-white p-1.5 border border-slate-200 dark:border-slate-700"></canvas>
          <span class="text-[10px] font-mono text-slate-500 mt-1">Scan on phone to pair</span>
        </div>
      </div>

      <!-- Transfer & Clipboard -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div class="space-y-3">
          <h3 class="text-xs font-bold uppercase tracking-wider text-slate-500">Send Files P2P (Direct Encrypted Stream)</h3>
          <div id="p2p-drop" class="dropzone rounded-2xl p-6 text-center cursor-pointer">
            <p class="font-semibold text-sm">Drop any file here to send to connected peers</p>
            <input id="p2p-file" type="file" multiple class="hidden">
          </div>
          <div id="p2p-transfers" class="space-y-2 text-xs font-mono"></div>
        </div>

        <div class="space-y-3">
          <h3 class="text-xs font-bold uppercase tracking-wider text-slate-500">P2P Clipboard & Text Drop</h3>
          <div class="flex gap-2">
            <input id="p2p-msg-in" type="text" placeholder="Send link, OTP, or snippet..." class="${INPUT_CLS}">
            <button id="p2p-msg-send" class="${BTN_PRIMARY}">Send</button>
          </div>
          <div id="p2p-chat" class="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 min-h-[120px] max-h-52 overflow-auto space-y-1.5 text-xs font-mono"></div>
        </div>
      </div>

      <!-- Live Screen / Camera Share -->
      <div class="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="text-xs font-bold uppercase tracking-wider text-slate-500 mr-auto">Live P2P Screen / Camera Stream</h3>
          <button id="p2p-stream-screen" class="${BTN_SECONDARY}">Share Screen</button>
          <button id="p2p-stream-cam" class="${BTN_SECONDARY}">Share Camera</button>
        </div>
        <video id="p2p-video" autoplay playsinline controls class="hidden w-full max-h-72 rounded-2xl bg-black border border-slate-800"></video>
      </div>
    </div>
  `;

  const roomEl = root.querySelector('#p2p-room');
  const statusEl = root.querySelector('#p2p-status');
  const qrCanvas = root.querySelector('#p2p-qr');
  const chatEl = root.querySelector('#p2p-chat');
  const transfersEl = root.querySelector('#p2p-transfers');
  const videoEl = root.querySelector('#p2p-video');

  const QRCode = await import('https://esm.sh/qrcode@1.5.3');
  const getInviteUrl = () => `${window.location.origin}${window.location.pathname}#/p2p-share?room=${encodeURIComponent(roomEl.value.trim())}`;
  const drawQr = () => QRCode.toCanvas(qrCanvas, getInviteUrl(), { width: 112, margin: 1 }).catch(() => {});
  roomEl.addEventListener('input', drawQr);
  drawQr();

  let room = null;
  let sendText = null;
  let sendMeta = null;
  let sendChunk = null;
  const incomingFiles = new Map();

  async function connect() {
    const code = roomEl.value.trim();
    if (!code) return;
    if (room) room.leave();
    statusEl.textContent = 'Connecting to decentralized WebRTC signaling (Nostr relays)...';

    const { joinRoom } = await import('https://esm.sh/trystero@0.20.0/nostr');
    room = joinRoom({ appId: 'machangdoniel-utility-p2p' }, `room-${code}`);

    const updatePeers = () => {
      const count = Object.keys(room.getPeers()).length;
      statusEl.textContent = count > 0
        ? `Connected! ${count} peer(s) in room ${code}`
        : `Waiting for another device in room ${code}...`;
      statusEl.className = `text-xs font-mono ${count > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-blue-600 dark:text-blue-400'}`;
    };

    room.onPeerJoin(() => { updatePeers(); toast('Peer joined room!'); });
    room.onPeerLeave(() => updatePeers());
    updatePeers();

    const [txText, rxText] = room.makeAction('text');
    const [txMeta, rxMeta] = room.makeAction('fmeta');
    const [txChunk, rxChunk] = room.makeAction('fchunk');
    sendText = txText;
    sendMeta = txMeta;
    sendChunk = txChunk;

    rxText((data, peerId) => {
      const row = document.createElement('div');
      row.className = 'p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2';
      row.innerHTML = `<span class="break-all"><b class="text-blue-500">${escapeHtml(peerId.slice(0, 6))}:</b> ${escapeHtml(data)}</span><button class="text-blue-500 shrink-0 underline">Copy</button>`;
      row.querySelector('button').addEventListener('click', () => navigator.clipboard.writeText(data).then(() => toast('Copied')));
      chatEl.prepend(row);
    });

    rxMeta((meta, peerId) => {
      incomingFiles.set(`${peerId}:${meta.id}`, { ...meta, chunks: new Array(meta.total), received: 0 });
    });

    rxChunk((payload, peerId) => {
      const key = `${peerId}:${payload.id}`;
      const entry = incomingFiles.get(key);
      if (!entry) return;
      entry.chunks[payload.idx] = payload.buf;
      entry.received++;
      if (entry.received === entry.total) {
        const blob = new Blob(entry.chunks, { type: entry.type || 'application/octet-stream' });
        downloadBlob(blob, entry.name);
        transfersEl.innerHTML += `<div class="text-emerald-600">Received: ${escapeHtml(entry.name)} (${formatBytes(entry.size)})</div>`;
        incomingFiles.delete(key);
        toast(`Received ${entry.name}`);
      }
    });

    room.onPeerStream((stream) => {
      videoEl.srcObject = stream;
      videoEl.classList.remove('hidden');
      toast('Receiving live P2P stream');
    });
  }

  root.querySelector('#p2p-join').addEventListener('click', connect);
  root.querySelector('#p2p-copy-link').addEventListener('click', async () => {
    await navigator.clipboard.writeText(getInviteUrl());
    toast('Copied P2P room link');
  });

  root.querySelector('#p2p-msg-send').addEventListener('click', () => {
    const inp = root.querySelector('#p2p-msg-in');
    if (!sendText || !inp.value.trim()) return;
    sendText(inp.value.trim());
    chatEl.prepend(Object.assign(document.createElement('div'), {
      className: 'p-2 rounded-lg bg-blue-50 dark:bg-blue-950/40',
      textContent: `You: ${inp.value.trim()}`
    }));
    inp.value = '';
  });

  bindDropzone(root.querySelector('#p2p-drop'), root.querySelector('#p2p-file'), async (files) => {
    if (!sendMeta || !sendChunk) return toast('Connect to a room first', true);
    const CHUNK = 16 * 1024;
    for (const f of files) {
      const id = crypto.randomUUID().slice(0, 8);
      const buf = new Uint8Array(await f.arrayBuffer());
      const total = Math.max(1, Math.ceil(buf.byteLength / CHUNK));
      sendMeta({ id, name: f.name, size: f.size, type: f.type, total });
      for (let i = 0; i < total; i++) {
        sendChunk({ id, idx: i, buf: buf.slice(i * CHUNK, (i + 1) * CHUNK) });
      }
      transfersEl.innerHTML += `<div class="text-blue-600">Sent: ${escapeHtml(f.name)} (${formatBytes(f.size)})</div>`;
    }
  });

  async function shareStream(screen) {
    if (!room) return toast('Connect to a room first', true);
    const stream = screen
      ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
      : await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    room.addStream(stream);
    videoEl.srcObject = stream;
    videoEl.muted = true;
    videoEl.classList.remove('hidden');
    toast('Streaming live to peers');
  }

  root.querySelector('#p2p-stream-screen').addEventListener('click', () => shareStream(true));
  root.querySelector('#p2p-stream-cam').addEventListener('click', () => shareStream(false));

  if (urlRoom) connect();
}
