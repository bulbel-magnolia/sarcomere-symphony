# 部署到 GitHub Pages · Day 15 操作手册

> 目标: 把作品上线到一个公开 URL, 同学扫二维码就能在自己手机/电脑打开
> 时长: 15-25 分钟 (含 GitHub 账号准备)

---

## 准备前置

1. GitHub 账号 (已有的话跳过)
2. Git 装好 (Windows 11 默认装 git for windows)
3. 项目根目录在 `F:\...\sarcomere-symphony\`

## 步骤 1: 初始化 git 仓库

```bash
cd "F:/生理解剖学实验/人体解剖生理学理论课大作业/sarcomere-symphony"
git init
git add .
git commit -m "initial commit: sarcomere symphony"
```

## 步骤 2: 在 GitHub 建一个空仓库

打开 https://github.com/new

- Repository name: `sarcomere-symphony`
- Public (必须 public, GitHub Pages 免费档要求)
- **不要**勾选 "Add a README" / ".gitignore" / "license" (本地已有)
- 点 Create repository

## 步骤 3: 推送代码

把下面 `<your-username>` 换成你的 GitHub 用户名:

```bash
git remote add origin https://github.com/<your-username>/sarcomere-symphony.git
git branch -M main
git push -u origin main
```

## 步骤 4: 启用 GitHub Pages

1. 仓库主页 → Settings → Pages (左侧菜单)
2. **Source**: 选 `GitHub Actions` (不要选 Branch)
3. 保存

## 步骤 5: 等部署跑完

1. 仓库主页 → Actions 标签
2. 看到 `Deploy to GitHub Pages` 在跑, 点进去等绿勾
3. 第一次部署约 2-3 分钟

## 步骤 6: 拿 URL

部署成功后, 在 Settings → Pages 顶部会显示:
```
Your site is live at https://<your-username>.github.io/sarcomere-symphony/
```

复制这个 URL.

## 步骤 7: 生成二维码

任何在线二维码生成器都行, 推荐:
- https://cli.im/ (国内)
- https://www.qr-code-generator.com/

把 URL 粘进去, 下载 PNG. 放到 `docs/qrcode.png`.

## 步骤 8: 后续更新

每次改代码后:

```bash
git add .
git commit -m "update: <短描述>"
git push
```

GitHub Actions 会自动重新部署.

---

## 注意事项

### 1. AIVA mp3 大小

GitHub Pages 单文件限制 100 MB. AIVA 60 秒 mp3 大约 2-5 MB, 没问题.

### 2. CSV 文件

`ecc_timeseries.csv` 1.4 MB, 走 GitHub Pages CDN 加载约 1-2 秒, 配合 LoadingScreen 不会突兀.

### 3. 自定义域名(可选,Day 16 有空再做)

如果你有域名, 在 Settings → Pages → Custom domain 填上即可. 如果没有, `<username>.github.io/sarcomere-symphony/` 已经够专业.

### 4. 国内访问问题

GitHub Pages 国内访问有时不稳. 现场展示**必须**带录屏 mp4 备份:
```bash
# Windows 11 自带录屏快捷键
Win + Alt + R    # 开始录屏
Win + Alt + R    # 结束 (再按一次)
```
录屏文件默认在 `C:\Users\zby\Videos\Captures\`.

### 5. 现场展示

最稳的方案 (排序由稳到不稳):
1. 教室电脑装 Chrome → 直接开本地 dist (U 盘拷)
2. 你自己电脑 → npm run dev
3. GitHub Pages → 投影你手机/电脑浏览器
4. 录屏 mp4 → 应急

---

## 同学传播

部署成功后, 在朋友圈/班级群发一条:

> 🎵 我把肌节的滑行学说和兴奋-收缩偶联做成了一段 60 秒的"分子音乐"
> 直接打开:[URL]
> 4 种生理状态可切, 拖滑块改剧烈程度
> 协和医班 2024 ECC 大作业 / Sarcomere Symphony

如果 URL 形式好看, 可以贴一张作品截图当配图.
