# AIVA 提示词储备 · Day 3 用

> 5 版 prompt + AIVA 下拉选项映射. 每版生成 2-3 个 take, 选最好的作 base layer.

---

## ⚠️ 重要 — AIVA UI 怎么对应这些 prompt

**AIVA 免费档不吃自由文本 prompt**, 走 "Style + Key + BPM" 下拉选单的方式. 下面 5 版 prompt 是给 Suno / Udio / Stable Audio 准备的, 同时附 AIVA UI 翻译表 (左边是 prompt 版本, 右边是 AIVA 应该怎么选).

### AIVA 下拉选单翻译表

| Prompt 版本 | AIVA Style | Key | BPM | 备注 |
|---|---|---|---|---|
| V1 标准 cinematic | Cinematic | C minor | 80 | 第一选择, 经典电影感 |
| V2 暗黑 | Modern Cinematic | D minor | 75 | Trent Reznor 风, 戏剧张力 |
| V3 温暖 | Cinematic 或 Piano | A minor | 90 | Ólafur Arnalds 风, 人文 |
| V4 glitch | Electronic | C minor | 85 | Aphex Twin 风, 科幻 |
| V5 minimal | **Ambient** | C major | 70 | Brian Eno 风, **最留白, 推荐先试** |

### AIVA 通用配置(任何版本都按这个设)

- **Duration**: 选 **1 minute** (我们目标 60 秒)
- **Number of compositions**: 选最大值 (通常 **3**)
- **Time signature**: 4/4 (默认)

### 不用 AIVA 的备选

5 版 prompt 都能直接贴去 **Suno** / **Udio** / **Stable Audio** 三家:
- Suno: https://suno.com (每天 10 首免费, 输出最完整)
- Udio: https://udio.com (音质口碑略好)
- Stable Audio: https://stableaudio.com (偏 instrumental beds, 最接近我们要的"留白底层")

如果 AIVA 三个 take 都不满意, 复制下面任一版到 Suno, 30 秒重新生成一个版本.

---

---

## V1 — Standard Cinematic Ambient

```
Style: Cinematic Ambient / Sci-fi Atmospheric
Tempo: 80–90 BPM, evolving
Duration: 60 seconds
Mood: Quiet beginning → building tension → climactic release;
      microscopic intimacy meets cellular grandeur.
Instrumentation:
  - Sustained synth pads (warm, evolving)
  - Sub-bass drone (felt more than heard, no melody)
  - Sparse high-register bell tones (leave space for events)
  - NO drums, NO percussion, NO clear melody, NO vocals
Reference vibe: Hans Zimmer "Cornfield Chase",
                Max Richter "On the Nature of Daylight",
                Jóhann Jóhannsson "Arrival".
Note: This is a base layer for scientific data sonification of muscle
      contraction. Leave sonic space (mid-register) for synthetic event
      sounds to be added on top.
```

## V2 — Darker / 更暗黑

把 V1 的 mood 改为:
```
Mood: Dark, brooding, microscopic dread building into release.
```
参考:Trent Reznor / Atticus Ross 风格. 适合突出"病理失控"叙事.

## V3 — Warmer / 更温暖人文

```
Mood: Warm, hopeful, observing life at its smallest scale with reverence.
```
参考:Ólafur Arnalds, Nils Frahm. 适合突出"生命的精妙".

## V4 — Glitch Electronic / 电子故障感

```
Style: Glitch Ambient / IDM
Instrumentation: Granular synth textures, occasional digital artifacts,
                 subtle clicks, evolving sub-bass.
Reference vibe: Aphex Twin "Selected Ambient Works II", Tim Hecker.
```

## V5 — Minimal / 极简

```
Style: Minimal Ambient
Instrumentation: ONE evolving pad, slow attack, heavy reverb, occasional
                 long-tail bell. Almost silent in moments.
Reference vibe: Brian Eno "Music for Airports", Stars of the Lid.
```

---

## 选型标准

1. **必须留白**: 中频要空, 给 Tone.js 事件层让位
2. **不能太响**: -8 dB 是 base layer 的目标音量, prompt 里强调 "subtle, not foreground"
3. **不能太抢戏**: 没有清晰旋律, 没有节奏明显的鼓
4. **可循环**: 60 s 末尾要自然回到 60 s 开头, 现场可能想多放一段

---

## 备选工具

如果 AIVA 出来效果都不满意:
- **Suno v4.5** — 更强的整体感, prompt 里务必加 "instrumental only, no vocals"
- **Stable Audio** — 更适合 sound design / textural beds, 偏抽象
- **Udio** — 类似 Suno 但近期音质口碑略好
