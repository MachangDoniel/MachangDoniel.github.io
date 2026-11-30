import { BTN_PRIMARY, BTN_SECONDARY, INPUT_CLS, bindDropzone, downloadBlob, formatBytes, toast } from '../utils.js';

/* ------------------------------------------------------------------
 * 1. Screen & Webcam Recorder (Native MediaRecorder API)
 * ------------------------------------------------------------------ */
export function renderRecorder(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center gap-2">
        <button id="rec-screen" class="${BTN_PRIMARY}">Record Screen + Mic</button>
        <button id="rec-cam" class="${BTN_SECONDARY}">Record Webcam + Mic</button>
        <button id="rec-stop" disabled class="${BTN_SECONDARY} !text-red-600">Stop Recording</button>
        <span id="rec-status" class="text-xs font-mono text-slate-500 ml-auto">Idle</span>
      </div>
      <video id="rec-preview" controls muted autoplay playsinline class="w-full max-h-[400px] rounded-2xl bg-slate-950 border border-slate-800"></video>
      <div id="rec-dl-wrap" class="hidden">
        <button id="rec-dl" class="${BTN_PRIMARY}">Download Recording</button>
      </div>
    </div>
  `;

  let recorder = null;
  let stream = null;
  let chunks = [];
  let recordedBlob = null;

  const preview = root.querySelector('#rec-preview');
  const stopBtn = root.querySelector('#rec-stop');
  const status = root.querySelector('#rec-status');
  const dlWrap = root.querySelector('#rec-dl-wrap');

  async function startCapture(useScreen) {
    try {
      chunks = [];
      dlWrap.classList.add('hidden');
      if (useScreen) {
        const disp = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        let mic = null;
        try { mic = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { /* mic optional */ }
        const tracks = [...disp.getTracks(), ...(mic ? mic.getAudioTracks() : [])];
        stream = new MediaStream(tracks);
      } else {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      }

      preview.srcObject = stream;
      preview.muted = true;
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.onstop = () => {
        recordedBlob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
        preview.srcObject = null;
        preview.src = URL.createObjectURL(recordedBlob);
        preview.muted = false;
        dlWrap.classList.remove('hidden');
        status.textContent = `Recorded (${formatBytes(recordedBlob.size)})`;
        stream.getTracks().forEach((t) => t.stop());
        stopBtn.disabled = true;
      };
      recorder.start();
      stopBtn.disabled = false;
      status.textContent = 'Recording...';
    } catch (err) {
      toast(err.message, true);
    }
  }

  root.querySelector('#rec-screen').addEventListener('click', () => startCapture(true));
  root.querySelector('#rec-cam').addEventListener('click', () => startCapture(false));
  stopBtn.addEventListener('click', () => recorder && recorder.state !== 'inactive' && recorder.stop());
  root.querySelector('#rec-dl').addEventListener('click', () => {
    if (recordedBlob) downloadBlob(recordedBlob, `recording-${Date.now()}.webm`);
  });
}

/* ------------------------------------------------------------------
 * 2. Audio / Video Trim, Convert, Compress & GIF (Interactive Timeline + FFmpeg)
 * ------------------------------------------------------------------ */
export function renderFfmpegSuite(root) {
  root.innerHTML = `
    <div class="space-y-5">
      <div id="ff-drop" class="dropzone rounded-2xl p-8 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop an Audio or Video file to preview, trim with mouse & convert</p>
        <p class="text-xs text-slate-500 mt-1">Single-threaded FFmpeg.wasm • 100% local in your browser</p>
        <input id="ff-file" type="file" accept="audio/*,video/*" class="hidden">
      </div>

      <div id="ff-work" class="hidden space-y-4">
        <!-- File Header -->
        <div class="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono">
          <div class="flex items-center gap-2 min-w-0">
            <span id="ff-file-name" class="font-bold truncate"></span>
            <span id="ff-file-size" class="text-slate-500 shrink-0"></span>
          </div>
          <button id="ff-change" class="${BTN_SECONDARY} !py-1 !px-2.5 !text-xs">Change File</button>
        </div>

        <!-- Media Player -->
        <div class="rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 p-2">
          <video id="ff-media-prev" controls class="hidden w-full max-h-[380px] mx-auto rounded-xl"></video>
          <audio id="ff-audio-prev" controls class="hidden w-full my-3"></audio>
        </div>

        <!-- Interactive Mouse Trim Timeline -->
        <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span class="font-bold text-slate-700 dark:text-slate-200">Drag Handles to Trim</span>
            <span id="ff-range-label" class="text-blue-600 dark:text-blue-400">00:00.0 — 00:00.0 (0.0s)</span>
          </div>

          <!-- Timeline Track -->
          <div id="ff-track" class="relative h-10 rounded-xl bg-slate-200 dark:bg-slate-800 select-none touch-none cursor-pointer overflow-visible">
            <div id="ff-sel-bar" class="absolute top-0 bottom-0 bg-blue-500/35 border-y-2 border-blue-500 pointer-events-none"></div>
            <div id="ff-playhead" class="absolute top-0 bottom-0 w-0.5 bg-rose-500 pointer-events-none" style="left:0%"></div>
            <div id="ff-handle-in" class="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-9 rounded-lg bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center cursor-ew-resize shadow-md text-[10px] font-bold" title="Drag Start">‹</div>
            <div id="ff-handle-out" class="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-9 rounded-lg bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center cursor-ew-resize shadow-md text-[10px] font-bold" title="Drag End">›</div>
          </div>

          <div class="flex flex-wrap items-center gap-2 pt-1">
            <button id="ff-set-in" class="${BTN_SECONDARY} !py-1.5 !px-3 !text-xs">Set In (Playhead)</button>
            <button id="ff-set-out" class="${BTN_SECONDARY} !py-1.5 !px-3 !text-xs">Set Out (Playhead)</button>
            <button id="ff-play-sel" class="${BTN_SECONDARY} !py-1.5 !px-3 !text-xs">▶ Preview Selection</button>
            <div class="flex items-center gap-1.5 ml-auto text-xs font-mono">
              <span>Start:</span>
              <input id="ff-start" type="number" min="0" step="0.1" value="0" class="${INPUT_CLS} !w-20 !py-1 !px-2 !text-xs text-center">
              <span>End:</span>
              <input id="ff-end" type="number" min="0" step="0.1" value="0" class="${INPUT_CLS} !w-20 !py-1 !px-2 !text-xs text-center">
            </div>
          </div>
        </div>

        <!-- Export Controls -->
        <div class="flex flex-wrap items-center gap-3 p-4 rounded-2xl bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
          <select id="ff-op" class="${INPUT_CLS} !w-auto flex-1 min-w-[200px]">
            <option value="trim">Trim Clip (Fast Stream Copy)</option>
            <option value="mp4-compress">Trim & Compress Video (WhatsApp / Discord)</option>
            <option value="mp3">Extract / Convert to MP3</option>
            <option value="wav">Extract / Convert to WAV</option>
            <option value="gif">Convert Selection to GIF</option>
          </select>
          <button id="ff-export" class="${BTN_PRIMARY}">Process & Export</button>
        </div>

        <div id="ff-bar-wrap" class="hidden w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div id="ff-bar" class="h-full bg-blue-600 transition-all" style="width:0%"></div>
        </div>
        <div id="ff-status" class="text-xs font-mono text-blue-600 dark:text-blue-400"></div>
      </div>
    </div>
  `;

  let ffmpeg = null;
  let currentFile = null;
  let mediaEl = null;
  let totalDur = 0;
  let inTime = 0;
  let outTime = 0;
  let draggingHandle = null;
  let previewStopRaf = null;

  const dropEl = root.querySelector('#ff-drop');
  const workEl = root.querySelector('#ff-work');
  const vPrev = root.querySelector('#ff-media-prev');
  const aPrev = root.querySelector('#ff-audio-prev');
  const track = root.querySelector('#ff-track');
  const selBar = root.querySelector('#ff-sel-bar');
  const playhead = root.querySelector('#ff-playhead');
  const hIn = root.querySelector('#ff-handle-in');
  const hOut = root.querySelector('#ff-handle-out');
  const startInput = root.querySelector('#ff-start');
  const endInput = root.querySelector('#ff-end');
  const rangeLabel = root.querySelector('#ff-range-label');
  const status = root.querySelector('#ff-status');
  const barWrap = root.querySelector('#ff-bar-wrap');
  const bar = root.querySelector('#ff-bar');

  const fmtTime = (s) => {
    const m = Math.floor(s / 60);
    const sec = (s % 60).toFixed(1).padStart(4, '0');
    return `${String(m).padStart(2, '0')}:${sec}`;
  };

  function syncTimelineUi() {
    if (!totalDur) return;
    inTime = Math.max(0, Math.min(inTime, outTime - 0.1));
    outTime = Math.min(totalDur, Math.max(outTime, inTime + 0.1));
    const leftPct = (inTime / totalDur) * 100;
    const rightPct = (outTime / totalDur) * 100;
    hIn.style.left = `${leftPct}%`;
    hOut.style.left = `${rightPct}%`;
    selBar.style.left = `${leftPct}%`;
    selBar.style.width = `${rightPct - leftPct}%`;
    startInput.value = inTime.toFixed(1);
    endInput.value = outTime.toFixed(1);
    rangeLabel.textContent = `${fmtTime(inTime)} — ${fmtTime(outTime)} (${(outTime - inTime).toFixed(1)}s)`;
  }

  function pointerToTime(e) {
    const rect = track.getBoundingClientRect();
    const cx = e.touches ? e.touches[0].clientX : e.clientX;
    const ratio = Math.max(0, Math.min(1, (cx - rect.left) / rect.width));
    return ratio * totalDur;
  }

  hIn.addEventListener('pointerdown', (e) => { e.stopPropagation(); draggingHandle = 'in'; hIn.setPointerCapture(e.pointerId); });
  hOut.addEventListener('pointerdown', (e) => { e.stopPropagation(); draggingHandle = 'out'; hOut.setPointerCapture(e.pointerId); });

  track.addEventListener('pointerdown', (e) => {
    if (!mediaEl || !totalDur || draggingHandle) return;
    mediaEl.currentTime = pointerToTime(e);
  });

  window.addEventListener('pointermove', (e) => {
    if (!draggingHandle || !totalDur) return;
    const t = pointerToTime(e);
    if (draggingHandle === 'in') {
      inTime = Math.min(t, outTime - 0.2);
      if (mediaEl) mediaEl.currentTime = inTime;
    } else {
      outTime = Math.max(t, inTime + 0.2);
      if (mediaEl) mediaEl.currentTime = outTime;
    }
    syncTimelineUi();
  });
  window.addEventListener('pointerup', () => { draggingHandle = null; });

  startInput.addEventListener('change', () => { inTime = Number(startInput.value) || 0; syncTimelineUi(); if (mediaEl) mediaEl.currentTime = inTime; });
  endInput.addEventListener('change', () => { outTime = Number(endInput.value) || totalDur; syncTimelineUi(); if (mediaEl) mediaEl.currentTime = outTime; });

  root.querySelector('#ff-set-in').addEventListener('click', () => {
    if (!mediaEl) return;
    inTime = Math.min(mediaEl.currentTime, outTime - 0.2);
    syncTimelineUi();
  });
  root.querySelector('#ff-set-out').addEventListener('click', () => {
    if (!mediaEl) return;
    outTime = Math.max(mediaEl.currentTime, inTime + 0.2);
    syncTimelineUi();
  });

  root.querySelector('#ff-play-sel').addEventListener('click', () => {
    if (!mediaEl) return;
    cancelAnimationFrame(previewStopRaf);
    mediaEl.currentTime = inTime;
    mediaEl.play();
    const watch = () => {
      if (!mediaEl || mediaEl.paused) return;
      if (mediaEl.currentTime >= outTime) { mediaEl.pause(); return; }
      previewStopRaf = requestAnimationFrame(watch);
    };
    previewStopRaf = requestAnimationFrame(watch);
  });

  function bindMediaEvents(el) {
    el.ontimeupdate = () => {
      if (totalDur) playhead.style.left = `${(el.currentTime / totalDur) * 100}%`;
    };
    el.onloadedmetadata = () => {
      totalDur = el.duration || 10;
      inTime = 0;
      outTime = totalDur;
      syncTimelineUi();
    };
  }

  bindDropzone(dropEl, root.querySelector('#ff-file'), ([file]) => {
    if (!file) return;
    currentFile = file;
    root.querySelector('#ff-file-name').textContent = file.name;
    root.querySelector('#ff-file-size').textContent = formatBytes(file.size);
    const objUrl = URL.createObjectURL(file);
    const isVideo = file.type.startsWith('video/');
    vPrev.classList.toggle('hidden', !isVideo);
    aPrev.classList.toggle('hidden', isVideo);
    mediaEl = isVideo ? vPrev : aPrev;
    mediaEl.src = objUrl;
    bindMediaEvents(mediaEl);
    dropEl.classList.add('hidden');
    workEl.classList.remove('hidden');
    status.textContent = '';
  });

  root.querySelector('#ff-change').addEventListener('click', () => root.querySelector('#ff-file').click());

  async function getFfmpeg() {
    if (ffmpeg) return ffmpeg;
    status.textContent = 'Loading single-threaded FFmpeg Wasm (~25 MB, cached after first load)...';
    const { FFmpeg } = await import('https://esm.sh/@ffmpeg/ffmpeg@0.12.10');
    const { toBlobURL } = await import('https://esm.sh/@ffmpeg/util@0.12.1');
    const inst = new FFmpeg();
    inst.on('progress', ({ progress }) => {
      if (progress >= 0 && progress <= 1) {
        const pct = Math.round(progress * 100);
        bar.style.width = `${pct}%`;
        status.textContent = `Processing: ${pct}%`;
      }
    });
    const base = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
    await inst.load({
      coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, 'application/wasm')
    });
    ffmpeg = inst;
    return ffmpeg;
  }

  root.querySelector('#ff-export').addEventListener('click', async () => {
    if (!currentFile) return;
    try {
      barWrap.classList.remove('hidden');
      bar.style.width = '0%';
      const ff = await getFfmpeg();
      const { fetchFile } = await import('https://esm.sh/@ffmpeg/util@0.12.1');
      const ext = currentFile.name.match(/\.[^.]+$/)?.[0] || '.mp4';
      const inName = 'input' + ext;
      await ff.writeFile(inName, await fetchFile(currentFile));

      const op = root.querySelector('#ff-op').value;
      const dur = Math.max(0.1, outTime - inTime);
      const timeArgs = (inTime > 0 || outTime < totalDur - 0.1)
        ? ['-ss', inTime.toFixed(2), '-t', dur.toFixed(2)]
        : [];

      let outName = 'output.mp4';
      let mime = 'video/mp4';
      let args = [];

      if (op === 'mp3') {
        outName = 'output.mp3'; mime = 'audio/mpeg';
        args = [...timeArgs, '-i', inName, '-vn', '-ab', '192k', outName];
      } else if (op === 'wav') {
        outName = 'output.wav'; mime = 'audio/wav';
        args = [...timeArgs, '-i', inName, '-vn', outName];
      } else if (op === 'mp4-compress') {
        outName = 'compressed.mp4'; mime = 'video/mp4';
        args = [...timeArgs, '-i', inName, '-vcodec', 'libx264', '-crf', '28', '-preset', 'veryfast', outName];
      } else if (op === 'gif') {
        outName = 'output.gif'; mime = 'image/gif';
        args = [...timeArgs, '-i', inName, '-vf', 'fps=12,scale=480:-1:flags=lanczos', outName];
      } else {
        outName = `trimmed${ext}`; mime = currentFile.type || 'video/mp4';
        args = [...timeArgs, '-i', inName, '-c', 'copy', outName];
      }

      status.textContent = 'Running FFmpeg...';
      await ff.exec(args);
      const data = await ff.readFile(outName);
      const blob = new Blob([data.buffer], { type: mime });
      downloadBlob(blob, outName);
      bar.style.width = '100%';
      status.textContent = `Done! ${formatBytes(currentFile.size)} → ${formatBytes(blob.size)}`;
      toast(`Exported ${outName}`);
    } catch (err) {
      status.textContent = `Error: ${err.message}`;
    }
  });
}

/* ------------------------------------------------------------------
 * 3. Offline Speech-to-Text & .SRT Subtitles (Whisper Web)
 * ------------------------------------------------------------------ */
export function renderWhisperTool(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div id="wh-drop" class="dropzone rounded-2xl p-8 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop an Audio or Video file to transcribe locally with Whisper</p>
        <p class="text-xs text-slate-500 mt-1">Runs Xenova/whisper-tiny in your browser via WebGPU / Wasm</p>
        <input id="wh-file" type="file" accept="audio/*,video/*" class="hidden">
      </div>
      <div id="wh-file-card" class="hidden p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
        <div class="flex items-center justify-between text-xs font-mono">
          <span id="wh-file-name" class="font-bold truncate"></span>
          <span id="wh-file-size" class="text-slate-500 shrink-0 ml-2"></span>
        </div>
        <audio id="wh-audio-prev" controls class="w-full"></audio>
      </div>
      <div id="wh-status" class="text-xs font-mono text-blue-600 dark:text-blue-400"></div>
      <textarea id="wh-out" rows="10" class="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 font-mono text-xs sm:text-sm" placeholder="Transcript will appear here..."></textarea>
      <div class="flex gap-2">
        <button id="wh-copy" class="${BTN_PRIMARY}">Copy Text</button>
        <button id="wh-srt" disabled class="${BTN_SECONDARY}">Download .srt Subtitles</button>
      </div>
    </div>
  `;

  let transcriber = null;
  let lastChunks = [];
  const status = root.querySelector('#wh-status');
  const out = root.querySelector('#wh-out');
  const srtBtn = root.querySelector('#wh-srt');

  function formatSrtTime(sec) {
    const s = Math.max(0, sec || 0);
    const h = String(Math.floor(s / 3600)).padStart(2, '0');
    const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const ss = String(Math.floor(s % 60)).padStart(2, '0');
    const ms = String(Math.floor((s % 1) * 1000)).padStart(3, '0');
    return `${h}:${m}:${ss},${ms}`;
  }

  bindDropzone(root.querySelector('#wh-drop'), root.querySelector('#wh-file'), async ([file]) => {
    if (!file) return;
    root.querySelector('#wh-file-name').textContent = file.name;
    root.querySelector('#wh-file-size').textContent = formatBytes(file.size);
    root.querySelector('#wh-audio-prev').src = URL.createObjectURL(file);
    root.querySelector('#wh-file-card').classList.remove('hidden');

    try {
      status.textContent = 'Decoding audio to 16 kHz PCM...';
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
      const decoded = await audioCtx.decodeAudioData(await file.arrayBuffer());
      const pcm = decoded.getChannelData(0);

      if (!transcriber) {
        status.textContent = 'Loading Whisper-tiny model...';
        const { pipeline, env } = await import('https://esm.sh/@huggingface/transformers@3.1.2');
        env.allowLocalModels = false;
        const filesMap = new Map();
        let maxPct = 0;
        transcriber = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny', {
          device: navigator.gpu ? 'webgpu' : 'wasm',
          progress_callback: (p) => {
            if (p.status === 'progress' && p.file) {
              filesMap.set(p.file, { loaded: p.loaded || 0, total: p.total || 0, progress: p.progress || 0 });
              let totalLoaded = 0, totalSize = 0;
              for (const f of filesMap.values()) { totalLoaded += f.loaded; totalSize += f.total; }
              const rawPct = totalSize > 0 ? Math.round((totalLoaded / totalSize) * 100) : Math.round(p.progress || 0);
              maxPct = Math.max(maxPct, rawPct);
              const fname = p.file.split('/').pop();
              status.textContent = `Downloading Whisper: ${maxPct}% (${fname})`;
            }
          }
        });
      }

      status.textContent = 'Transcribing locally...';
      const res = await transcriber(pcm, { chunk_length_s: 30, stride_length_s: 5, return_timestamps: true });
      out.value = res.text || '';
      lastChunks = res.chunks || [];
      srtBtn.disabled = !lastChunks.length;
      status.textContent = 'Transcription complete!';
    } catch (err) {
      status.textContent = `Error: ${err.message}`;
    }
  });

  root.querySelector('#wh-copy').addEventListener('click', async () => {
    await navigator.clipboard.writeText(out.value);
    toast('Copied transcript');
  });

  srtBtn.addEventListener('click', () => {
    const srt = lastChunks.map((c, idx) => {
      const [start, end] = c.timestamp || [0, 0];
      return `${idx + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(end ?? start + 2)}\n${c.text.trim()}\n`;
    }).join('\n');
    downloadBlob(new Blob([srt], { type: 'text/plain;charset=utf-8' }), 'subtitles.srt');
  });
}
