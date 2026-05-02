# 肌节交响曲 · Sarcomere Symphony — 实施计划

> 数据驱动的分子声音化(sonification)+ 同步可视化 + 交互病理切换
> 《人体解剖生理学》理论课大作业 · 题目 4 · 协和医班 2024

---

## 一、项目目标

### 题目
**肌肉的滑行学说和兴奋-收缩偶联机制**

### 形式
一个网页作品。打开后:左侧是 Three.js 渲染的肌节 3D 模型,右侧是说明面板,底部是控制条。**点击播放,你既能听到肌肉收缩的"音乐",又能看到分子层面的同步动画**。可以拖滑块改"运动剧烈程度",可以切换"正常/Brody/恶性高热/肌强直"四种生理状态,每种状态下音乐和动画都跟着重新计算。

### 关键日期
- 启动:2026-04-30
- 截止:2026-05-17 24:00 提交至 qixiaoyue@bit.edu.cn
- 现场展示:最后一次课
- 总工期:**17 天**

### 评分锚点
| 项目 | 分值 | 我们的策略 |
|---|---|---|
| 创新性 | 10 | sonification 形式国内本科生几乎绝无第二人,稳满 |
| 逻辑完整性 | 5 | ECC 全流程 + 4 种病理对照,叙事完整 |
| 科学性与准确性 | 5 | 简化 Huxley 1957 模型驱动,引用 EMBO Reports/ACS Nano,稳满 |
| 数字化表现力加分 | 5 | 视觉风格克制学术 + 配色 + 字体,争取 4–5 |

---

## 二、技术架构

```
┌─────────────────────────────────────────┐
│  Python ECC 数学模型(简化 Huxley)       │
│  → ecc_timeseries.csv  (每 1 ms 采样)   │
│  → ecc_events.csv      (离散事件表)     │
└─────────────────────────────────────────┘
                  ↓ fetch
┌─────────────────────────────────────────┐
│  浏览器: papaparse 解析 csv             │
│  ↓                                      │
│  Tone.js 主时间轴(Tone.getTransport()) │
│  ├─ 背景层: AIVA mp3 (Tone.Player)      │
│  └─ 事件层: 实时合成                    │
│      ├─ AP → MembraneSynth (鼓)         │
│      ├─ Ca²⁺ → MetalSynth (铃,音高随浓度) │
│      ├─ 横桥 → PolySynth (4 音符 motif) │
│      └─ 阶段切换 → AMSynth (pad 和弦)   │
│  ↓ 共用同一时间                         │
│  Three.js (R3F): 肌节 3D 场景           │
│  ├─ actin/myosin 几何 + 材质            │
│  ├─ Ca²⁺ 粒子 (随 [Ca²⁺] 浓度生成)      │
│  └─ 张力曲线驱动滑行位置                │
└─────────────────────────────────────────┘
                  ↓
┌─────────────────────────────────────────┐
│  React UI 控件                          │
│  ├─ 播放/暂停                           │
│  ├─ 病理模式切换(4 种)                  │
│  ├─ 运动剧烈程度滑块                    │
│  └─ 映射规则解释面板(科学性论证)        │
└─────────────────────────────────────────┘
```

---

## 三、映射规则

| 生理事件 | 音乐元素 | Tone.js 对应 |
|---|---|---|
| 静息态 | 长低音 pad (drone) | AIVA mp3 + AMSynth |
| 神经冲动到达 | 短促 synth stab | MembraneSynth |
| AP 沿肌膜传播 | 鼓点 kick(每次 AP 一次) | MembraneSynth |
| AP 频率 | 鼓点节奏密度 | Transport BPM |
| T 管 → DHPR 偶联 | glissando 上升音 | Synth + portamento |
| Ca²⁺ 释放 | 铃声 arpeggio | MetalSynth |
| [Ca²⁺] 浓度 | 铃声音高(高浓度=高音) | 实时 frequency |
| troponin-Ca 结合 | 和弦从小调 → 大调 | PolySynth chord switch |
| tropomyosin 让位 | 滤波器开启 | Filter cutoff sweep |
| 横桥循环 | 4 音符 motif (C-E-G-C) | Sequence |
| 横桥循环频率 | motif 速度 | Sequence interval |
| 张力曲线 | 主旋律音量包络 | Volume LFO |
| **病理:Brody 病** | Ca²⁺ 回收变慢→铃声拖尾 | Reverb decay 增大 |
| **病理:恶性高热** | RyR 失控→铃声密集刺耳 | Distortion + 高频堆叠 |
| **病理:肌强直** | AP 不停止→鼓点持续 | 持续 trigger |

---

## 四、14 天日历(✓ = 已完成,◇ = 你来做,◐ = 部分完成)

### Week 1(04-30 → 05-06):数据 + 原型

| 日期 | 任务 | 状态 |
|---|---|---|
| Day 1 (04-30) | Python ECC 模拟 + 前端骨架 | ✓ 已完成 |
| Day 2 | 听感原型(已被 Tone.js 实现取代) | ✓ 跳过 |
| Day 3 | AIVA 生成 base layer | ◇ 你来做(用 docs/AIVA-prompts.md) |
| Day 4–5 | Tone.js 事件层调通 | ✓ 已完成 |
| Day 6 | csv 加载 + Transport 调度 + 声音设计精修 | ✓ 已完成 |

### Week 2(05-07 → 05-13):可视化 + 交互

| 日期 | 任务 | 状态 |
|---|---|---|
| Day 7–8 | Three.js 肌节场景 + T 管 + SR + tropomyosin + troponin | ✓ 已完成 |
| Day 9 | 横桥 4 步动画 + Ca²⁺ 粒子从 SR 流向 actin | ✓ 已完成 |
| Day 10–11 | 4 病理模式 + 强度滑块 + 模式独立音乐人格 | ✓ 已完成 |
| Day 12 | 映射规则解释 + 中英双语 + 文献引用 | ✓ 已完成 |
| Day 13 | 视觉 polish + 时间轴 + 字幕系统 + 演示模式(F 键) | ✓ 已完成 |

### Week 3(05-14 → 05-17):测试 + 提交

| 日期 | 任务 | 状态 |
|---|---|---|
| Day 14 | 教室设备测试 + 录屏 fallback mp4 | ◇ 你来做 |
| Day 15 | 部署 GitHub Pages + 二维码海报 | ◇ 你来做(materials 已备齐) |
| Day 16 | 现场讲稿 + 彩排 | ✓ 讲稿就位,彩排你做 |
| Day 17 | 邮件提交 + 现场展示 | ◇ 你来做(模板已写好) |

**项目当前完成度 ≈ 90%**;剩下 10% 是你必须亲自动手的部分(AIVA 生成、设备测试、Git 部署、现场展示)。

---

## 五、风险与兜底

| 风险 | 应对 |
|---|---|
| Safari audio context 时序漂移 | Day 14 录屏成 mp4,现场 fallback 直接放视频 |
| AIVA mp3 听感不达预期 | 轮换 AIVA/Suno/Udio/Stable Audio 4 家,出 20 版选最好 |
| Tone.js 学习曲线超预期 | 跳过实时合成,用 Suno/AIVA 出整段 mp3 + GSAP 时间轴硬切 |
| 14 天压不下来 | 跳过 Day 11,改成 4 个固定病理切换按钮,省 2 天 |
| 教室单声道喇叭 | 混音确保中频清晰,低频不依赖 |

---

## 六、参考文献

1. Huxley AF (1957). Muscle structure and theories of contraction. *Prog Biophys Biophys Chem* 7:255-318.
2. Bers DM (2002). Cardiac excitation-contraction coupling. *Nature* 415:198-205.
3. Buehler MJ (2019). A self-consistent sonification method to translate amino acid sequences into musical compositions. *ACS Nano* 13(7):7471-7482.
4. Braun et al. (2024). Listening to life: Sonification for enhancing discovery in biological research. *Biotechnol Bioeng*.
5. The sound of science: Data sonification has emerged as alternative to visualization (2024). *EMBO Reports* 25:e44319.

---

## 七、起步指令

```bash
# 1. 跑数据层
cd "F:/生理解剖学实验/人体解剖生理学理论课大作业/sarcomere-symphony/data"
pip install -r requirements.txt
python generate_ecc.py

# 2. 启动前端
cd ../web
npm install
npm run dev
# 浏览器打开 http://localhost:5173
```
