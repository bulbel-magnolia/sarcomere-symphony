# 提交邮件模板 · Day 17 用

> 截止 2026-05-17 24:00 前发出. 替换 `<...>` 占位符再发送.

---

**To**: qixiaoyue@bit.edu.cn
**Subject**: [创新大作业] 肌肉的滑行学说和兴奋-收缩偶联机制 — 赵博研
**Attachments**:
- `sarcomere-symphony.mp4`(60 秒录屏 fallback,~10 MB)
- `sarcomere-symphony.zip`(源代码完整压缩,~5 MB)

---

## 邮件正文

亓老师您好,

附上《人体解剖生理学》理论课创新大作业 — 题目 4(肌肉的滑行学说和兴奋-收缩偶联机制)。

**作品标题**:肌节交响曲 / Sarcomere Symphony
**作品形式**:数据驱动的分子声音化(Sonification) + 同步 3D 可视化 + 病理状态交互切换

**主要交付**:
1. **在线访问**(推荐,同学也可直接打开):
   https://<your-github-username>.github.io/sarcomere-symphony/
2. **备用录屏**:见附件 `sarcomere-symphony.mp4`(60 秒 + 4 种病理切换演示)
3. **源代码**:见附件 `sarcomere-symphony.zip`(包含 README、PLAN、FLOW 文档,部署指引,代码注释完整)

**特别说明**:
作品采用 Sonification(生物数据声音化)技术路线 — 用 Python 跑简化 Huxley 1957 横桥模型,
计算出 60 秒 ECC 时序数据;在浏览器内用 Tone.js 实时合成事件音色,Three.js(react-three-fiber)
同步驱动 3D 肌节可视化。**所听见的每一个声音都对应一个真实的生理事件**,而不是配乐式的 BGM。

四种生理状态(正常 / Brody 病 / 恶性高热 / 肌强直)各有独立音乐人格,演示了 SERCA 缺陷、
RyR1 突变、Cl⁻ 通道病等情况下的分子机制差异 — 听者可以从音乐变化直觉感受到病理点位。

方法论参考(详见网页内嵌引用):
- Huxley AF. *Prog Biophys Biophys Chem* 1957;7:255-318
- Bers DM. *Nature* 2002;415:198-205
- Buehler MJ. *ACS Nano* 2019;13(7):7471-7482
- Braun et al. *Biotechnol Bioeng* 2024
- The Sound of Science. *EMBO Reports* 2024;25:e44319

**现场展示流程**(约 3 分钟):
1. 播放 60 秒分子音乐 + 同步可视化(正常状态,~1 分钟)
2. 切换 4 种病理模式各听 ~15 秒(~1 分钟)
3. 简要技术说明 + 邀请同学扫码(~1 分钟)

代码以 MIT 协议开源,鼓励作为"共享电子资源"传播给其他同学复用学习。

如有任何问题,请随时联系。期待最后一次课的展示交流。

谨上

**赵博研**
协和医班 2024 / 北京理工大学
学号:<填入学号>
邮箱:melanee_capric328@mail.com
日期:2026-05-17

---

## 提交前自检清单

发送前逐项打勾:

- [ ] 邮件正文里 GitHub Pages URL 已替换成你的真实 URL
- [ ] 学号已填入(如必要)
- [ ] mp4 录屏已生成且能播放(教室设备模拟测试通过)
- [ ] zip 源代码包不超过 25 MB(高校邮箱常见上限)
- [ ] zip 里包含 README、PLAN、FLOW、presentation-notes、deploy-guide
- [ ] zip 里**不**包含 node_modules / .git(用 .gitignore 过滤)
- [ ] 在线 URL 在你电脑、手机、教室浏览器都验证过能开
- [ ] AIVA mp3 已经放到 `web/public/aiva-base.mp3` 并部署成功
- [ ] 已经把作品发到班级群一遍,几个同学反馈"能开能听"
- [ ] 截止日期 24:00 前发送,不要拖到 23:59

## zip 打包命令

```bash
cd "F:/生理解剖学实验/人体解剖生理学理论课大作业"
# Git Bash 上用 7z (Windows 自带 PowerShell 也行)
# 排除 node_modules, .git, dist
7z a -tzip sarcomere-symphony.zip sarcomere-symphony \
  -x'!*/node_modules/*' \
  -x'!*/.git/*' \
  -x'!*/dist/*' \
  -x'!*/.vite/*'
```

或在资源管理器里:
1. 复制 sarcomere-symphony 文件夹
2. 进副本删除 node_modules / .git / web/dist
3. 右键 → 发送到 → 压缩 (zipped)

## 备用 — 邮件被退回时

bit.edu.cn 学院邮箱有时拦截大附件。备用方案:
1. 用网盘(百度网盘/阿里云盘)分享 zip 链接
2. 邮件正文写"附件链接:..."
3. mp4 直接挂在网页上(`docs/recording.mp4`)用 URL 引用
