import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * 首次访问入场横幅: 引导同学一键启动 60 秒自动导览
 * localStorage 'sarcomere-tour-seen' 记录是否看过
 */

const STORAGE_KEY = 'sarcomere-tour-seen';

export function hasSeenTour() {
  try { return localStorage.getItem(STORAGE_KEY) === '1'; }
  catch (e) { return false; }
}
export function markTourSeen() {
  try { localStorage.setItem(STORAGE_KEY, '1'); } catch (e) {}
}
export function clearTourSeen() {
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
}

export default function QuickTourBanner({ visible, onStart, onSkip }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="tour-banner-scrim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.32 }}
        >
          <motion.div
            className="tour-banner"
            initial={{ scale: 0.94, opacity: 0, y: 8 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0, y: -4 }}
            transition={{ duration: 0.42, ease: [0.22, 0.61, 0.36, 1] }}
          >
            <div className="tour-banner-marker">〔 60 秒导览 〕</div>
            <h2 className="tour-banner-title">用音乐听肌节如何收缩</h2>
            <p className="tour-banner-desc">
              自动播放 · 60 秒看完一次完整收缩
            </p>
            <div className="tour-banner-actions">
              <button type="button" className="tour-banner-primary" onClick={onStart}>
                ▶ 开始导览
              </button>
              <button type="button" className="tour-banner-skip" onClick={onSkip}>
                跳过 · 自由探索
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
