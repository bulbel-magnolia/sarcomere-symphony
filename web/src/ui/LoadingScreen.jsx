import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const COVER_MIN_MS = 1600;
const easeOut = [0.22, 0.61, 0.36, 1];

export default function LoadingScreen({ visible }) {
  const [minimumElapsed, setMinimumElapsed] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setMinimumElapsed(true), COVER_MIN_MS);
    return () => window.clearTimeout(id);
  }, []);

  const shouldShow = visible || !minimumElapsed;

  return (
    <AnimatePresence>
      {shouldShow && (
        <motion.div
          className="loading-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{
            opacity: 0,
            y: -18,
            rotateX: 3,
            transition: { duration: 0.9, ease: easeOut },
          }}
          style={{ transformPerspective: 1200, transformOrigin: '50% 20%' }}
        >
          <motion.section
            className="program-cover"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.7, ease: easeOut } }}
          >
            <div className="cover-title-block">
              <h1 className="cover-title-cn">肌节交响曲</h1>
              <div className="cover-title-en">Sarcomere Symphony</div>
            </div>

            <div className="cover-rule" />

            <div className="cover-opus">
              <span>Op. 1</span>
              <span>for actin, myosin, calcium, and four pathological voices</span>
            </div>

            <div className="cover-tagline">
              <span>把一次肌肉收缩，翻成一段音乐</span>
            </div>

            <div className="cover-loading">
              <div className="tuning-dots" aria-hidden="true">
                {Array.from({ length: 5 }).map((_, i) => (
                  <span key={i} style={{ animationDelay: `${i * 220}ms` }} />
                ))}
              </div>
              <div className="loading-status">正在调音 · TUNING ENSEMBLE</div>
            </div>

            <div className="cover-bottom">
              <div className="cover-rule" />
              <div className="cover-caption">2026 · VIRTUAL STAGE</div>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
