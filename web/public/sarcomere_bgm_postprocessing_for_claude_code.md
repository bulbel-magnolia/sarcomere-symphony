# 肌节交响曲 · 四段 BGM 后处理实施说明（给 Claude Code）

## 0. 任务背景

项目中有两层声音：

1. **实时事件层**：由 Tone.js / Web Audio 根据 ECC 仿真数据实时生成，负责 AP、Ca²⁺ 粒子、横桥 ostinato、tensionPad、recoveryDrone 等生理机制声音。
2. **BGM 底层 mp3**：四种模式各一段，用作舞台幕布、空间气氛和情绪底色。

这份说明的目标不是重新生成音乐，而是对已有四段 mp3 做工程后处理，让它们更好地和事件层叠加。

当前四段音频：

| mode | 文件名 | 当前判断 |
|---|---|---|
| normal | `Sarcomere Air Chamber.mp3` | 可用，方向正确，需轻微 EQ / duck |
| brody | 当前新版 Brody mp3 | 可用但偏厚，尤其 45–60s recovery 段需要明显削薄 |
| mh | `Glass Fever Chamber.mp3` | 可用，气质对，90s / 网页 30s 附近需平滑 |
| myotonia | `Myotonia Glass Room.mp3` | 可用，模式气质清楚，需挖中频避免和 blocked ostinato 打架 |

实际使用方式：

- mp3 从 **原音频第 60 秒** 开始截取 60 秒。
- 原音频 `60–120s` 对应网页播放 `0–60s`。
- 原音频 `90s` 对应网页 `30s`，也就是 Sostenuto / lock-in。
- 原音频 `105s` 对应网页 `45s`，也就是 recovery / exhale 开始。

---

## 1. 总体后处理目标

BGM 不是完整歌曲，不应该成为主角。  
它应该是：

> 透明、克制、可被 duck 的舞台空气层。

后处理原则：

1. **给事件层让频段**  
   事件层已经占据：
   - `60–80Hz`：AP / membrane pulse
   - `80–300Hz`：lockIn swell、tensionPad、recoveryDrone
   - `250–1000Hz`：xbOstinato、Ca spark
   - `1–5kHz`：Ca particle / caCloud

2. **BGM 不要抢 30s lock-in**  
   30s 是系统锁入张力平台，不是 drop。BGM 只需要空间收紧，不要额外制造高潮 hit。

3. **45–60s 必须留给 recovery 层**  
   D 段是 SERCA / Ca²⁺ 回收和肌肉舒张。BGM 应该逐渐变薄，而不是继续维持厚低频。

4. **四种模式差异主要靠自动化与 EQ，而不是只靠音量**  
   不同病理模式在 release、residue、stutter、heat、drag 上表现不同。

---

## 2. 建议的统一处理链

建议为 BGM 单独建立处理链，不要直接把 `Tone.Player` 接到 `Destination`。

推荐链路：

```ts
Player
  -> bgmHighpass
  -> bgmLowMidEQ
  -> bgmMidDipEQ
  -> bgmAirShelf
  -> bgmModeGain
  -> bgmDuckingGain
  -> bgmChannel
  -> master / destination
```

如果项目里已经有 `bedChannel`，可以在 `bedChannel` 前面增加这些节点。

### Tone.js 可选实现

可以用 Tone.js 节点：

```ts
const bgmHighpass = new Tone.Filter({
  type: "highpass",
  frequency: 90,
  rolloff: -12,
});

const bgmLowMidEQ = new Tone.EQ3({
  low: 0,
  mid: -2,
  high: 0,
  lowFrequency: 180,
  highFrequency: 1400,
});

const bgmModeGain = new Tone.Gain(1);
const bgmDuckingGain = new Tone.Gain(1);
```

Tone.js 的 `EQ3` 不够精细时，可以使用原生 Web Audio `BiquadFilterNode` 做多个 peaking filter：

- highpass: `80–100Hz`
- peaking cut: `150–250Hz`
- peaking cut: `250–700Hz`
- optional peaking cut: `700–1500Hz`

---

## 3. 统一自动化建议

### 3.1 全局音量

不要使用原计划的 `-8dB` 作为所有 BGM 的默认音量。  
建议四个模式统一降低到：

```txt
normal:   -10dB
brody:    -12dB
mh:       -10dB
myotonia: -10.5dB
```

### 3.2 开头 fade in

网页 `0–8s`，也就是 mp3 原音频 `60–68s`，BGM 应该更远、更空。

建议：

```txt
0–8s: BGM 从 -18dB 到目标基础音量渐入
0–15s: 仍可比基础音量低 3–5dB
```

目的：

- 给 rest / twitch 留空间；
- 让第一次 AP / Ca spark 更像“系统被点亮”。

### 3.3 Climax duck

网页 `30–45s` 是事件层最满的区域。  
建议 BGM duck：

```txt
normal:   duck 到 -14.5dB 或 -15dB
brody:    duck 到 -16dB
mh:       duck 到 -15.5dB 或 -16dB
myotonia: duck 到 -15dB
```

注意：  
duck 应该有平滑过渡，不要瞬间跳变。

建议包络：

```txt
26–30s: gradually duck
30–42s: duck hold
42–45s: prepare release
45–60s: 按各 mode recovery 策略处理
```

### 3.4 Recovery 段自动化

网页 `45–60s` 是最重要的后处理区。  
不要让 BGM 在这里继续顶住。

建议：

```txt
45–60s: 根据 mode 做不同 release envelope
```

- normal：干净释放，持续变弱。
- brody：慢慢变弱，但保留残留；不能厚着不退。
- mh：整体下降，但保留少量高频热残余。
- myotonia：整体很薄，但保留小的中高频卡顿空气。

---

## 4. 四种模式的具体处理参数

下面的 dB 值是建议初始值，可以在听感测试时微调。

---

## 4.1 normal · `Sarcomere Air Chamber.mp3`

### 当前问题

- 整体方向正确；
- 90s / 网页 30s 没有明显 drop；
- 45s 后 release 成立；
- 但开头 `60–65s` 仍略响；
- `90–102s` 中频略满，可能遮盖 ostinato。

### 推荐处理

#### 音量

```txt
baseGain: -10dB
0–8s fade in: -18dB -> -10dB
30–45s duck: -15dB
45–60s: 维持自然 release，可轻微再降 1–2dB
```

#### EQ

```txt
Highpass: 85Hz, Q 0.7, -12dB/oct
150–250Hz: -2dB
250–700Hz: -2.5dB
700–1500Hz: -1.5dB during 30–45s only
1–5kHz: 不需要明显削，保留空气感
```

#### 重点

normal 要保持：

> 干净、透明、协调、有弹性。

不要处理得太暗，也不要把 45–60s 切得过干。

---

## 4.2 brody · 新版 Brody mp3

### 当前问题

- 情绪方向正确：沉重、疲惫、拖滞；
- 但是仍然偏厚；
- `105–120s` 没有真正变弱；
- `150–250Hz` 在 recovery 段过多，会压住 recoveryDrone；
- `250–700Hz` 仍然会遮住 ostinato / Ca spark。

### 推荐处理

#### 音量

```txt
baseGain: -12dB
0–15s: 额外 -5dB
26–45s: duck 到 -16dB
45–60s: 从 -14dB 慢慢 fade 到 -20dB 左右
```

注意：  
Brody 的 45–60s 不是干净消失，而是“拖滞地变薄”。  
所以不要直接 hard fade out，而是做长尾衰减。

#### EQ

```txt
Highpass: 95–100Hz
80–150Hz: -3dB
150–250Hz: -5dB，尤其 45–60s
250–700Hz: -4dB
700–1500Hz: -1.5dB
1–5kHz: 保留少量空气，不要全削掉
```

#### Recovery 段动态 EQ

如果实现能力允许，Brody 最需要动态 EQ：

```txt
45–60s:
  150–250Hz 额外 duck 2–3dB
  250–700Hz 额外 duck 1–2dB
```

目的：  
让 SERCA / recovery 层在 D 段能够露出来。

#### 重点

Brody 不是“厚重悲伤”，而是：

> 想释放，但释放很慢；想呼出，但呼不干净。

所以后处理必须体现“逐渐变薄，但残留不散”。

---

## 4.3 mh · `Glass Fever Chamber.mp3`

### 当前问题

- 危险感、过热感成立；
- 没有变成动作片，这是好的；
- 但 `90s` / 网页 `30s` 附近进入平台时动态变化略突兀；
- `90–105s` 中频厚度可能和 locked ostinato 叠满。

### 推荐处理

#### 音量

```txt
baseGain: -10dB
0–15s: 额外 -5dB
26–30s: 可略微抬 1dB，平滑进入 30s
30–45s: duck 到 -15.5dB 或 -16dB
45–60s: 整体下降，但保留少量高频热残余
```

#### 90s / 网页 30s 平滑

如果文件在网页 30s 附近突然变强，请做平滑：

```txt
26–30s: BGM 不要突然降低或突然升高，做线性过渡
30–34s: 避免任何额外 gain bump
```

不要添加 impact，不要添加 transient。

#### EQ

```txt
Highpass: 90Hz
80–150Hz: -2dB
150–300Hz: -2.5dB
250–700Hz: -3dB during 30–45s
700–1500Hz: -2dB during 30–45s
3–6kHz: 视情况保留少量“热感”，不要过刺
```

#### 重点

MH 要保留：

> 危险、过热、不稳定、临床危机感。

但不要像：

> action trailer / horror hit / EDM build-up。

30s 要像“过热平台锁定”，不是“爆发”。

---

## 4.4 myotonia · `Myotonia Glass Room.mp3`

### 当前问题

- 三首病理里最贴近模式气质；
- 干、紧、卡住、房间感明确；
- 但 `250–700Hz` 比较明显，可能和 blocked ostinato 抢位置；
- `150–300Hz` 也会和 tension / recovery 低中频重叠；
- 45–60s 要保留“停不干净”，但不能压住事件层 stutter。

### 推荐处理

#### 音量

```txt
baseGain: -10.5dB 或 -11dB
0–8s: fade in，额外 -5dB
30–45s: duck 到 -15dB
45–60s: 如果事件层 stutter 明显，再额外 -2dB
```

#### EQ

```txt
Highpass: 90Hz
150–300Hz: -3dB
250–700Hz: -5dB，重点处理
700–1500Hz: -2dB
1–5kHz: 轻微保留，给玻璃房间感
```

#### 重点

myotonia 要保留：

> 干、紧、薄、卡住、停不干净。

不要把 BGM 的 repeating motif 做成主节奏。  
真正的 blocked rhythm 应该由事件层的 `ostinato_release_blocked` 和 residual AP 表现。

---

## 5. 推荐的模式配置对象

可以考虑在代码里定义一个配置对象。

```ts
type BgmMode = "normal" | "brody" | "mh" | "myotonia";

type BgmPostConfig = {
  baseDb: number;
  introExtraDuckDb: number;
  climaxDb: number;
  recoveryEndDb?: number;
  highpassHz: number;
  eq: {
    low80_150Db?: number;
    lowMid150_250Db?: number;
    mid250_700Db?: number;
    highMid700_1500Db?: number;
    air3000_6000Db?: number;
  };
};

export const BGM_POST_CONFIG: Record<BgmMode, BgmPostConfig> = {
  normal: {
    baseDb: -10,
    introExtraDuckDb: -5,
    climaxDb: -15,
    recoveryEndDb: -12,
    highpassHz: 85,
    eq: {
      lowMid150_250Db: -2,
      mid250_700Db: -2.5,
      highMid700_1500Db: -1.5,
    },
  },

  brody: {
    baseDb: -12,
    introExtraDuckDb: -5,
    climaxDb: -16,
    recoveryEndDb: -20,
    highpassHz: 100,
    eq: {
      low80_150Db: -3,
      lowMid150_250Db: -5,
      mid250_700Db: -4,
      highMid700_1500Db: -1.5,
    },
  },

  mh: {
    baseDb: -10,
    introExtraDuckDb: -5,
    climaxDb: -16,
    recoveryEndDb: -14,
    highpassHz: 90,
    eq: {
      low80_150Db: -2,
      lowMid150_250Db: -2.5,
      mid250_700Db: -3,
      highMid700_1500Db: -2,
      air3000_6000Db: 0,
    },
  },

  myotonia: {
    baseDb: -10.5,
    introExtraDuckDb: -5,
    climaxDb: -15,
    recoveryEndDb: -13,
    highpassHz: 90,
    eq: {
      lowMid150_250Db: -3,
      mid250_700Db: -5,
      highMid700_1500Db: -2,
      air3000_6000Db: 0,
    },
  },
};
```

---

## 6. Gain 自动化伪代码

下面是概念伪代码。请按现有项目结构适配。

```ts
function dbToGain(db: number) {
  return Math.pow(10, db / 20);
}

function scheduleBgmGain(mode: BgmMode, transportStartTime = 0) {
  const cfg = BGM_POST_CONFIG[mode];

  const base = dbToGain(cfg.baseDb);
  const intro = dbToGain(cfg.baseDb + cfg.introExtraDuckDb);
  const climax = dbToGain(cfg.climaxDb);
  const recoveryEnd = dbToGain(cfg.recoveryEndDb ?? cfg.baseDb);

  const gain = bgmDuckingGain.gain;

  gain.cancelScheduledValues(0);

  // web 0s
  gain.setValueAtTime(intro, 0);

  // 0–8s fade in
  gain.linearRampToValueAtTime(base, 8);

  // 26–30s enter duck
  gain.setValueAtTime(base, 26);
  gain.linearRampToValueAtTime(climax, 30);

  // 30–42s hold
  gain.setValueAtTime(climax, 42);

  // 42–45s prepare release
  gain.linearRampToValueAtTime(base, 45);

  // 45–60s mode-specific release
  gain.linearRampToValueAtTime(recoveryEnd, 60);
}
```

注意：

- 如果使用 Tone.Transport schedule，请以 Transport 时间调度，不要用 `setTimeout`。
- seek 时必须重新计算当前时刻的 gain 和 EQ 状态。
- pause / resume 时不要产生 click。

---

## 7. EQ 自动化建议

如果实现成本较高，可以先做静态 EQ。  
优先顺序：

1. Highpass
2. 250–700Hz cut
3. 150–250Hz cut
4. 30–45s 动态 duck
5. 45–60s Brody 动态 low-mid duck

### 静态 EQ 最小可行版本

```txt
所有模式：
Highpass 90Hz
250–700Hz -3dB

Brody：
150–250Hz 额外 -4dB

Myotonia：
250–700Hz 总削到 -5dB

MH：
30–45s BGM gain 再低 1dB

Normal：
保持透明，不要过度削
```

---

## 8. Claude Code 实施要求

请 Claude Code 做以下事情：

1. 找到当前 BGM / Tone.Player / bedChannel 的实现位置。
2. 在 BGM 播放链路中加入后处理节点。
3. 为四个 mode 增加 `BGM_POST_CONFIG`。
4. 实现：
   - highpass
   - low-mid / mid EQ cut
   - intro fade
   - climax duck
   - recovery mode-specific gain envelope
5. 确保 mode 切换时：
   - 不重复创建音频节点；
   - 不叠加旧的 automation；
   - 不出现 click / pop；
   - Transport 不停时 BGM 能同位接上。
6. seek 时重新应用当前时间点的自动化状态。
7. pause 时做 100–300ms fade，不要硬切。
8. 保持事件层为主，BGM 始终是 bed。

---

## 9. 验收标准

### normal

- 开头 0–8s 足够远；
- 30s 没有 drop；
- 45s 后干净 release；
- 不抢 ostinato。

### brody

- 45–60s 明显变薄；
- 仍有残留，但不是厚 pad；
- recoveryDrone 能听出来；
- 不再压住 150–300Hz。

### mh

- 危险感存在；
- 30s 附近不突兀；
- 不像动作片；
- 事件层的 Ca 过饱和和 distortion 仍是主角。

### myotonia

- 干、紧、卡住；
- 但中频不抢事件层 blocked ostinato；
- 45–60s 有“停不干净”的空气，而不是主节奏。

---

## 10. 一句话目标

> 把四段 BGM 从“单独能听的背景音乐”削薄成“能和生理事件层共存的舞台空气”，让事件层负责机制，BGM 负责空间与病理气质。
