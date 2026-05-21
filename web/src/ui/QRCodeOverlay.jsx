import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

const SITE_URL = 'https://bulbel-magnolia.github.io/sarcomere-symphony/';

export default function QRCodeOverlay({ visible, onClose }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!visible) return undefined;
    const handler = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [visible, onClose]);

  useEffect(() => {
    if (!copied) return undefined;
    const id = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(id);
  }, [copied]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(SITE_URL);
      setCopied(true);
    } catch {
      // fallback: 选中文本
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('.qr-url-text'));
      sel.removeAllRanges();
      sel.addRange(range);
    }
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="qr-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.32, ease: [0.22, 0.61, 0.36, 1] }}
          onClick={onClose}
        >
          <motion.div
            className="qr-card"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.42, ease: [0.22, 0.61, 0.36, 1] }}
          >
            <button
              type="button"
              className="qr-close"
              onClick={onClose}
              aria-label="关闭"
            >
              ×
            </button>

            <div className="qr-kicker">ENCORE · MOBILE</div>
            <h2 className="qr-title">扫码上台</h2>
            <p className="qr-sub">
              用手机摄像头扫码,在自己手机上听一遍肌肉的 60 秒交响。
            </p>

            <div className="qr-frame">
              <img
                src={`${import.meta.env.BASE_URL}qrcode.png`}
                alt="二维码 — 扫码访问 Sarcomere Symphony"
                className="qr-image"
              />
            </div>

            <div className="qr-url-row">
              <span className="qr-url-text">{SITE_URL}</span>
              <button
                type="button"
                className="qr-url-copy"
                onClick={handleCopy}
              >
                {copied ? '已复制' : '复制'}
              </button>
            </div>

            <div className="qr-hint">ESC · 点击空白处关闭</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
