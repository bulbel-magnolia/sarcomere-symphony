import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 部署到 GitHub Pages: https://bulbel-magnolia.github.io/sarcomere-symphony/
// 本地 npm run dev / npm run preview 都不受 base 影响 (Vite 自动处理)
// 开 host: true 让局域网手机也能扫码访问
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, host: true },
  base: '/sarcomere-symphony/',
});
