import * as Tone from 'tone';
import { modeEffects } from './mappings.js';

/**
 * 肌节交响曲 · 音频引擎 v3 — Inhale/Hold/Exhale 呼吸式短语
 *
 * 不再是"事件 → 音效", 不再是"参数 → 控制面板",
 * 而是把 60 秒做成一次完整的生理呼吸弧线:
 *
 *   Ca²⁺ 上升        = inhale  (吸入 / 打开 / 点亮)
 *   tension 平台      = hold    (屏息 / 锁住高压)
 *   SERCA 回收        = exhale  (呼出 / 释放 / 复位)
 *
 * 高层短语包络 (从 Ca / dCa/dt / tension / phase 推导):
 *
 *   inhaleIntensity  ← max(0, dCa/dt) × caExposure
 *   holdIntensity    ← tensionPressure × (climaxIntensity·0.6 + 0.4)
 *   exhaleIntensity  ← max(0,-dCa/dt)·0.45 + recoveryIntensity·0.65
 *
 * Layer 主结构:
 *
 *   ── 持续层 (continuous) ────────────────────────
 *     caCloudNoise   极弱 BP 白噪空气底
 *     caParticle     FMSynth 粒子, particleLoop 概率触发
 *     xbOstinato     16n Loop, 三种模式 (probabilistic/locked/fragmenting)
 *     tensionPad     C2+G2 pedal, 音量跟 tensionPressure
 *     recoveryDrone  C2+G2 sine pad, 音量跟 exhaleIntensity
 *
 *   ── 事件层 (csv 调度) ──────────────────────────
 *     apClick        AP 电脉冲, velocity 时间衰减
 *     caSpark        Ca_peak 短促亮点
 *     phasePad       phase 边界淡出 pad (-22 dB, 不再"宣告")
 *
 *   ── 段落触发 (state machine) ───────────────────
 *     pressureSwell  30s 进入 climax 时一次低频压力 swell (替代子鼓)
 *
 * Recovery 不再是 45s 一次性下行 — 改成 recoveryDrone 持续层 + caParticle 低音池
 * 从而让"呼出"是连续的,而非一个 SFX.
 */

const BASE_LAYER_OFFSET   = 60;
const BASE_LAYER_DURATION = 60;
const TOTAL_DURATION      = 60;

const PHASE_BUILD_START         = 26;
const PHASE_CLIMAX_ENTER        = 30;
const PHASE_CLIMAX_RELEASE_PREP = 42;
const PHASE_RELEASE             = 45;

/* Calcium 粒子音池 — 不同 phase 取不同 register */
const CA_PARTICLES_HIGH        = ['C6', 'E6', 'G6', 'B6', 'C7', 'D7', 'E7'];
const CA_PARTICLES_MID         = ['A5', 'C6', 'E6', 'G6'];
const CA_PARTICLES_LOW         = ['C5', 'A4', 'G4', 'F4', 'E4'];
const CA_PARTICLES_RESIDUAL_MH = ['G6', 'B6', 'D7'];

/* ============================================================
 * BGM 后处理配置 — 来自 sarcomere_bgm_postprocessing_for_claude_code.md
 * 每个 mode 一份 baseDb / introExtraDuckDb / climaxDb / recoveryEndDb / EQ
 * ============================================================ */
const BGM_POST_CONFIG = {
  normal: {
    baseDb:           -7,
    introExtraDuckDb: -5,
    climaxDb:         -12,
    recoveryEndDb:    -9,
    highpassHz:        85,
    eq: { low: 0,  lowMid: -2,   mid: -2.5, highMid: -1.5, air: 0 },
  },
  brody: {
    baseDb:           -9,
    introExtraDuckDb: -5,
    climaxDb:         -13,
    recoveryEndDb:    -17,
    highpassHz:       100,
    eq: { low: -3, lowMid: -5,   mid: -4,   highMid: -1.5, air: 0 },
  },
  mh: {
    baseDb:           -7,
    introExtraDuckDb: -5,
    climaxDb:         -13,
    recoveryEndDb:    -11,
    highpassHz:        90,
    eq: { low: -2, lowMid: -2.5, mid: -3,   highMid: -2,   air: 0 },
  },
  myotonia: {
    baseDb:           -7.5,
    introExtraDuckDb: -5,
    climaxDb:         -12,
    recoveryEndDb:    -10,
    highpassHz:        90,
    eq: { low: 0,  lowMid: -3,   mid: -5,   highMid: -2,   air: 0 },
  },
};

function dbToGain(db) { return Math.pow(10, db / 20); }
function lerp(a, b, t) { return a + (b - a) * t; }

export class AudioEngine {
  constructor() {
    this.scheduledIds   = [];
    this.baseLayers     = {};
    this.activeBaseMode = 'normal';
    this.synths         = {};
    this.transport      = Tone.getTransport();

    /* ============ 平滑生理状态 ============ */
    this.caExposure       = 0;
    this.tensionPressure  = 0;
    this.ostinatoDensity  = 0;

    /* ============ 呼吸短语包络 ============ */
    this.inhaleIntensity  = 0;   /* dCa/dt > 0 */
    this.holdIntensity    = 0;   /* tension plateau */
    this.exhaleIntensity  = 0;   /* dCa/dt < 0 + recovery */

    /* ============ 段落 / 视觉同步 ============ */
    this.currentAudioPhase = 'rest';
    this.climaxIntensity   = 0;
    this.recoveryIntensity = 0;

    /* ============ 内部状态 ============ */
    this._reverbWetBase   = 0.25;
    this._lastCa          = 0;
    this._ostinatoStep    = 0;
    this._ostinatoMode    = 'probabilistic';   /* probabilistic | locked | fragmenting */
    this._lockInTriggered = false;
    this._lastApTime      = -Infinity;
    this._apMinGap        = 0.05;
    this._lastCaPeakTime  = -Infinity;
    this._caPeakMinGap    = 0.28;

    /* ============ 信号链 ============ */
    this.bedChannel       = new Tone.Channel({ volume: 0 }).toDestination();   /* 静态 0, 动态由 bgmDuckingGain 控 */
    this.mainChannel      = new Tone.Channel({ volume: 0 }).toDestination();

    /* === BGM 后处理链 (Player → highpass → 4 段 peaking EQ → ducking gain → bedChannel) === */
    this.bgmDuckingGain   = new Tone.Gain(0).connect(this.bedChannel);
    this.bgmAirEq         = new Tone.Filter({ type: 'peaking', frequency: 4500, Q: 0.7 });
    this.bgmAirEq.gain.value = 0;
    this.bgmAirEq.connect(this.bgmDuckingGain);
    this.bgmHighMidEq     = new Tone.Filter({ type: 'peaking', frequency: 1100, Q: 1.0 });
    this.bgmHighMidEq.gain.value = 0;
    this.bgmHighMidEq.connect(this.bgmAirEq);
    this.bgmMidEq         = new Tone.Filter({ type: 'peaking', frequency: 450, Q: 1.0 });
    this.bgmMidEq.gain.value = 0;
    this.bgmMidEq.connect(this.bgmHighMidEq);
    this.bgmLowMidEq      = new Tone.Filter({ type: 'peaking', frequency: 200, Q: 1.0 });
    this.bgmLowMidEq.gain.value = 0;
    this.bgmLowMidEq.connect(this.bgmMidEq);
    this.bgmLowEq         = new Tone.Filter({ type: 'peaking', frequency: 110, Q: 0.9 });
    this.bgmLowEq.gain.value = 0;
    this.bgmLowEq.connect(this.bgmLowMidEq);
    this.bgmHighpass      = new Tone.Filter({ type: 'highpass', frequency: 90, rolloff: -12 });
    this.bgmHighpass.connect(this.bgmLowEq);
    this.masterReverb     = new Tone.Reverb({ decay: 4, wet: 0.25 }).connect(this.mainChannel);
    this.masterDistortion = new Tone.Distortion(0).connect(this.masterReverb);

    /* Ca-driven master filter — binding sites 暴露 → 音色亮度 */
    this.caFilter = new Tone.Filter({
      type: 'lowpass',
      frequency: 700,
      rolloff: -24,
    }).connect(this.masterDistortion);

    /* Recovery 旁路滤波 — D 段慢慢关闭 */
    this.recoveryFilter = new Tone.Filter({
      type: 'lowpass',
      frequency: 4000,
      rolloff: -12,
    }).connect(this.masterReverb);

    this.modeConfig = { ...modeEffects.normal, mode: 'normal' };
  }

  async init(baseMp3Urls) {
    /* === Per-mode mp3 (容错加载) === */
    let urlByMode = {};
    if (typeof baseMp3Urls === 'string' && baseMp3Urls) {
      urlByMode = { normal: baseMp3Urls, brody: baseMp3Urls, mh: baseMp3Urls, myotonia: baseMp3Urls };
    } else if (baseMp3Urls && typeof baseMp3Urls === 'object') {
      urlByMode = baseMp3Urls;
    }
    const loadPromises = [];
    for (const mode of ['normal', 'brody', 'mh', 'myotonia']) {
      const url = urlByMode[mode];
      if (!url) continue;
      loadPromises.push(new Promise((resolve) => {
        const player = new Tone.Player({
          url, loop: false, autostart: false, volume: -8,
          onload:  () => { this.baseLayers[mode] = player;
                            console.log(`[AudioEngine] base layer "${mode}" loaded`); resolve(); },
          onerror: (e) => { console.warn(`[AudioEngine] base layer "${mode}" failed (skipping):`, e); resolve(); },
        }).connect(this.bgmHighpass);
      }));
    }
    await Promise.allSettled(loadPromises);

    /* ============== 事件层 synths ============== */

    /* AP — 短促电脉冲 (低 octaves + 极短 pitchDecay → 不像流行 kick) */
    this.synths.apClick = new Tone.MembraneSynth({
      pitchDecay: 0.008,
      octaves:    3.0,
      envelope:   { attack: 0.001, decay: 0.06, sustain: 0, release: 0.04 },
      volume:     -5,
    }).connect(this.caFilter);

    /* Ca spark — Ca²⁺ 峰短促亮点 */
    this.synths.caSpark = new Tone.MetalSynth({
      envelope:        { attack: 0.001, decay: 0.12, release: 0.08 },
      harmonicity:     5.1,
      modulationIndex: 22,
      resonance:       5000,
      octaves:         1.0,
      volume:          -16,
    }).connect(this.caFilter);

    /* Phase pad — 边界淡入, 不再宣告 */
    this.synths.phasePad = new Tone.PolySynth(Tone.AMSynth, {
      harmonicity: 1.5,
      envelope:    { attack: 1.6, decay: 0.6, sustain: 0.3, release: 2.4 },
      volume:      -22,
    }).connect(this.caFilter);

    /* ============== 持续层 synths ============== */

    /* Ca cloud — 极弱白噪 BP 作为"空气底", 主要粒子由 caParticle 提供 */
    this.caCloudFilter = new Tone.Filter({ type: 'bandpass', frequency: 4500, Q: 8 }).connect(this.caFilter);
    this.caCloudGain   = new Tone.Gain(0).connect(this.caCloudFilter);
    this.caCloudNoise  = new Tone.Noise('white').connect(this.caCloudGain);

    /* Ca particle — FMSynth poly, 像生物粒子的钟铃质感 */
    this.synths.caParticle = new Tone.PolySynth(Tone.FMSynth, {
      harmonicity:        3,
      modulationIndex:    3.2,
      oscillator:         { type: 'sine' },
      envelope:           { attack: 0.001, decay: 0.16, sustain: 0, release: 0.22 },
      modulation:         { type: 'sine' },
      modulationEnvelope: { attack: 0.001, decay: 0.12, sustain: 0.2, release: 0.12 },
      volume:             -18,
    }).connect(this.caFilter);

    /* CrossbridgeOstinato — triangle, 三模式 (probabilistic / locked / fragmenting) */
    this.synths.xbOstinato = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope:   { attack: 0.005, decay: 0.06, sustain: 0.18, release: 0.12 },
      volume:     -16,
    }).connect(this.caFilter);

    /* TensionPad — 持续 pedal, volume 跟 tensionPressure */
    this.synths.tensionPad = new Tone.PolySynth(Tone.AMSynth, {
      harmonicity: 0.5,
      envelope:    { attack: 1.5, decay: 0.5, sustain: 0.7, release: 2.5 },
      volume:      -38,
    }).connect(this.caFilter);

    /* Recovery drone — 持续低 sine pad, 音量跟 exhaleIntensity */
    this.synths.recoveryDrone = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sine' },
      envelope:   { attack: 2.5, decay: 0.8, sustain: 0.85, release: 5.0 },
      volume:     -42,
    }).connect(this.recoveryFilter);

    /* PressureSwell — 30s lock-in 用低频 swell (替代子鼓 hard hit) */
    this.synths.pressureSwell = new Tone.MonoSynth({
      oscillator:       { type: 'sine' },
      filter:           { type: 'lowpass', frequency: 200, Q: 0.5 },
      envelope:         { attack: 1.4, decay: 1.4, sustain: 0.6, release: 2.6 },
      filterEnvelope:   { attack: 1.6, decay: 1.0, sustain: 0.5, release: 2.0,
                          baseFrequency: 80, octaves: 2 },
      volume:           -10,
    }).connect(this.caFilter);

    /* ============== Loops ============== */

    /* Crossbridge ostinato (16n tick, mode-aware) */
    this.xbLoop = new Tone.Loop((time) => {
      this._tickOstinato(time);
    }, '16n');
    this.xbLoop.start(0);

    /* Calcium particle (32n tick, probability-driven) */
    this.particleLoop = new Tone.Loop((time) => {
      this._tickParticle(time);
    }, '32n');
    this.particleLoop.start(0);

    return this;
  }

  /* ============================================================
   * updatePhysiology — App 50ms tick 入口
   * ============================================================ */
  updatePhysiology({ ca = 0, tension = 0, xbFreq = 0, time = 0 }) {
    const k  = 0.25;  /* 一阶低通 (50ms tick → ~12 Hz cutoff) */
    const kB = 0.18;  /* breath envelope 平滑 (略慢) */

    /* === 基础参数 === */
    const caTarget      = saturate((ca - 0.18) / 1.4);
    this.caExposure    += (caTarget - this.caExposure) * k;

    const tensionTarget    = saturate(tension);
    this.tensionPressure  += (tensionTarget - this.tensionPressure) * k;

    const xbNorm         = saturate(xbFreq / 8);
    const gate           = Math.max(0, this.caExposure - 0.1) / 0.9;
    const targetDensity  = saturate(xbNorm * gate);
    this.ostinatoDensity += (targetDensity - this.ostinatoDensity) * k;

    /* === 段落状态机 === */
    this._applyClimaxState(time);
    this._applyRecoveryState(time);

    /* === 呼吸短语包络 (依赖 phase + recoveryIntensity) === */
    const dCadt = (ca - this._lastCa) / 0.05;  /* per-second */
    this._lastCa = ca;

    const inhaleTarget = saturate(Math.max(0, dCadt) / 1.2) * saturate(this.caExposure * 1.6);
    this.inhaleIntensity += (inhaleTarget - this.inhaleIntensity) * kB;

    const holdTarget = this.tensionPressure * (this.climaxIntensity * 0.6 + 0.4);
    this.holdIntensity += (holdTarget - this.holdIntensity) * kB;

    const exhaleFromCa    = saturate(Math.max(0, -dCadt) / 0.6);
    const exhaleFromPhase = this.recoveryIntensity;
    const exhaleTarget    = saturate(exhaleFromCa * 0.42 + exhaleFromPhase * 0.7);
    this.exhaleIntensity += (exhaleTarget - this.exhaleIntensity) * 0.2;

    /* === ostinato mode 由 phase 决定 === */
    this._applyOstinatoMode();

    /* === 推到各 layer === */
    this._applyCaFilter();
    this._applyCaCloud();
    this._applyTensionAndBed();
    this._applyRecoveryDrone();
    this._applyBgmGain(time);
    this._applyBgmDynamicEq(time);
  }

  /* ============== Layer 参数 ============== */

  _applyCaFilter() {
    const cfg = this.modeConfig;
    const exposure = saturate(this.caExposure * 0.85 + this.tensionPressure * 0.15);
    const open = cfg.shimmer_oversaturated ? cfg.filter_open * 1.18 : cfg.filter_open;
    const target = cfg.filter_base + exposure * (open - cfg.filter_base);
    this.caFilter.frequency.linearRampToValueAtTime(target, Tone.now() + 0.18);
  }

  _applyCaCloud() {
    /* caCloud 现在只是空气底, 主要粒子由 caParticle 提供 */
    const cfg = this.modeConfig;
    let cloud = this.caExposure * 0.024;
    if (cfg.shimmer_oversaturated) cloud *= 1.6;
    /* MH 残留: recovery 段仍保持最低底 */
    if (cfg.shimmer_oversaturated && this.currentAudioPhase === 'recovery') {
      cloud = Math.max(cloud, 0.022);
    }
    cloud = Math.min(cloud, 0.05);
    this.caCloudGain.gain.linearRampToValueAtTime(cloud, Tone.now() + 0.3);

    const center = 3500 + this.caExposure * 3500;
    this.caCloudFilter.frequency.linearRampToValueAtTime(center, Tone.now() + 0.3);
  }

  _applyTensionAndBed() {
    const t = this.tensionPressure;

    /* Distortion saturation */
    const distAmount = Math.min(this.modeConfig.distortion + t * 0.18, 0.85);
    this.masterDistortion.distortion = distAmount;

    /* Reverb wet duck — 张力高时空间被压紧 */
    const wet = this._reverbWetBase * (1 - t * 0.7);
    this.masterReverb.wet.linearRampToValueAtTime(wet, Tone.now() + 0.3);

    /* TensionPad volume — 身体重量 */
    if (this.synths.tensionPad) {
      const padVol = -38 + t * 16;
      this.synths.tensionPad.volume.linearRampToValueAtTime(padVol, Tone.now() + 0.3);
    }
    /* NOTE: BGM 音量自动化已搬到 _applyBgmGain (envelope 时间表 + 模式特异 recovery) */
  }

  _applyRecoveryDrone() {
    if (!this.synths.recoveryDrone) return;
    const cfg = this.modeConfig;
    let droneVol = -42 + this.exhaleIntensity * 22;  /* -42..-20 dB */

    /* Myotonia stutter — recovery 阶段 6 Hz 调制, 模拟 release 被反复打断 */
    if (cfg.ostinato_release_blocked && this.currentAudioPhase === 'recovery') {
      const t = this.transport.seconds;
      const stutter = 0.5 + 0.5 * Math.sin(t * 6 * Math.PI * 2);
      droneVol -= (1 - stutter) * 11;
    }

    /* MH 残留 — recovery 中 drone 仍保有底声, 像异常持续 */
    if (cfg.shimmer_oversaturated && this.currentAudioPhase === 'recovery') {
      droneVol = Math.max(droneVol, -28);
    }

    this.synths.recoveryDrone.volume.linearRampToValueAtTime(droneVol, Tone.now() + 0.3);
  }

  /* ============================================================
   * BGM 自动化 — 时间驱动的 envelope (与 transport 严格同步)
   *   0–8s    intro (-15 dB) → 渐入到 baseDb-3 (轻 duck)
   *   8–15s   baseDb-3       → baseDb (站定)
   *   15–26s  base 静态
   *   26–30s  base           → climaxDb  (建立屏息平台)
   *   30–42s  climaxDb 持平
   *   42–45s  climaxDb       → baseDb    (准备松动)
   *   45–60s  baseDb         → recoveryEndDb (各模式特异 recovery)
   * 由 updatePhysiology(time) 50 ms tick 驱动, 自动跟随 seek
   * ============================================================ */
  _applyBgmGain(time) {
    const cfg = BGM_POST_CONFIG[this.activeBaseMode];
    if (!cfg || !this.bgmDuckingGain) return;

    const baseDb        = cfg.baseDb;
    const introDb       = baseDb + (cfg.introExtraDuckDb ?? -5);
    const climaxDb      = cfg.climaxDb;
    const recoveryEndDb = cfg.recoveryEndDb ?? baseDb;
    const introHoldDb   = baseDb - 3;   /* 0-15s 略低于 base */

    let targetDb;
    if (time < 8) {
      targetDb = lerp(introDb, introHoldDb, time / 8);
    } else if (time < 15) {
      targetDb = lerp(introHoldDb, baseDb, (time - 8) / 7);
    } else if (time < 26) {
      targetDb = baseDb;
    } else if (time < 30) {
      targetDb = lerp(baseDb, climaxDb, (time - 26) / 4);
    } else if (time < 42) {
      targetDb = climaxDb;
    } else if (time < 45) {
      targetDb = lerp(climaxDb, baseDb, (time - 42) / 3);
    } else {
      targetDb = lerp(baseDb, recoveryEndDb, saturate((time - 45) / 15));
    }

    const target = dbToGain(targetDb);
    this.bgmDuckingGain.gain.linearRampToValueAtTime(target, Tone.now() + 0.12);
  }

  /* Brody 在 recovery 段对 150-250 / 250-700 Hz 做额外动态 duck — 让出 recoveryDrone 的低中频 */
  _applyBgmDynamicEq(time) {
    const mode = this.activeBaseMode;
    const cfg = BGM_POST_CONFIG[mode];
    if (!cfg) return;

    let extraLowMid = 0;
    let extraMid    = 0;

    if (mode === 'brody' && time >= 45) {
      const recProg = saturate((time - 45) / 15);
      extraLowMid = -3 * recProg;   /* 150-250Hz 渐 -3 dB */
      extraMid    = -2 * recProg;   /* 250-700Hz 渐 -2 dB */
    }

    const lowMidTarget = (cfg.eq.lowMid ?? 0) + extraLowMid;
    const midTarget    = (cfg.eq.mid    ?? 0) + extraMid;

    if (this.bgmLowMidEq) {
      this.bgmLowMidEq.gain.linearRampToValueAtTime(lowMidTarget, Tone.now() + 0.3);
    }
    if (this.bgmMidEq) {
      this.bgmMidEq.gain.linearRampToValueAtTime(midTarget, Tone.now() + 0.3);
    }
  }

  /* mode 切换时刷新静态 EQ + highpass (动态 lowMid/mid 由 _applyBgmDynamicEq 接管) */
  _applyBgmModeChain(mode) {
    const cfg = BGM_POST_CONFIG[mode];
    if (!cfg) return;
    const r = 0.25;
    if (this.bgmHighpass) {
      this.bgmHighpass.frequency.linearRampToValueAtTime(cfg.highpassHz, Tone.now() + r);
    }
    if (this.bgmLowEq)     this.bgmLowEq.gain.linearRampToValueAtTime(cfg.eq.low ?? 0,         Tone.now() + r);
    if (this.bgmHighMidEq) this.bgmHighMidEq.gain.linearRampToValueAtTime(cfg.eq.highMid ?? 0, Tone.now() + r);
    if (this.bgmAirEq)     this.bgmAirEq.gain.linearRampToValueAtTime(cfg.eq.air ?? 0,         Tone.now() + r);
    /* lowMid 和 mid 由 _applyBgmDynamicEq 在 tick 中持续维护, 这里不直接写, 避免冲突 */
  }

  _applyClimaxState(time) {
    let phase, climaxIntensity;
    if (time < 5)                                   { phase = 'rest';              climaxIntensity = 0; }
    else if (time < 15)                             { phase = 'twitch';            climaxIntensity = 0; }
    else if (time < PHASE_BUILD_START)              { phase = 'summation';         climaxIntensity = 0; }
    else if (time < PHASE_CLIMAX_ENTER) {
      phase = 'building';
      climaxIntensity = (time - PHASE_BUILD_START) / (PHASE_CLIMAX_ENTER - PHASE_BUILD_START);
    } else if (time < PHASE_CLIMAX_RELEASE_PREP) {
      phase = 'climax';
      climaxIntensity = 1.0;
    } else if (time < PHASE_RELEASE) {
      phase = 'climax_releasing';
      climaxIntensity = 1 - (time - PHASE_CLIMAX_RELEASE_PREP) / (PHASE_RELEASE - PHASE_CLIMAX_RELEASE_PREP);
    } else                                          { phase = 'recovery';          climaxIntensity = 0; }

    /* 30s 第一次进入 climax → 触发 lockIn (低频 swell, 不是子鼓) */
    if (this.currentAudioPhase !== 'climax' && phase === 'climax' && !this._lockInTriggered) {
      this._triggerLockIn();
      this._lockInTriggered = true;
    }
    /* seek 回 climax 之前 → 重置 flag, 允许下次再触发 */
    if (time < PHASE_CLIMAX_ENTER) {
      this._lockInTriggered = false;
    }

    this.currentAudioPhase = phase;
    this.climaxIntensity = climaxIntensity;
  }

  _applyRecoveryState(time) {
    if (time >= PHASE_RELEASE) {
      this.recoveryIntensity = saturate((time - PHASE_RELEASE) / (TOTAL_DURATION - PHASE_RELEASE));
      const cfg = this.modeConfig;
      const closeRate = cfg.recovery_speed === 'slow'    ? 0.4
                      : cfg.recovery_speed === 'blocked' ? 0.0
                      : 1.0;
      const recCutoff = 4000 - this.recoveryIntensity * 3000 * closeRate;
      this.recoveryFilter.frequency.linearRampToValueAtTime(recCutoff, Tone.now() + 0.4);
    } else {
      this.recoveryIntensity = 0;
    }
  }

  _applyOstinatoMode() {
    const phase = this.currentAudioPhase;
    let mode;
    if (phase === 'climax')                  mode = 'locked';
    else if (phase === 'climax_releasing')   mode = 'locked';
    else if (phase === 'recovery')           mode = 'fragmenting';
    else                                     mode = 'probabilistic';

    /* 进入 locked → 重置 step, 让 motif 走从头干净 */
    if (mode === 'locked' && this._ostinatoMode !== 'locked') {
      this._ostinatoStep = 0;
    }
    this._ostinatoMode = mode;
  }

  _triggerLockIn() {
    /* Sostenuto Lock — 低频压力 swell, 不是 trailer 大鼓 */
    if (this.synths.pressureSwell) {
      this.synths.pressureSwell.triggerAttackRelease('A1', 3.6, undefined, 0.55);
    }
    /* 微弱 phase pad accent — 不超过 swell 的存在感 */
    if (this.synths.phasePad) {
      const motif = this.modeConfig.motif || ['C3', 'G3', 'D4'];
      this.synths.phasePad.triggerAttackRelease([motif[0], motif[2]], '1n', undefined, 0.3);
    }
  }

  /* ============== CrossbridgeOstinato 16n tick ==============
   * 三种行为模式:
   *   probabilistic  随机 gate (summation / building) — 像横桥逐渐成形
   *   locked         确定 16n 走 motif (climax) — 系统进入持续工作
   *   fragmenting    丢音 + velocity 衰减 (recovery) — 解体
   */
  _tickOstinato(time) {
    if (this.caExposure < 0.10) return;

    const cfg = this.modeConfig;
    const motif = cfg.motif || ['C4', 'E4', 'G4', 'C5'];
    const mode  = this._ostinatoMode;

    let note, velocity;

    if (mode === 'locked') {
      /* climax: 确定走 motif, velocity 跟 holdIntensity */
      note = motif[this._ostinatoStep % motif.length];
      velocity = Math.min(0.45 + this.holdIntensity * 0.4, 0.85);
      /* climax_releasing 时随 climaxIntensity 衰减 */
      if (this.currentAudioPhase === 'climax_releasing') {
        velocity *= 0.55 + this.climaxIntensity * 0.45;
      }
    } else if (mode === 'fragmenting') {
      /* recovery: 丢音概率随 exhale 上升, velocity 逐步衰减 */
      const fragGate = saturate(0.55 - this.exhaleIntensity * 0.45);
      if (Math.random() > fragGate) return;
      note = motif[this._ostinatoStep % motif.length];
      velocity = Math.min(0.32 + this.tensionPressure * 0.4, 0.7) * (1 - this.exhaleIntensity * 0.55);
      /* myotonia: stutter, 偶发乱跳 */
      if (cfg.ostinato_release_blocked && Math.random() < 0.35) {
        note = motif[Math.floor(Math.random() * motif.length)];
      }
      /* MH: 持续 jitter */
      if (cfg.ostinato_jitter > 0 && Math.random() < cfg.ostinato_jitter * 1.5) {
        note = motif[Math.floor(Math.random() * motif.length)];
      }
    } else {
      /* probabilistic (默认): 概率 gate */
      if (this.ostinatoDensity < 0.04) return;
      if (Math.random() > this.ostinatoDensity) return;
      note = motif[this._ostinatoStep % motif.length];
      velocity = Math.min(0.32 + this.tensionPressure * 0.5, 0.85);
      if (cfg.ostinato_jitter > 0 && Math.random() < cfg.ostinato_jitter) {
        note = motif[Math.floor(Math.random() * motif.length)];
      }
    }

    try { this.synths.xbOstinato.triggerAttackRelease(note, '32n', time, velocity); }
    catch (e) { /* voice steal 偶发, 忽略 */ }
    this._ostinatoStep++;
  }

  /* ============== Calcium particle 32n tick ==============
   * 概率源: inhaleIntensity (释放) + caExposure (持续) + exhaleIntensity (回收尾迹)
   * 音池: phase / mode 决定 register (高频粒子 / 中位 / 低位下行 / MH 残留高频)
   */
  _tickParticle(time) {
    const caExp = this.caExposure;
    if (caExp < 0.08) return;

    const inhaleProb  = this.inhaleIntensity * 0.6;
    const sustainProb = caExp * 0.22;
    const exhaleProb  = this.exhaleIntensity * 0.32;
    const probability = Math.min(inhaleProb + sustainProb + exhaleProb, 0.55);

    if (Math.random() > probability) return;

    const cfg = this.modeConfig;
    let pool;
    if (this.currentAudioPhase === 'recovery') {
      /* MH 残留: recovery 中混入异常高频粒子 */
      if (cfg.shimmer_oversaturated && Math.random() < 0.32) {
        pool = CA_PARTICLES_RESIDUAL_MH;
      } else {
        pool = CA_PARTICLES_LOW;   /* 下行音池 */
      }
    } else if (this.exhaleIntensity > 0.3) {
      pool = CA_PARTICLES_MID;
    } else {
      pool = CA_PARTICLES_HIGH;
    }
    const note = pool[Math.floor(Math.random() * pool.length)];

    let velocity = 0.18 + caExp * 0.32 + this.inhaleIntensity * 0.18;
    if (this.currentAudioPhase === 'recovery') velocity *= 0.7;
    velocity = Math.min(velocity, 0.7);

    try { this.synths.caParticle.triggerAttackRelease(note, '32n', time, velocity); }
    catch (e) { /* voice steal */ }
  }

  /* ============================================================
   * 事件层 (csv 调度)
   * ============================================================ */
  scheduleEvents(events, mode, intensity = 1.0) {
    this.clearSchedule();

    const filtered = events.filter((e) => e.mode === mode);
    const cfg = modeEffects[mode] || modeEffects.normal;
    this.modeConfig = { ...cfg, mode };
    this._reverbWetBase = cfg.reverb_wet;
    this._ostinatoStep = 0;
    this._lastApTime = -Infinity;
    this._lastCaPeakTime = -Infinity;

    filtered.forEach((event) => {
      /* xb_motif 不再硬触发 — ostinato Loop 接管 */
      if (event.type === 'xb_motif') return;

      if (event.type === 'Ca_peak') {
        if (event.time - this._lastCaPeakTime < this._caPeakMinGap) return;
        this._lastCaPeakTime = event.time;
      }
      if (event.type === 'AP') {
        if (event.time - this._lastApTime < this._apMinGap) return;
        this._lastApTime = event.time;
      }

      const t = event.time / intensity;
      const id = this.transport.schedule((time) => {
        this.triggerEvent(event, time);
      }, t);
      this.scheduledIds.push(id);
    });
  }

  triggerEvent(event, time) {
    const cfg = this.modeConfig;
    switch (event.type) {
      case 'AP': {
        /* AP velocity 时间衰减: 5-15s 是单次抽搐主角, 之后让位给 Ca / ostinato */
        const t = this.transport.seconds;
        let velocity = 0.7;
        if (t > 15) velocity *= 0.6;
        if (t > 30) velocity *= 0.45;
        if (t > 45) {
          velocity = cfg.ap_residual_after_release ? 0.5 : 0.18;
        }
        this.synths.apClick.triggerAttackRelease('C2', '32n', time, velocity);
        break;
      }
      case 'Ca_peak': {
        const pitch = shiftPitch(event.pitch || 'C5', cfg.bell_pitch_shift);
        const velocity = Math.min(0.42 + this.caExposure * 0.4, 0.85);
        this.synths.caSpark.frequency.setValueAtTime(noteToFreq(pitch), time);
        this.synths.caSpark.triggerAttackRelease('16n', time, velocity);
        break;
      }
      case 'phase':
        /* phase pad 极弱, 不再宣告 — 真正的 "段落感" 由 layer 重新编配 */
        this.synths.phasePad.triggerAttackRelease(['C3', 'G3', 'D4'], '2n', time, 0.25);
        break;
      default:
        break;
    }
  }

  applyMode(mode) {
    const cfg = modeEffects[mode] || modeEffects.normal;
    this.modeConfig = { ...cfg, mode };
    this.masterReverb.decay = cfg.reverb_decay;
    this.masterReverb.wet.value = cfg.reverb_wet;
    this._reverbWetBase = cfg.reverb_wet;
    this.masterDistortion.distortion = cfg.distortion;

    if (this.activeBaseMode !== mode) {
      const wasPlaying = this._isActiveBasePlaying();
      this._stopActiveBase();
      this.activeBaseMode = mode;
      if (wasPlaying) this._startActiveBaseAt(this.transport.seconds);
    }
    /* 同步 BGM 后处理链 (highpass + 静态 EQ) — 不重建节点, 只 ramp 参数 */
    this._applyBgmModeChain(mode);
  }

  /* 向后兼容: 旧 setTension API */
  setTension(tension01) {
    this.updatePhysiology({
      ca: tension01 * 1.2, tension: tension01, xbFreq: 0,
      time: this.transport.seconds,
    });
  }

  /* 视觉同步 — Scene/UI 可订阅 */
  getAudioState() {
    return {
      currentAudioPhase: this.currentAudioPhase,
      caExposure:        this.caExposure,
      tensionPressure:   this.tensionPressure,
      ostinatoDensity:   this.ostinatoDensity,
      ostinatoMode:      this._ostinatoMode,
      climaxIntensity:   this.climaxIntensity,
      recoveryIntensity: this.recoveryIntensity,
      inhaleIntensity:   this.inhaleIntensity,
      holdIntensity:     this.holdIntensity,
      exhaleIntensity:   this.exhaleIntensity,
    };
  }

  /* ============== Base layer 内部工具 ============== */
  _isActiveBasePlaying() {
    const p = this.baseLayers[this.activeBaseMode];
    return !!(p && p.loaded && p.state === 'started');
  }
  _stopActiveBase() {
    const p = this.baseLayers[this.activeBaseMode];
    if (p && p.loaded) { try { p.stop(); } catch (e) { /* */ } }
  }
  _stopAllBase() {
    Object.values(this.baseLayers).forEach((p) => {
      if (p && p.loaded) { try { p.stop(); } catch (e) { /* */ } }
    });
  }
  _startActiveBaseAt(seconds) {
    const p = this.baseLayers[this.activeBaseMode];
    if (!p || !p.loaded) return;
    const dur     = p.buffer.duration;
    const offset  = (dur > BASE_LAYER_OFFSET ? BASE_LAYER_OFFSET : 0) + seconds;
    const playLen = Math.min(BASE_LAYER_DURATION - seconds, dur - offset);
    if (playLen > 0) { try { p.start(0, offset, playLen); } catch (e) { /* */ } }
  }

  /* ============== Transport ============== */
  play() {
    this._lockInTriggered = false;

    /* 同步 BGM 后处理链 — 确保 EQ + gain 与当前 mode/time 一致 (避免初次 play 失静音 / 错 EQ) */
    this._applyBgmModeChain(this.activeBaseMode);
    if (this.bgmDuckingGain) this.bgmDuckingGain.gain.cancelScheduledValues(Tone.now());
    this._applyBgmGain(this.transport.seconds);
    this._applyBgmDynamicEq(this.transport.seconds);

    this._startActiveBaseAt(this.transport.seconds);
    this.transport.start();

    /* 启动持续层 (tensionPad pedal + recoveryDrone pedal + caCloud air) */
    if (this.synths.tensionPad) {
      this.synths.tensionPad.releaseAll();
      this.synths.tensionPad.triggerAttack(['C2', 'G2'], Tone.now() + 0.05);
    }
    if (this.synths.recoveryDrone) {
      this.synths.recoveryDrone.releaseAll();
      this.synths.recoveryDrone.triggerAttack(['C2', 'G2'], Tone.now() + 0.05);
    }
    if (this.caCloudGain) {
      this.caCloudGain.gain.cancelScheduledValues(Tone.now());
    }
    if (this.caCloudNoise && this.caCloudNoise.state !== 'started') {
      try { this.caCloudNoise.start(); } catch (e) { /* */ }
    }
  }

  pause() {
    this.transport.pause();

    /* BGM 220 ms fade-out 后停 mp3 — 不硬切, 不 click */
    if (this.bgmDuckingGain) {
      this.bgmDuckingGain.gain.cancelScheduledValues(Tone.now());
      this.bgmDuckingGain.gain.linearRampToValueAtTime(0, Tone.now() + 0.22);
    }
    Object.values(this.baseLayers).forEach((p) => {
      if (p && p.loaded) {
        try { p.stop(Tone.now() + 0.25); } catch (e) { /* */ }
      }
    });

    if (this.synths.tensionPad)    this.synths.tensionPad.releaseAll();
    if (this.synths.recoveryDrone) this.synths.recoveryDrone.releaseAll();

    /* caCloud 200ms fade */
    if (this.caCloudGain) {
      this.caCloudGain.gain.cancelScheduledValues(Tone.now());
      this.caCloudGain.gain.linearRampToValueAtTime(0, Tone.now() + 0.22);
    }
    if (this.caCloudNoise && this.caCloudNoise.state === 'started') {
      try { this.caCloudNoise.stop(Tone.now() + 0.25); } catch (e) { /* */ }
    }
  }

  stop() {
    this.transport.stop();
    this.transport.position = 0;
    this._lockInTriggered = false;

    if (this.bgmDuckingGain) {
      this.bgmDuckingGain.gain.cancelScheduledValues(Tone.now());
      this.bgmDuckingGain.gain.linearRampToValueAtTime(0, Tone.now() + 0.18);
    }
    Object.values(this.baseLayers).forEach((p) => {
      if (p && p.loaded) {
        try { p.stop(Tone.now() + 0.22); } catch (e) { /* */ }
      }
    });

    if (this.synths.tensionPad)    this.synths.tensionPad.releaseAll();
    if (this.synths.recoveryDrone) this.synths.recoveryDrone.releaseAll();
    if (this.caCloudGain) {
      this.caCloudGain.gain.cancelScheduledValues(Tone.now());
      this.caCloudGain.gain.linearRampToValueAtTime(0, Tone.now() + 0.18);
    }
    if (this.caCloudNoise && this.caCloudNoise.state === 'started') {
      try { this.caCloudNoise.stop(Tone.now() + 0.22); } catch (e) { /* */ }
    }
  }

  seek(seconds) {
    const t = Math.max(0, Math.min(60, seconds));
    this.transport.seconds = t;
    this._stopActiveBase();
    if (this.transport.state === 'started') this._startActiveBaseAt(t);
    if (t < PHASE_CLIMAX_ENTER) this._lockInTriggered = false;
  }

  setPlaybackRate(rate) {
    this.transport.bpm.value = 120 * rate;
  }

  clearSchedule() {
    this.scheduledIds.forEach((id) => this.transport.clear(id));
    this.scheduledIds = [];
  }

  /* ============== Cleanup ============== */
  dispose() {
    this.clearSchedule();
    if (this.xbLoop)        { try { this.xbLoop.stop(); this.xbLoop.dispose(); }                catch (e) { /* */ } }
    if (this.particleLoop)  { try { this.particleLoop.stop(); this.particleLoop.dispose(); }    catch (e) { /* */ } }
    Object.values(this.synths).forEach((s) => { if (s) { try { s.dispose(); } catch (e) { /* */ } } });
    if (this.caCloudNoise)    { try { this.caCloudNoise.dispose(); }    catch (e) { /* */ } }
    if (this.caCloudGain)     { try { this.caCloudGain.dispose(); }     catch (e) { /* */ } }
    if (this.caCloudFilter)   { try { this.caCloudFilter.dispose(); }   catch (e) { /* */ } }
    if (this.caFilter)        { try { this.caFilter.dispose(); }        catch (e) { /* */ } }
    if (this.recoveryFilter)  { try { this.recoveryFilter.dispose(); }  catch (e) { /* */ } }
    if (this.masterDistortion){ try { this.masterDistortion.dispose(); }catch (e) { /* */ } }
    if (this.masterReverb)    { try { this.masterReverb.dispose(); }    catch (e) { /* */ } }
    if (this.bgmHighpass)     { try { this.bgmHighpass.dispose(); }     catch (e) { /* */ } }
    if (this.bgmLowEq)        { try { this.bgmLowEq.dispose(); }        catch (e) { /* */ } }
    if (this.bgmLowMidEq)     { try { this.bgmLowMidEq.dispose(); }     catch (e) { /* */ } }
    if (this.bgmMidEq)        { try { this.bgmMidEq.dispose(); }        catch (e) { /* */ } }
    if (this.bgmHighMidEq)    { try { this.bgmHighMidEq.dispose(); }    catch (e) { /* */ } }
    if (this.bgmAirEq)        { try { this.bgmAirEq.dispose(); }        catch (e) { /* */ } }
    if (this.bgmDuckingGain)  { try { this.bgmDuckingGain.dispose(); }  catch (e) { /* */ } }
    if (this.mainChannel)     { try { this.mainChannel.dispose(); }     catch (e) { /* */ } }
    if (this.bedChannel)      { try { this.bedChannel.dispose(); }      catch (e) { /* */ } }
    Object.values(this.baseLayers).forEach((p) => { if (p) { try { p.dispose(); } catch (e) { /* */ } } });
  }
}

/* ============== Helpers ============== */

function saturate(x) {
  return Math.max(0, Math.min(1, x));
}

function noteToFreq(note) {
  if (typeof note === 'number') return note;
  const A4 = 440;
  const map = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
  const m = note.match(/^([A-G])(#|b)?(\d)$/);
  if (!m) return A4;
  const [, letter, accidental, octStr] = m;
  let semitone = map[letter];
  if (accidental === '#') semitone += 1;
  if (accidental === 'b') semitone -= 1;
  const octave = parseInt(octStr, 10);
  const n = semitone + (octave - 4) * 12;
  return A4 * Math.pow(2, n / 12);
}

function shiftPitch(note, semitones) {
  if (!semitones) return note;
  const f = noteToFreq(note) * Math.pow(2, semitones / 12);
  return f;
}
