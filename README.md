# 2027 届校招全云端监控与每日网页看板

完全不依赖本地电脑开机的全云端招聘监控系统：**GitHub Actions 每天北京时间 08:00 与 20:00 自动在云端抓取、去重、分级打分，并自动发布为静态网页看板**，手机或电脑打开固定网址即可查看。

## 为什么这套系统能解决“搜寻窄、投递少”？

1. **多官方源并行抓取（零外部依赖，纯 Node.js 原生运行）**：
   - **国聘网校园招聘官方 API**（央企、省市国企、科研院所、事业单位）
   - **教育部 24365 国家大学生就业服务平台**（全国高校校招岗位）
   - **国务院国资委官网央企招聘专栏**
   - **全网官方公告定向检索（RSS）**（覆盖水利人事招聘、储能/矿业/勘察设计院/地勘单位等最新动态）
2. **宽口径三层分池（不再静默藏岗）**：
   - **A 池（核心主攻）**：高专业匹配（岩土/地下/隧道/水文/地下水/储能/矿山/边坡/勘察设计/数值模拟）且未硬卡 CET-6
   - **B 池（扩面增量）**：全国主要城市省市设计院、地勘、能源业主、水务城投、工程咨询与技术管理岗
   - **C 池（冲刺/需核验）**：高匹配但标注 CET-6 或集团总公告，打标签展示，交由本人决定是否线下/内推冲刺
3. **内置投递台账与 7 天停滞提醒**：
   - 已迁入历史 7 家投递记录，支持网页端一键将新岗位加入投递台账、修改状态与导出 CSV 备份。

---

## 3 分钟免费上线到云端（完全脱离本地电脑）

> **隐私提示**：本仓库**不含任何简历原文、成绩单、身份证或手机号**，仅包含脱敏关键词配置与公开招聘信息。

### 第 1 步：新建一个 GitHub 仓库并推送本目录
1. 登录 [GitHub](https://github.com)（若无账号免费注册一个），右上角点 `+` → **New repository**，仓库名例如 `job-monitor-2027`（免费版 GitHub Pages 选 **Public**；如果你有 Cloudflare Pages/Vercel 账号也可选 Private）。
2. 在本机 PowerShell 中进入本目录并推送：
   ```powershell
   cd D:\wenjian\work\cloud-job-monitor
   git init -b main
   git add .
   git commit -m "init: 2027 cloud job monitor"
   git remote add origin https://github.com/<你的GitHub用户名>/job-monitor-2027.git
   git push -u origin main
   ```

### 第 2 步：开启 GitHub Pages（仅需 2 次点击）
1. 进入 GitHub 仓库页面 → **Settings** → 左侧 **Pages**；
2. 在 **Build and deployment → Source** 下拉框选择 **GitHub Actions**。

### 第 3 步：验证云端定时运行
1. 点击仓库顶部 **Actions** → 左侧选择 **2027校招全云端每日监控与网页发布** → 点右侧 **Run workflow** 手动触发一次；
2. 等待约 30–60 秒跑完后，页面里会直接给出你的专属看板网址：
   `https://<你的GitHub用户名>.github.io/job-monitor-2027/`
3. 把这个网址收藏到手机和电脑浏览器！**此后即使你的电脑彻底关机，云端每天早 8 点和晚 8 点也会自动更新这个网页。**

### （可选）接入微信/飞书推送提醒
在 GitHub 仓库 **Settings → Secrets and variables → Actions** 中新增：
- `FEISHU_WEBHOOK`（飞书群自定义机器人 Webhook）或 `WECOM_WEBHOOK`（企业微信群机器人 Webhook）
- `DASHBOARD_URL`（填你的 GitHub Pages 网址）

配置后，每天云端发现新岗位时，除了更新网页，还会自动发一条日报摘要到你的手机。
