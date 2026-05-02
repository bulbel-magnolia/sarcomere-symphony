# 肌节交响曲 · Sarcomere Symphony

> 数据驱动的分子声音化 — 把肌肉滑行学说与兴奋-收缩偶联机制做成可听、可看、可玩的交互作品

《人体解剖生理学》理论课大作业 · 题目 4 · 协和医班 2024

---

## 设计理念

PowerPoint 不能让人理解 Ca²⁺ 释放的瞬态、横桥循环的节律、强直收缩和单次收缩在节奏上的根本差异。**音乐可以**——人类听觉对时间序列的敏感度数倍于视觉。这件作品把整个 ECC 过程的简化 Huxley 数学模型实时驱动音乐合成,并同步可视化,让"听到肌肉在工作"变成可能。

## 三层并行

1. **数据层**:Python 跑简化 Huxley 模型,输出每 1 ms 一个采样点的 Ca²⁺、激活度、张力时序
2. **音频层**:Tone.js 在浏览器实时合成事件音,叠加 AIVA 生成的 cinematic ambient 背景
3. **可视层**:Three.js + R3F 渲染粗细肌丝、横桥、Ca²⁺ 粒子,与音频同时间轴驱动

## 启动

```bash
# Step 1: 生成数据
cd data
pip install -r requirements.txt
python generate_ecc.py

# Step 2: 启动前端
cd ../web
npm install
npm run dev
```

打开 http://localhost:5173

## 病理模式

四种切换:**正常 / Brody 病 (SERCA2 缺陷) / 恶性高热 (RyR1 突变) / 肌强直 (Cl⁻ 通道病)**。每种对应不同的"音乐失控"模式,让听者能从声学层面直觉感受到分子在哪里出错。

## 文件结构

```
sarcomere-symphony/
├── PLAN.md                 # 14 天实施计划(详)
├── README.md               # 本文件
├── data/
│   ├── generate_ecc.py    # ECC 数学模拟
│   ├── requirements.txt
│   └── *.csv              # 输出数据
├── web/
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   ├── public/data/       # csv 复制到这里供前端 fetch
│   └── src/
│       ├── App.jsx
│       ├── audio/         # Tone.js 引擎和映射规则
│       ├── scene/         # Three.js 肌节场景
│       ├── ui/            # React UI 控件
│       └── utils/         # csv 加载工具
└── docs/
    └── presentation-notes.md  # 现场讲稿
```

## 引用

- Huxley AF. *Prog Biophys Biophys Chem* 1957;7:255-318.
- Bers DM. *Nature* 2002;415:198-205.
- Buehler MJ. *ACS Nano* 2019;13(7):7471-7482.
- Braun et al. *Biotechnol Bioeng* 2024.
- *EMBO Reports* 2024;25:e44319.

## License

MIT — 鼓励作为"共享电子资源"被同学传播、修改、复用。
