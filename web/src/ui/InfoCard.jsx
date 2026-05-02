import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export const elementInfo = {
  actin: {
    name: '肌动蛋白',
    role: '等待肌球蛋白拉动的细丝。',
    sound: '贯穿全曲的拨弦底层',
  },
  myosin: {
    name: '肌球蛋白',
    role: '反复抓住、拉动、松开。',
    sound: '弓弦的推与拉',
  },
  troponin: {
    name: '肌钙蛋白',
    role: '感知 Ca²⁺，让结合位点露出。',
    sound: '和弦由暗转亮的瞬间',
  },
  tropomyosin: {
    name: '原肌球蛋白',
    role: '平时遮住轨道，信号到来时移开。',
    sound: '声音被打开又被关上',
  },
  sr_ttubule: {
    name: '三联体 · T 管 + 肌浆网',
    role: '把电信号送进深处，再让 Ca²⁺ 从储库释放出来。',
    sound: '颗粒感 cue + 低频呼吸',
  },
  calcium: {
    name: 'Ca²⁺ 钙离子',
    role: '它出现时，收缩的开关被打开。',
    sound: '一记短促的金属铃',
  },
  sarcomere: {
    name: '肌节',
    role: '所有声部在这里合成一次收缩。',
    sound: '合奏的合点',
  },
};

export default function InfoCard({ selectedKey, onClose }) {
  const cardRef = useRef(null);
  const info = selectedKey ? elementInfo[selectedKey] : null;

  useEffect(() => {
    if (!info) return undefined;
    const handlePointerDown = (event) => {
      if (cardRef.current?.contains(event.target)) return;
      onClose();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [info, onClose]);

  return (
    <AnimatePresence>
      {info && (
        <motion.aside
          ref={cardRef}
          className="element-info-card"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.22, ease: [0.22, 0.61, 0.36, 1] }}
        >
          <button className="info-card-close" type="button" onClick={onClose} aria-label="关闭">
            ×
          </button>
          <h2>{info.name}</h2>
          <p>{info.role}</p>
          <p className="info-card-sound">{info.sound}</p>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
