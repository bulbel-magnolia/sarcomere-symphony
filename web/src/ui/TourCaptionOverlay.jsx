import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * 导览模式下的 60 秒大字幕脚本
 * 每条 highlight 字段会驱动 setHoveredKey, 让对应 3D 元素 + Cast 条目同步发光
 *
 * highlight key 必须与 SarcomereScene 中 onElementClick / onElementHover 的 key 一致:
 *   actin / myosin / troponin / tropomyosin / sr / ttubule / calcium / sarcomere
 */
export const TOUR_SCRIPT = [
  { from: 0,   to: 5,   text: '走进一个肌节',           highlight: null },
  { from: 5,   to: 10,  text: '电信号传到肌膜',         highlight: 'ttubule' },
  { from: 10,  to: 15,  text: '送入肌纤维深处',         highlight: 'ttubule' },
  { from: 15,  to: 20,  text: '从储库释放 Ca²⁺',        highlight: 'sr_ttubule' },
  { from: 20,  to: 26,  text: 'Ca²⁺ 打开收缩的开关',    highlight: 'troponin' },
  { from: 26,  to: 32,  text: '挡在轨道上的让位',       highlight: 'tropomyosin' },
  { from: 32,  to: 40,  text: '横桥反复抓拉',           highlight: 'myosin' },
  { from: 40,  to: 48,  text: '肌丝被拉向中央',         highlight: 'actin' },
  { from: 48,  to: 55,  text: 'Ca²⁺ 回收，张力松开',    highlight: 'sr_ttubule' },
  { from: 55,  to: 60,  text: '完成一次收缩',           highlight: null },
];

export default function TourCaptionOverlay({ time, visible }) {
  const current = useMemo(() => {
    if (!visible) return null;
    return TOUR_SCRIPT.find((c) => time >= c.from && time < c.to) || null;
  }, [time, visible]);

  return (
    <AnimatePresence mode="wait">
      {current && (
        <motion.div
          key={`tour-${current.from}`}
          className="tour-caption"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.46, ease: [0.22, 0.61, 0.36, 1] }}
        >
          <div className="tour-caption-text">{current.text}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
