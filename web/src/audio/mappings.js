/**
 * 生理事件 → 音乐元素的映射规则
 * single source of truth: AudioEngine 和 UI 解释面板都从这里读
 *
 * 改一处全局生效。每条都附 rationale 字段,直接构成科学性论证。
 */
export const mappings = {
  AP: {
    label_zh: '动作电位 (AP)',
    label_en: 'Action Potential',
    sound:    '低音鼓 kick (Tone.MembraneSynth)',
    rationale:
      'AP 是离散瞬态事件, 鼓的瞬态包络与之匹配; ' +
      '音高低于其他层避免遮蔽, 让听者一耳分辨.',
  },
  Ca_peak: {
    label_zh: 'Ca²⁺ 释放峰',
    label_en: 'Ca²⁺ Release Peak',
    sound:    '金属铃 (Tone.MetalSynth), 音高随 [Ca²⁺] 升高',
    rationale:
      '高泛音 + 衰减包络模拟 Ca²⁺ "扩散" 的感觉; ' +
      '音高映射浓度让听者直觉理解强度.',
  },
  xb_motif: {
    label_zh: '横桥循环',
    label_en: 'Cross-bridge Cycle',
    sound:    '4 音符 motif C-E-G-C (Tone.PolySynth)',
    rationale:
      '4 音对应横桥四步 (ATP 结合 → 水解 → power stroke → ADP+Pi 释放); ' +
      '上行音阶象征化学能 → 机械能的传递.',
  },
  phase: {
    label_zh: '生理阶段切换',
    label_en: 'Phase Transition',
    sound:    'AM pad 和弦 (Tone.AMSynth)',
    rationale:
      '阶段切换是结构性事件, 长时值的和弦在听觉上 "标记" 时间结构.',
  },
};

/**
 * 病理模式对应的音色规则.
 * 每种模式有 5 个维度的差异: reverb / distortion / bell pitch shift / motif 调式 / filter sweep.
 * 这样切换模式时, 整段音乐人格变化, 不只是音色滤镜.
 */
export const modeEffects = {
  normal: {
    // 健康肌肉: 干净, 大调, 进取
    reverb_decay:    4.0,
    reverb_wet:      0.25,
    distortion:      0,
    bell_pitch_shift: 0,
    motif:           ['C4', 'E4', 'G4', 'C5'],   // 大三和弦上行
    filter_base:     800,
    filter_open:     6000,
    description_zh:  'Allegro Vivace · 健康肌肉',
    description_en:  'Allegro Vivace · healthy activation',
    /* 生理行为参数 (供 AudioEngine v2 读取) */
    recovery_speed:           'fast',     // fast | slow | incomplete | blocked
    ostinato_jitter:          0,          // 0..1 — 随机替音概率
    ap_residual_after_release: false,     // D 段是否残留 AP
    ostinato_release_blocked: false,      // D 段 ostinato 是否仍 stutter
    shimmer_oversaturated:    false,      // Ca cloud 过饱和 + filter 过冲
  },
  brody: {
    // SERCA2 缺陷: Ca²⁺ 滞留, 听感"沉重不解"
    reverb_decay:    8.0,
    reverb_wet:      0.45,
    distortion:      0,
    bell_pitch_shift: 0,
    motif:           ['C4', 'Eb4', 'G4', 'C5'],  // 小三和弦
    filter_base:     400,
    filter_open:     3000,
    description_zh:  'Adagio Lamentoso · SERCA2 回收迟缓',
    description_en:  'Adagio Lamentoso · slow calcium reuptake',
    recovery_speed:           'slow',
    ostinato_jitter:          0,
    ap_residual_after_release: false,
    ostinato_release_blocked: false,
    shimmer_oversaturated:    false,
  },
  mh: {
    // RyR1 失控: 高频 + 失真, 听感"危险逼近"
    reverb_decay:    3.0,
    reverb_wet:      0.3,
    distortion:      0.4,
    bell_pitch_shift: 7,
    motif:           ['C4', 'Eb4', 'Gb4', 'A4'], // 减和弦 (tense)
    filter_base:     1200,
    filter_open:     8000,
    description_zh:  'Furioso · RyR1 钙释放失控',
    description_en:  'Furioso · runaway calcium release',
    recovery_speed:           'incomplete',
    ostinato_jitter:          0.18,
    ap_residual_after_release: false,
    ostinato_release_blocked: false,
    shimmer_oversaturated:    true,
  },
  myotonia: {
    // Cl⁻ 通道病: AP 不停, 听感"卡住"
    reverb_decay:    5.0,
    reverb_wet:      0.3,
    distortion:      0.2,
    bell_pitch_shift: 0,
    motif:           ['C4', 'C4', 'C4', 'C4'],   // 单音重复, 锁死
    filter_base:     600,
    filter_open:     4500,
    description_zh:  'Stretto Bloccato · 氯通道放松受阻',
    description_en:  'Stretto Bloccato · locked chloride rhythm',
    recovery_speed:           'blocked',
    ostinato_jitter:          0,
    ap_residual_after_release: true,
    ostinato_release_blocked: true,
    shimmer_oversaturated:    false,
  },
};

export const modeLabels = {
  normal:   { zh: 'I · Allegro Vivace · 健康', en: 'I · Allegro Vivace · 健康' },
  brody:    { zh: 'II · Adagio Lamentoso · Brody 肌病', en: 'II · Adagio Lamentoso · Brody 肌病' },
  mh:       { zh: 'III · Furioso · 恶性高热', en: 'III · Furioso · 恶性高热' },
  myotonia: { zh: 'IV · Stretto Bloccato · 先天性肌强直', en: 'IV · Stretto Bloccato · 先天性肌强直' },
};
