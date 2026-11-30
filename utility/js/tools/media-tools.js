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
 * 2. Audio / Video Trim, Convert, Compress & GIF (Single-Threaded FFmpeg)
 * ------------------------------------------------------------------ */
export function renderFfmpegSuite(root) {
  root.innerHTML = `
    <div class="space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label class="block text-xs text-slate-500 mb-1">Operation</label>
          <select id="ff-op" class="${INPUT_CLS}">
            <option value="mp3">Extract / Convert to MP3</option>
            <option value="wav">Extract / Convert to WAV</option>
            <option value="mp4-compress">Compress Video (WhatsApp/Discord)</option>
            <option value="gif">Convert Video to GIF</option>
            <option value="trim">Trim Clip (MP4 Copy)</option>
          </select>
        </div>
        <div>
          <label class="block text-xs text-slate-500 mb-1">Start Time (sec, optional)</label>
          <input id="ff-start" type="number" min="0" value="0" class="${INPUT_CLS}">
        </div>
        <div>
          <label class="block text-xs text-slate-500 mb-1">Duration (sec, optional)</label>
          <input id="ff-dur" type="number" min="0" placeholder="Full" class="${INPUT_CLS}">
        </div>
      </div>
      <div id="ff-drop" class="dropzone rounded-2xl p-8 text-center cursor-pointer">
        <p class="font-semibold text-sm">Drop an Audio or Video file to process with single-threaded FFmpeg.wasm</p>
        <p class="text-xs text-slate-500 mt-1">Works on GitHub Pages without Cross-Origin Isolation headers</p>
        <input id="ff-file" type="file" accept="audio/*,video/*" class="hidden">
      </div>
      <div id="ff-file-card" class="hidden p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
        <div class="flex items-center justify-between text-xs font-mono">
          <span id="ff-file-name" class="font-bold truncate"></span>
          <span id="ff-file-size" class="text-slate-500 shrink-0 ml-2"></span>
        </div>
        <video id="ff-media-prev" controls class="hidden w-full max-h-48 rounded-xl bg-black"></video>
        <audio id="ff-audio-prev" controls class="hidden w-full"></audio>
      </div>
      <div id="ff-status" class="text-xs font-mono text-blue-600 dark:text-blue-400"></div>
    </div>
  `;

  let ffmpeg = null;
  const status = root.querySelector('#ff-status');

  async function getFfmpeg() {
    if (ffmpeg) return ffmpeg;
    status.textContent = 'Loading single-threaded FFmpeg Wasm (~25 MB, cached after first load)...';
    const { FFmpeg } = await import('https://esm.sh/@ffmpeg/ffmpeg@0.12.10');
    const { toBlobURL } = await import('https://esm.sh/@ffmpeg/util@0.12.1');
    const inst = new FFmpeg();
    inst.on('progress', ({ progress }) => {
      if (progress >= 0 && progress <= 1) status.textContent = `Processing: ${Math.round(progress * 100)}%`;
    });
    const base = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
    await inst.load({
      coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, 'application/wasm')
    });
    ffmpeg = inst;
    return ffmpeg;
  }

  bindDropzone(root.querySelector('#ff-drop'), root.querySelector('#ff-file'), async ([file]) => {
    if (!file) return;
    const card = root.querySelector('#ff-file-card');
    const vPrev = root.querySelector('#ff-media-prev');
    const aPrev = root.querySelector('#ff-audio-prev');
    root.querySelector('#ff-file-name').textContent = file.name;
    root.querySelector('#ff-file-size').textContent = formatBytes(file.size);
    const objUrl = URL.createObjectURL(file);
    vPrev.classList.toggle('hidden', !file.type.startsWith('video/'));
    aPrev.classList.toggle('hidden', file.type.startsWith('video/'));
    if (file.type.startsWith('video/')) vPrev.src = objUrl;
    else aPrev.src = objUrl;
    card.classList.remove('hidden');

    try {
      const ff = await getFfmpeg();
      const { fetchFile } = await import('https://esm.sh/@ffmpeg/util@0.12.1');
      const inName = 'input' + (file.name.match(/\.[^.]+$/)?.[0] || '.mp4');
      await ff.writeFile(inName, await fetchFile(file));

      const op = root.querySelector('#ff-op').value;
      const start = Number(root.querySelector('#ff-start').value) || 0;
      const dur = Number(root.querySelector('#ff-dur').value) || 0;
      const timeArgs = [...(start > 0 ? ['-ss', String(start)] : []), ...(dur > 0 ? ['-t', String(dur)] : [])];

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
        outName = 'trimmed.mp4'; mime = 'video/mp4';
        args = [...timeArgs, '-i', inName, '-c', 'copy', outName];
      }

      status.textContent = 'Running FFmpeg...';
      await ff.exec(args);
      const data = await ff.readFile(outName);
      const blob = new Blob([data.buffer], { type: mime });
      downloadBlob(blob, outName);
      status.textContent = `Done! ${formatBytes(file.size)} → ${formatBytes(blob.size)}`;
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
