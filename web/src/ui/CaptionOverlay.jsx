import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * 字幕系统 — Day 14 录屏时尤其关键, 让 mp4 自带 60 秒讲解
 * 现场展示也有用:观众看到字幕就知道当前阶段
 *
 * 字幕按 [from, to) 时间区间显示, 每种模式有自己的脚本
 * mode 切换时字幕会跟着切
 */

const SCRIPTS = {
  normal: [
    { from: 0,  to: 5,  zh: '静息',             en: 'Resting' },
    { from: 5,  to: 15, zh: '一次完整的收缩',   en: 'Single twitch' },
    { from: 15, to: 30, zh: '信号开始叠加',     en: 'Summation' },
    { from: 30, to: 45, zh: '张力锁定平台',     en: 'Tetanus' },
    { from: 45, to: 60, zh: '缓缓松开',         en: 'Relaxation' },
  ],
  brody: [
    { from: 0,  to: 5,  zh: '回收 Ca²⁺ 的泵慢了',     en: 'Brody disease' },
    { from: 5,  to: 15, zh: '收紧之后,放松迟来',     en: 'Twitch · slow release' },
    { from: 15, to: 30, zh: 'Ca²⁺ 退散得越来越慢',   en: 'Ca²⁺ retention' },
    { from: 30, to: 45, zh: '想松开,却来不及',       en: 'Impaired relaxation' },
    { from: 45, to: 60, zh: '尾音被一直拖着',         en: 'Slow reuptake' },
  ],
  mh: [
    { from: 0,  to: 5,  zh: '信号关不上',             en: 'Malignant Hyperthermia' },
    { from: 5,  to: 15, zh: 'Ca²⁺ 不断涌出',         en: 'Massive Ca²⁺ release' },
    { from: 15, to: 30, zh: '张力一层叠一层',         en: 'Runaway calcium' },
    { from: 30, to: 45, zh: '系统持续过热',           en: 'Tetanus · heat generation' },
    { from: 45, to: 60, zh: '危险还在持续',           en: 'Sustained crisis' },
  ],
  myotonia: [
    { from: 0,  to: 5,  zh: '电信号停不下',           en: 'Myotonia' },
    { from: 5,  to: 15, zh: '一次又一次被触发',       en: 'AP firing won\'t stop' },
    { from: 15, to: 30, zh: '锁在收缩里',             en: 'Sustained contraction' },
    { from: 30, to: 45, zh: '想松开,却被拉回',       en: 'Cannot relax' },
    { from: 45, to: 60, zh: '困在同一步上',           en: 'Locked in contraction' },
  ],
};

export default function CaptionOverlay({ mode, time, visible = true }) {
  if (!visible) return null;
  const script = SCRIPTS[mode] || SCRIPTS.normal;
  const current = script.find((c) => time >= c.from && time < c.to);

  return (
    <div className="caption-overlay">
      <AnimatePresence mode="wait">
        {current && (
          <motion.div
            key={`${mode}-${current.from}`}
            className="caption-content"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.35 }}
          >
            <div className="caption-zh">{current.zh}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
