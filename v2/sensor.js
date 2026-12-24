// カメラ・顔・傾き。h（推定法②）の計算は posture-lab と同じ関数（../geometry.js）を使い、手順も posture-lab の headInclinationRaw に合わせる：
//   h ＝ 顔の向き（MediaPipe の行列の法線）とスマホの重力の向きから求めた、頭の前傾（下向きが＋、重力基準）。距離も k も使わない。
// 映像は推定に渡すだけで、保存も送信もしない。
export const FILE_VERSION = 'v2-0.8.0';   // 読み込んだファイルの版がそろっているかを、始めに index.html が確かめる
import { rad, deg, faceRotation, headInclinationFromUp, measureIris, upFromOrientation, upFromGravity } from '../geometry.js?v=0.17.0';
const MP = '1.0.1', BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP}`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
export const IMU = { maxAgeMs: 250, gravityLowPass: 0.2 }, ASSUMED_HFOV = 60;
const num = x => typeof x === 'number' && Number.isFinite(x) ? x : null;
const screenAngle = () => screen.orientation?.angle ?? window.orientation ?? 0;
export const isPortrait = () => Math.abs(screenAngle() % 180) < 1;

export class Sensor {
  constructor({ targetFps = 15, onFrame, onEvent }) {
    Object.assign(this, { targetFps, onFrame, onEvent, running: false, o: null, m: null, lp: null, sign: undefined, pending: null, nextId: 0, lastAt: 0, lastVideo: -1, times: [], mode: null });
    this.video = document.createElement('video'); this.video.playsInline = true; this.video.muted = true; this.video.setAttribute('playsinline', '');
    this.video.className = 'cam'; document.body.append(this.video);   // iPhone は、画面の中にない映像の更新を止めることがあるので、見えない大きさで置く
    this.onO = e => { this.o = { t: performance.now(), alpha: num(e.alpha), beta: num(e.beta), gamma: num(e.gamma) }; };
    this.onM = e => {
      const g = { x: num(e.accelerationIncludingGravity?.x), y: num(e.accelerationIncludingGravity?.y), z: num(e.accelerationIncludingGravity?.z) };
      if ([g.x, g.y, g.z].every(Number.isFinite) && (g.x || g.y || g.z)) { const a = IMU.gravityLowPass, l = this.lp; this.lp = l ? { x: l.x + a * (g.x - l.x), y: l.y + a * (g.y - l.y), z: l.z + a * (g.z - l.z) } : g; this.m = { t: performance.now(), g: { ...this.lp } }; }
    };
  }
  // ボタンを押した処理の中で、ほかの await より前に呼ぶ（iPhone の許可の決まり）
  static askMotion() {
    return Promise.all([window.DeviceMotionEvent, window.DeviceOrientationEvent].map(api => {
      try { return typeof api?.requestPermission === 'function' ? api.requestPermission().catch(e => `error:${e.name}`) : Promise.resolve(api ? 'not-required' : 'unavailable'); } catch (e) { return Promise.resolve(`error:${e.name}`); }
    })).then(([motion, orientation]) => ({ motion, orientation }));
  }
  listen() { addEventListener('deviceorientation', this.onO); addEventListener('devicemotion', this.onM); }
  async openCamera() {
    this.stream?.getTracks().forEach(t => t.stop());
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } } });
    if (this.closed) { stream.getTracks().forEach(t => t.stop()); throw Error('closed'); }
    this.stream = stream; this.video.srcObject = stream; await this.video.play(); this.size = [this.video.videoWidth || null, this.video.videoHeight || null];
    this.settings = (({ width, height, frameRate, facingMode }) => ({ width, height, frameRate, facingMode }))(stream.getVideoTracks()[0].getSettings());
  }
  async loadModel() {
    try {
      if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined') throw Error('worker');
      const w = new Worker(new URL('../vision-worker.js?v=0.17.0', import.meta.url), { type: 'module' }); this.worker = w;
      await new Promise((ok, ng) => {
        const to = setTimeout(() => ng(Error('timeout')), 45000), fail = e => { clearTimeout(to); ng(Error(e.message || 'worker')); };
        w.onerror = fail; w.onmessage = ({ data }) => { if (data.type === 'ready') { clearTimeout(to); this.mode = `worker/${data.delegate}`; ok(); } else if (data.type === 'error') fail(data); };
        w.postMessage({ type: 'init' });
      });
      w.onmessage = ({ data }) => { const p = this.pending; if (!p || data.id !== p.id) return; this.pending = null; if (data.type === 'result') this.consume(data, p); else this.onEvent?.('inference_error', { message: data.message }); };
      w.onerror = e => { this.onEvent?.('worker_error', { message: e.message }); this.fallback(); };
    } catch { this.worker?.terminate(); this.worker = null; await this.mainDetector(); }
  }
  async mainDetector() {
    const { FaceLandmarker, FilesetResolver } = await import(`${BASE}/vision_bundle.mjs`), files = await FilesetResolver.forVisionTasks(`${BASE}/wasm`);
    const opt = delegate => ({ baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numFaces: 1, outputFacialTransformationMatrixes: true });
    try { this.detector = await FaceLandmarker.createFromOptions(files, opt('GPU')); this.mode = 'main/GPU'; } catch { this.detector = await FaceLandmarker.createFromOptions(files, opt('CPU')); this.mode = 'main/CPU'; }
  }
  async fallback() { if (this.switching) return; this.switching = true; this.worker?.terminate(); this.worker = null; this.pending = null; try { await this.mainDetector(); this.onEvent?.('inference_fallback', { mode: this.mode }); } catch (e) { this.onEvent?.('inference_failed', { message: String(e.message || e) }); } this.switching = false; }
  start() { if (this.running) return; this.running = true; this.period = 1000 / this.targetFps - 8; const loop = t => { if (!this.running) return; this.raf = requestAnimationFrame(loop); this.tick(t); }; this.raf = requestAnimationFrame(loop); }
  get fps() { const now = performance.now(); this.times = this.times.filter(x => now - x < 3000); return this.times.length / 3; }
  tick(t) {
    const v = this.video;
    if (this.pending && performance.now() - this.pending.t > 12000) { this.onEvent?.('inference_timeout'); this.fallback(); return; }
    if (document.hidden || this.pending || this.switching || (!this.worker && !this.detector) || v.readyState < 2 || t - this.lastAt < this.period || v.currentTime === this.lastVideo) return;
    this.lastAt = t; this.lastVideo = v.currentTime;
    const p = { id: ++this.nextId, t: performance.now(), o: this.o, m: this.m, portrait: isPortrait(), w: v.videoWidth, h: v.videoHeight };
    if (this.worker) {
      this.pending = p;
      createImageBitmap(v).then(image => { if (!this.worker || this.pending !== p) { image.close(); return; } this.worker.postMessage({ type: 'frame', id: p.id, t: p.t, image }, [image]); }).catch(() => this.fallback());
    } else {
      try { const b = performance.now(), r = this.detector.detectForVideo(v, p.t); this.consume({ landmarks: r.faceLandmarks[0] || null, matrix: r.facialTransformationMatrixes[0] || null, inferenceMs: performance.now() - b }, p); }
      catch (e) { this.onEvent?.('inference_error', { message: String(e.message || e) }); }
    }
  }
  consume(r, p) {
    if (!this.running) return;
    this.times.push(performance.now());
    const pose = faceRotation(r.matrix), iris = measureIris(r.landmarks, p.w, p.h);
    const age = p.o ? p.t - p.o.t : null, fresh = age !== null && age >= 0 && age <= IMU.maxAgeMs && p.o.beta !== null && p.o.gamma !== null;
    const mAge = p.m ? p.t - p.m.t : null, mFresh = mAge !== null && mAge >= 0 && mAge <= IMU.maxAgeMs;
    const upO = fresh ? upFromOrientation(p.o) : null;
    if (upO && mFresh) { const g = p.m.g; this.sign = g.x * upO[0] + g.y * upO[1] + g.z * upO[2] >= 0 ? 1 : -1; } else if (mFresh && this.sign === undefined) this.sign = p.m.g.y < 0 ? -1 : 1;
    const upM = mFresh ? upFromGravity(p.m.g, this.sign ?? 1) : null, up = upO ?? upM;
    const ipd = r.landmarks?.length >= 478 ? Math.hypot((r.landmarks[468].x - r.landmarks[473].x) * p.w, (r.landmarks[468].y - r.landmarks[473].y) * p.h) : null;
    this.onFrame({ t: p.t, h: pose && up && p.portrait ? headInclinationFromUp(pose, up) : null, pitch: pose?.pitch ?? null, yaw: pose?.yaw ?? null, roll: pose?.roll ?? null,
      tiltFB: up ? deg(Math.atan2(up[2], up[1])) : null, tiltLR: up ? deg(Math.atan2(up[0], up[1])) : null, face: !!pose,
      faceValid: !!pose && Math.abs(pose.yaw) <= 25 && Math.abs(pose.pitch) <= 40 && Math.abs(pose.roll) <= 25 && p.portrait,
      imu: upO ? 1 : upM ? 2 : 0, portrait: p.portrait, irisPx: iris?.p ?? null, ipdPx: ipd, inferenceMs: r.inferenceMs });
  }
  cameraAlive() { const k = this.stream?.getVideoTracks()[0]; return !!k && k.readyState === 'live' && !k.muted && !this.video.paused; }
  info() { const [w, h] = this.size ?? [null, null]; return { mode: this.mode, camera: this.settings ?? null, videoWidth: w, videoHeight: h, focalPx: w ? w / (2 * Math.tan(rad(ASSUMED_HFOV) / 2)) : null, focalSource: 'assumed-hfov-60（校正していない仮の値）', mediapipe: MP, faceModel: MODEL }; }
  close() { this.closed = true; this.running = false; cancelAnimationFrame(this.raf); this.worker?.terminate(); this.worker = null; this.detector?.close?.(); this.detector = null; this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.video.srcObject = null; removeEventListener('deviceorientation', this.onO); removeEventListener('devicemotion', this.onM); }
}
