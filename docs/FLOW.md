# 项目流程图集

> 五张图,从五个角度回答"每一步在干嘛"

---

## 1. 17 天工期 · 时间维度

```
2026-04-30 ━━━━━━ 05-06 ━━━━━━ 05-13 ━━━━━━ 05-17(截止)
 ▲                  ▲             ▲              ▲
 │                  │             │              │
Day 1              Day 6        Day 13         Day 17
数据 + 骨架        音乐跑通     可视化+交互    提交+现场展示
                    完成         全部完成
═══════════════════════════════════════════════════════════
WEEK 1            ┃ WEEK 2     ┃ WEEK 3
数据 + 原型       ┃ 可视化     ┃ 测试 + 提交
                  ┃ + 交互     ┃
                  ┃            ┃
[✓ Day 1 完成]    [pending]    [pending]
 - generate_ecc.py
 - csv 数据
 - 前端骨架(Day 4–5 提前完成)
 - 演示讲稿(Day 16 提前完成)
 - AIVA 提示词库(Day 3 准备好)
```

**当前进度**:Day 1 完成度 ≈ 200% (本计划 Day 1 + Day 4–5 + Day 16 同时落地)。

---

## 2. 数据流 · 从模型到耳朵和眼睛

```mermaid
flowchart TB
    subgraph py["① Python 数据层 (本机离线)"]
        M[简化 Huxley 1957<br/>横桥模型]
        M -->|每 1 ms 采样 60 s × 4 模式| TS[ecc_timeseries.csv<br/>60 000 行 × 17 列]
        M -->|离散事件| EV[ecc_events.csv<br/>5 096 条事件]
    end

    subgraph br["② 浏览器加载 (启动一次)"]
        TS -->|fetch + papaparse| MEM_TS[内存: 列式数组]
        EV -->|fetch + papaparse| MEM_EV[内存: 事件列表]
    end

    subgraph audio["③ 音频层 (实时)"]
        MEM_EV --> SCH[AudioEngine.scheduleEvents<br/>挂载到 Tone.Transport]
        SCH --> SYNTH[四类合成器<br/>MembraneSynth · MetalSynth<br/>PolySynth · AMSynth]
        AIVA[aiva-base.mp3] --> PLAYER[Tone.Player]
        SYNTH & PLAYER --> FX[Distortion → Reverb]
        FX --> SPK([🔊 喇叭])
    end

    subgraph vis["④ 视觉层 (实时)"]
        MEM_TS --> UF[SarcomereScene.useFrame<br/>60 Hz]
        UF -->|读 Tone.Transport.seconds| LOOK[查 timeseries 当前张力]
        LOOK --> R3F[R3F 渲染:<br/>actin 滑行 · 横桥旋转 · Ca²⁺ 粒子]
        R3F --> EYE([👁 屏幕])
    end

    UI[Controls + Sliders] -->|mode / intensity| SCH
    UI -->|mode 直接传| UF
```

**核心**:Python 一次性出 csv,浏览器加载后**音频和视觉共用同一个 `Tone.Transport` 时间轴**——所以耳朵听到鼓点的瞬间,眼睛看到的肌节状态一定对齐。

---

## 3. 代码文件依赖关系

```mermaid
graph LR
    HTML[index.html] --> MAIN[main.jsx]
    MAIN --> APP[App.jsx]

    APP --> ENG[audio/AudioEngine.js]
    APP --> SCENE[scene/SarcomereScene.jsx]
    APP --> CTRL[ui/Controls.jsx]
    APP --> EXP[ui/MappingExplain.jsx]
    APP --> LOAD[utils/ecc-loader.js]

    ENG --> MAP[audio/mappings.js]
    CTRL --> MAP
    EXP --> MAP

    LOAD -.fetch.-> CSV1[(public/data/<br/>ecc_events.csv)]
    LOAD -.fetch.-> CSV2[(public/data/<br/>ecc_timeseries.csv)]

    ENG -.fetch.-> MP3[(public/<br/>aiva-base.mp3)]

    style MAP fill:#ff7e47,color:#fff
    style APP fill:#4a9eff,color:#fff
```

**关键关系**:`mappings.js` 是 single source of truth(橙色),被引擎和 UI 同时读;`App.jsx` 是状态中心(蓝色),所有子组件通过 prop 接收数据。

---

## 4. 生理过程 → 音乐 → 视觉 三轨对应

```
┌────────────────────────┬─────────────────────────┬──────────────────────────┐
│ 生理过程               │ 音乐元素                │ 视觉响应                  │
├────────────────────────┼─────────────────────────┼──────────────────────────┤
│ 静息态                 │ 长 pad drone (AIVA)     │ 暗色 + 粒子静默          │
│ 神经冲动到达           │ synth stab              │ Z 线短闪                 │
│ AP 沿肌膜传播 ────────→│ 低音鼓 kick             │ 膜表面涟漪 (后续加)      │
│ Ca²⁺ 释放 ───────────→│ 金属铃 (音高=[Ca²⁺])    │ 黄色粒子涌出             │
│ [Ca²⁺] 浓度上升        │ 铃声音高升高            │ 粒子密度增大             │
│ troponin-Ca 结合 ─────→│ 和弦小调 → 大调         │ 细肌丝高亮               │
│ tropomyosin 让位       │ 滤波器 cutoff sweep     │ 细肌丝色相变化           │
│ 横桥循环 (4 步) ──────→│ motif C-E-G-C 上行      │ 横桥旋转 (power stroke)  │
│ 横桥循环频率           │ motif 速度              │ 旋转角速度               │
│ 张力上升 ─────────────→│ 主旋律音量包络          │ actin 向中心滑行         │
│ ───────────────────────┼─────────────────────────┼──────────────────────────│
│ 病理: Brody (SERCA 慢) │ 铃声拖尾长 + 大混响     │ 粒子滞留时间长           │
│ 病理: MH (RyR1 失控)   │ 铃声密集刺耳 + 失真     │ 粒子持续涌出             │
│ 病理: 肌强直 (AP 不停) │ 鼓点持续不归零          │ actin 持续不松开         │
└────────────────────────┴─────────────────────────┴──────────────────────────┘
                               ▲                          ▲
                               │                          │
                          mappings.js 定义             SarcomereScene
                          AudioEngine 触发              useFrame 驱动
```

**这张表就是科学性 5 分的核心证据** — 每条对应都在 `audio/mappings.js` 里有 `rationale` 字段说明"为什么这样映射"。

---

## 5. 用户交互响应链

```mermaid
sequenceDiagram
    participant U as 用户
    participant APP as App.jsx
    participant ENG as AudioEngine
    participant TR as Tone.Transport
    participant SCN as SarcomereScene

    Note over U,SCN: 启动阶段(只发生一次)
    U->>APP: 打开网页
    APP->>APP: useEffect: loadEvents + loadTimeseries
    APP->>ENG: new AudioEngine() + init(mp3url)
    ENG->>ENG: 创建 4 类合成器 + reverb 总线
    APP->>U: setReady(true) → 按钮可用

    Note over U,SCN: 用户切换病理模式
    U->>APP: 点击 'Brody 病'
    APP->>ENG: scheduleEvents(events, 'brody', 1.0)
    ENG->>TR: clear(旧 ids)
    ENG->>TR: schedule(每个 brody 事件)
    APP->>ENG: applyMode('brody')
    ENG->>ENG: reverb.decay = 8.0 (拖尾变长)
    Note over SCN: useFrame 自动用新 mode<br/>查 timeseries 列 tension_brody

    Note over U,SCN: 用户点击播放
    U->>APP: 点 ▶
    APP->>U: await Tone.start() (unlock AudioContext)
    APP->>ENG: play()
    ENG->>TR: start()
    loop 每 1/60 秒
        TR-->>SCN: Tone.Transport.seconds
        SCN->>SCN: 读 timeseries[idx] 算张力 → 滑行
        SCN->>SCN: 读 xb_freq → 横桥旋转
    end
    loop 每个事件触发时刻
        TR->>ENG: 回调 triggerEvent
        ENG->>ENG: 合成器发声
    end

    Note over U,SCN: 用户拖强度滑块
    U->>APP: intensity = 1.4
    APP->>ENG: scheduleEvents(events, mode, 1.4)
    ENG->>TR: 重新挂事件 (时间 ÷ 1.4 → 更密集)
```

**响应链的关键**:用户动作 → App state 变化 → useEffect 触发引擎重调度 → 下次播放/继续播放时立即生效。**没有刷新页面、没有重新加载 csv** —— 所有切换都在内存里完成。

---

## 6. 一句话总览

每一步在干嘛 —

| 阶段 | 在干嘛 | 为什么 |
|---|---|---|
| **数据层** | 用 Python 算出 ECC 全程的 60 秒数学模拟 | 没有数据就没有 sonification |
| **csv 加载** | 浏览器把 csv 解析成内存对象 | 让 JS 可以 O(1) 访问 |
| **AudioEngine** | 把"事件列表"变成"什么时间该响什么音色"的调度 | 这是 sonification 的灵魂 |
| **Three.js Scene** | 把"时序数据"变成"什么时间该看到什么动画"的驱动 | 让视觉与听觉对齐 |
| **Controls** | 让用户改 mode / intensity | 交互性 = 创新性 10 分的核心 |
| **MappingExplain** | 把映射规则和文献暴露给读者 | 科学性 5 分的证据 |
| **现场展示** | 边播边讲解 + 病理切换 + 同学扫码玩 | 把"作业"变成"事件" |
