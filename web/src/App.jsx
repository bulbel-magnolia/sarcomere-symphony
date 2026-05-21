import React, { useEffect, useState, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { AnimatePresence, motion } from 'framer-motion';
import * as Tone from 'tone';
import SarcomereScene from './scene/SarcomereScene.jsx';
import Controls         from './ui/Controls.jsx';
import CastLegendSidebar from './ui/CastLegendSidebar.jsx';
import LoadingScreen    from './ui/LoadingScreen.jsx';
import TimelineDisplay  from './ui/TimelineDisplay.jsx';
import CaptionOverlay   from './ui/CaptionOverlay.jsx';
import InfoCard         from './ui/InfoCard.jsx';
import QuickTourBanner, { hasSeenTour, markTourSeen, clearTourSeen } from './ui/QuickTourBanner.jsx';
import TourCaptionOverlay, { TOUR_SCRIPT } from './ui/TourCaptionOverlay.jsx';
import QRCodeOverlay from './ui/QRCodeOverlay.jsx';
import { AudioEngine }                  from './audio/AudioEngine.js';
import { loadEvents, loadTimeseries }   from './utils/ecc-loader.js';
import { modeLabels }                   from './audio/mappings.js';

const PROGRAMME_NOTES = {
  normal: {
    title: 'I · Allegro Vivace',
    zh: '肌肉应答得很干脆，收紧之后又干净地放开。Ca²⁺ 短暂涌出，横桥成组拉动，张力升起又落下。声音像一支配合默契的室内乐——轻快、清楚、有弹性。',
  },
  brody: {
    title: 'II · Adagio Lamentoso',
    zh: '肌肉已经收紧，却迟迟松不开。回收 Ca²⁺ 的泵慢了下来，放松被一直延后。低音于是拖着长长的尾巴，像一次没能完全呼出去的气。',
  },
  mh: {
    title: 'III · Furioso',
    zh: '信号关不上，系统开始过热。Ca²⁺ 不断涌出，张力一层叠一层，回不到稳定。声音变得紧、亮、带刺，像一台停不下来的微型机器。',
  },
  myotonia: {
    title: 'IV · Stretto Bloccato',
    zh: '这一章不是爆发，是卡住。肌肉每次想松开，都被新的电信号拉回收缩。声音被困在一个短促循环里，像一步始终迈不出去。',
  },
};

const settle = {
  hiddenLeft: { opacity: 0, x: -16 },
  hiddenRight: { opacity: 0, x: 12 },
  hiddenBottom: { opacity: 0, y: 10 },
  show: (delay = 0) => ({
    opacity: 1,
    x: 0,
    y: 0,
    transition: { delay, duration: 0.72, ease: [0.22, 0.61, 0.36, 1] },
  }),
};

const NUMERAL_BY_MODE = { normal: 'I', brody: 'II', mh: 'III', myotonia: 'IV' };
const TOTAL_SECONDS = 60;

function formatClock(sec) {
  const s = Math.max(0, Math.min(sec, TOTAL_SECONDS));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(Math.floor(s % 60)).padStart(2, '0');
  return `${mm}:${ss}`;
}

export default function App() {
  // 1) 唯一 state 源: App
  const [ready,       setReady]       = useState(false);
  const [playing,     setPlaying]     = useState(false);
  const [mode,        setMode]        = useState('normal');
  const [intensity,   setIntensity]   = useState(1.0);
  const [time,        setTime]        = useState(0);
  const [eccData,     setEccData]     = useState(null);
  const [presentMode, setPresentMode] = useState(false);  // F 键切换
  const [selectedKey, setSelectedKey] = useState(null);
  const [hoveredKey,  setHoveredKey]  = useState(null);
  const [showBanner,  setShowBanner]  = useState(false);
  const [tourActive,  setTourActive]  = useState(false);
  const [freeToast,   setFreeToast]   = useState(false);
  const [qrOpen,      setQrOpen]      = useState(false);

  // 2) AudioEngine 用 ref 持有, 不进 React state (避免 rerender)
  const engineRef = useRef(null);

  // F 键 / Esc 键监听 — 演示模式切换
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'f' || e.key === 'F') setPresentMode((p) => !p);
      if (e.key === 'Escape')              setPresentMode(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // 3) 启动时一次性: 加载数据 + 初始化引擎
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [events, timeseries] = await Promise.all([
        loadEvents('./data/ecc_events.csv'),
        loadTimeseries('./data/ecc_timeseries.csv'),
      ]);
      if (cancelled) return;

      const engine = new AudioEngine();
      // 每个病理模式独立的背景 mp3 — 缺哪个该模式自动 fallback (只跑事件层)
      await engine.init({
        normal:   './aiva-normal.mp3',
        brody:    './aiva-brody.mp3',
        mh:       './aiva-mh.mp3',
        myotonia: './aiva-myotonia.mp3',
      }).catch(() => engine.init(''));
      if (cancelled) return;

      engineRef.current = engine;
      setEccData({ events, timeseries });
      setReady(true);
    })();
    return () => { cancelled = true; };
  }, []);

  // 4) mode / intensity 变 → 重调度事件 + 切换 effects
  useEffect(() => {
    if (!ready || !eccData || !engineRef.current) return;
    engineRef.current.scheduleEvents(eccData.events, mode, intensity);
    engineRef.current.applyMode(mode);
  }, [ready, eccData, mode, intensity]);

  useEffect(() => {
    if (!selectedKey) return undefined;
    const isMobile = window.matchMedia('(max-width: 720px)').matches;
    const id = window.setTimeout(() => setSelectedKey(null), isMobile ? 10000 : 6000);
    return () => window.clearTimeout(id);
  }, [selectedKey]);

  // 数据 + 引擎就绪后, 决定是否展示导览横幅
  useEffect(() => {
    if (!ready) return;
    if (!hasSeenTour()) setShowBanner(true);
  }, [ready]);

  // 导览运行时: 按 transport.seconds 联动 hoveredKey + 检测结束
  useEffect(() => {
    if (!tourActive) return;
    const id = window.setInterval(() => {
      const t = Tone.getTransport().seconds;
      const item = TOUR_SCRIPT.find((c) => t >= c.from && t < c.to);
      if (item) setHoveredKey(item.highlight);
      // 60 秒结束: 退出导览, 显示自由探索 toast
      if (t >= 59.8) {
        endTour();
      }
    }, 80);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourActive]);

  // 5) 时间游标: 50ms 一刷新, 同时喂当前 Ca / 张力 / xb_freq 给 AudioEngine
  //    (driver 全套生理变量 → 驱动 caFilter / ostinatoDensity / climaxState 等)
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      const t = Tone.getTransport().seconds;
      setTime(t);

      if (eccData && engineRef.current) {
        const ts = eccData.timeseries;
        const len = ts[`tension_${mode}`]?.length || 1;
        const idx = Math.max(0, Math.min(Math.floor(t * 200), len - 1));
        const tension = ts[`tension_${mode}`]?.[idx] || 0;
        const ca      = ts[`Ca_${mode}`]?.[idx]      || 0;
        const xbFreq  = ts[`xb_${mode}`]?.[idx]      || 0;
        engineRef.current.updatePhysiology({ ca, tension, xbFreq, time: t });
      }
    }, 50);
    return () => clearInterval(id);
  }, [playing, eccData, mode]);

  // 6) 播放/暂停切换
  const handlePlay = async () => {
    if (!ready) return;
    if (playing) {
      engineRef.current.pause();
      setPlaying(false);
    } else {
      await Tone.start();   // 浏览器要求用户手势后才能 unlock AudioContext
      engineRef.current.play();
      setPlaying(true);
    }
  };

  // 7) 时间轴跳转
  const handleSeek = (newTime) => {
    if (!ready || !engineRef.current) return;
    engineRef.current.seek(newTime);
    setTime(newTime);  // 立即更新 UI 游标 (不等下一个 50ms tick)
  };

  const handleElementClick = (key) => {
    setSelectedKey(key);
  };

  // 启动导览: 锁 normal 模式, 重置时间, 强制播放
  const startTour = async () => {
    if (!ready) return;
    markTourSeen();
    setShowBanner(false);
    setMode('normal');
    setSelectedKey(null);
    if (engineRef.current) {
      await Tone.start();
      engineRef.current.seek(0);
      engineRef.current.play();
    }
    setTime(0);
    setPlaying(true);
    setTourActive(true);
  };

  const skipTour = () => {
    markTourSeen();
    setShowBanner(false);
  };

  // 重新打开导览横幅
  const replayTour = () => {
    clearTourSeen();
    if (engineRef.current && playing) {
      engineRef.current.pause();
      setPlaying(false);
    }
    setTourActive(false);
    setShowBanner(true);
  };

  // 结束导览: 暂停 + 显示 "自由探索" toast
  const endTour = () => {
    if (engineRef.current) engineRef.current.pause();
    setPlaying(false);
    setTourActive(false);
    setHoveredKey(null);
    setFreeToast(true);
    window.setTimeout(() => setFreeToast(false), 3200);
  };

  return (
    <div className={`app-shell ${presentMode ? 'present-mode' : ''}`}>
      <LoadingScreen visible={!ready} />
      {presentMode && (
        <div className="present-hint">F / Esc · 返回节目册</div>
      )}
      <header className="app-header">
        <div className="dateline">2026 · 肌节交响曲 · Op. 1</div>
        <div className="header-right">
          <button type="button" className="header-action" onClick={replayTour} disabled={!ready}>
            ↻ 重播导览
          </button>
          <button type="button" className="header-action qr-trigger" onClick={() => setQrOpen(true)}>
            <span className="qr-trigger-glyph" aria-hidden="true">▦</span>
            扫码体验
          </button>
          <span className="key-hint">F · 演示模式</span>
        </div>
      </header>

      <main className="app-layout">
        <motion.aside
          className="program-rail"
          initial="hiddenLeft"
          animate={ready ? 'show' : 'hiddenLeft'}
          variants={settle}
          custom={0}
        >
          <div className="rail-title">
            <div className="rail-kicker">Virtual Stage Programme</div>
            <h1>肌节交响曲</h1>
          </div>

          <AnimatePresence mode="wait">
            <motion.section
              key={mode}
              className="movement-note"
              initial={{ opacity: 0, clipPath: 'inset(0 100% 0 0)' }}
              animate={{
                opacity: 1,
                clipPath: 'inset(0 0% 0 0)',
                transition: { delay: 1.84, duration: 0.52, ease: [0.22, 0.61, 0.36, 1] },
              }}
              exit={{ opacity: 0, transition: { duration: 0.24 } }}
            >
              {playing && (
                <span className="movement-note-now">正在演奏</span>
              )}
              <div className="movement-note-label">{modeLabels[mode].zh}</div>
              <h2>{PROGRAMME_NOTES[mode].title}</h2>
              <p>{PROGRAMME_NOTES[mode].zh}</p>
            </motion.section>
          </AnimatePresence>

          <Controls
            ready={ready}
            playing={playing}
            mode={mode}
            intensity={intensity}
            onPlay={handlePlay}
            onModeChange={setMode}
            onIntensityChange={setIntensity}
          />
        </motion.aside>

        <section className="stage-column">
          <div className="stage-frame">
            <div className="scene-canvas">
              <Canvas
                shadows
                dpr={[1, 1.6]}
                camera={{ position: [0, 0.85, 7.2], fov: 38 }}
                gl={{ antialias: true, toneMappingExposure: 1.05, powerPreference: 'high-performance' }}
                onContextMenu={(e) => e.preventDefault()}
              >
                <SarcomereScene
                  timeseries={eccData?.timeseries}
                  mode={mode}
                  selectedKey={selectedKey}
                  hoveredKey={hoveredKey}
                  onElementClick={handleElementClick}
                  onElementHover={setHoveredKey}
                />
              </Canvas>
              <AnimatePresence>
                <motion.div
                  key={mode}
                  className={`stage-retune mode-${mode}`}
                  initial={{ opacity: 0.34 }}
                  animate={{ opacity: [0.34, 0.24, 0], transition: { duration: 1.84, times: [0, 0.62, 1], ease: [0.22, 0.61, 0.36, 1] } }}
                  exit={{ opacity: 0, transition: { duration: 0.2 } }}
                />
              </AnimatePresence>
              <CaptionOverlay mode={mode} time={time} visible={playing && !tourActive} />
              <TourCaptionOverlay time={time} visible={tourActive} />
              <InfoCard selectedKey={selectedKey} onClose={() => setSelectedKey(null)} />
              {tourActive && (
                <div className="tour-indicator">导览中 · {Math.floor(time)} / 60s</div>
              )}
              <AnimatePresence>
                {freeToast && (
                  <motion.div
                    className="free-toast"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.4, ease: [0.22, 0.61, 0.36, 1] }}
                  >
                    <div className="free-toast-cn">自由探索</div>
                    <div className="free-toast-en">FREE EXPLORATION</div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          <div className="stage-subhead">
            <span className="stage-subhead-zh">用四个声部，演奏一次完整的肌肉收缩</span>
            <span className="stage-clock">
              <span className="stage-clock-movement">第 {NUMERAL_BY_MODE[mode]} 乐章</span>
              <span className="stage-clock-divider">·</span>
              <span className="stage-clock-time">{formatClock(time)} / {formatClock(TOTAL_SECONDS)}</span>
            </span>
          </div>

          <motion.div
            className="score-seat"
            initial="hiddenBottom"
            animate={ready ? 'show' : 'hiddenBottom'}
            variants={settle}
            custom={0.16}
          >
            <TimelineDisplay
              timeseries={eccData?.timeseries}
              mode={mode}
              time={time}
              onSeek={handleSeek}
            />
          </motion.div>
        </section>

        <motion.div
          className="sidebar-motion"
          initial="hiddenRight"
          animate={ready ? 'show' : 'hiddenRight'}
          variants={settle}
          custom={0.08}
        >
          <CastLegendSidebar
            selectedKey={selectedKey}
            hoveredKey={hoveredKey}
            onHover={setHoveredKey}
            onClick={handleElementClick}
          />
        </motion.div>
      </main>

      <QuickTourBanner visible={showBanner} onStart={startTour} onSkip={skipTour} />
      <QRCodeOverlay visible={qrOpen} onClose={() => setQrOpen(false)} />
    </div>
  );
}
