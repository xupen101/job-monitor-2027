#!/usr/bin/env node
/**
 * 将 data/jobs.json、data/applications.json、data/run_log.json
 * 构建为可直接部署到 GitHub Pages / Cloudflare Pages / Vercel 的静态网页看板 (docs/)
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const DOCS_DIR = path.join(ROOT, "docs");

function readJsonSafe(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return fallback;
  }
}

const jobsData = readJsonSafe(path.join(DATA_DIR, "jobs.json"), {
  updatedAtBj: "",
  todayBj: new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10),
  stats: { total: 0, newToday: 0, tierA: 0, tierB: 0, tierC: 0, wuhanCount: 0, urgentCount: 0, noCet6HardCount: 0 },
  sources: [],
  jobs: [],
});
const applicationsData = readJsonSafe(path.join(DATA_DIR, "applications.json"), []);
const runLogData = readJsonSafe(path.join(DATA_DIR, "run_log.json"), []);
const profileData = readJsonSafe(path.join(ROOT, "config", "profile.json"), {});

const payload = {
  generatedAtBj: jobsData.updatedAtBj,
  todayBj: jobsData.todayBj,
  profile: profileData.candidate_summary || {},
  stats: jobsData.stats,
  sources: jobsData.sources || [],
  jobs: jobsData.jobs || [],
  applications: applicationsData,
  runLogs: runLogData,
};

fs.mkdirSync(DOCS_DIR, { recursive: true });
fs.writeFileSync(path.join(DOCS_DIR, "data.json"), JSON.stringify(payload, null, 2), "utf-8");

// 同时将初始数据内嵌为 window.__INITIAL_DATA__，既支持 GitHub Pages 线上拉取，也支持双击本地 docs/index.html 离线预览！
const safeEmbeddedJson = JSON.stringify(payload).replace(/<\/script/gi, "<\\/script");

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>2027届校招云端监控看板</title>
  <style>
    :root {
      --bg: #f4f6fb;
      --surface: #ffffff;
      --surface-soft: #f8fafc;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #64748b;
      --primary: #1d4ed8;
      --primary-soft: #eff6ff;
      --tier-a: #047857;
      --tier-a-bg: #ecfdf5;
      --tier-b: #1d4ed8;
      --tier-b-bg: #eff6ff;
      --tier-c: #b45309;
      --tier-c-bg: #fffbeb;
      --danger: #dc2626;
      --danger-bg: #fef2f2;
      --radius: 12px;
      --shadow: 0 1px 3px rgba(15, 23, 42, 0.06), 0 4px 12px rgba(15, 23, 42, 0.04);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.55;
    }
    .container { max-width: 1220px; margin: 0 auto; padding: 20px 16px 60px; }
    header {
      background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%);
      color: #fff;
      border-radius: 16px;
      padding: 22px 24px;
      margin-bottom: 18px;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.16);
    }
    .header-top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 12px; }
    header h1 { margin: 0 0 6px; font-size: 22px; letter-spacing: 0.3px; }
    .subtitle { color: #cbd5e1; font-size: 13px; margin: 0; }
    .update-badge {
      background: rgba(255, 255, 255, 0.14);
      border: 1px solid rgba(255, 255, 255, 0.22);
      padding: 6px 12px;
      border-radius: 999px;
      font-size: 12px;
      white-space: nowrap;
    }
    .profile-pills { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
    .profile-pill {
      background: rgba(255, 255, 255, 0.12);
      color: #e2e8f0;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 12px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 12px;
      margin-bottom: 18px;
    }
    .kpi-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 14px 16px;
      box-shadow: var(--shadow);
    }
    .kpi-label { font-size: 12px; color: var(--muted); }
    .kpi-value { font-size: 26px; font-weight: 700; margin-top: 2px; }
    .kpi-sub { font-size: 11px; color: var(--muted); margin-top: 2px; }
    .tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    .tab-btn {
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      padding: 9px 16px;
      border-radius: 10px;
      cursor: pointer;
      font-size: 14px;
      font-weight: 600;
      transition: all 0.15s;
    }
    .tab-btn.active { background: var(--primary); color: #fff; border-color: var(--primary); }
    .panel { display: none; }
    .panel.active { display: block; }
    .filters {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 14px;
      margin-bottom: 14px;
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      box-shadow: var(--shadow);
    }
    .filters input[type="text"], .filters select {
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 7px 11px;
      font-size: 13px;
      background: #fff;
      color: var(--text);
    }
    .filters input[type="text"] { min-width: 210px; flex: 1; }
    .check-label { font-size: 13px; color: var(--text); display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
    .result-bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; font-size: 13px; color: var(--muted); flex-wrap: wrap; gap: 8px; }
    .job-list { display: grid; grid-template-columns: 1fr; gap: 12px; }
    .job-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 16px 18px;
      box-shadow: var(--shadow);
      transition: border-color 0.15s;
    }
    .job-card:hover { border-color: #93c5fd; }
    .job-card.applied { border-left: 4px solid var(--tier-a); }
    .job-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
    .job-title-wrap { flex: 1; min-width: 240px; }
    .job-company { font-size: 13px; color: var(--muted); font-weight: 600; }
    .job-role { font-size: 17px; font-weight: 700; margin: 2px 0 6px; color: var(--text); }
    .badges { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
    .badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
    }
    .badge-a { background: var(--tier-a-bg); color: var(--tier-a); }
    .badge-b { background: var(--tier-b-bg); color: var(--tier-b); }
    .badge-c { background: var(--tier-c-bg); color: var(--tier-c); }
    .badge-new { background: #fef3c7; color: #92400e; }
    .badge-urgent { background: var(--danger-bg); color: var(--danger); }
    .badge-risk { background: var(--danger-bg); color: var(--danger); font-weight: 500; }
    .badge-soft { background: #f1f5f9; color: #334155; font-weight: 500; }
    .score-box {
      text-align: center;
      min-width: 64px;
      padding: 6px 10px;
      border-radius: 10px;
      background: var(--surface-soft);
      border: 1px solid var(--border);
    }
    .score-num { font-size: 20px; font-weight: 800; color: var(--primary); line-height: 1.1; }
    .score-lbl { font-size: 11px; color: var(--muted); }
    .job-meta { display: flex; flex-wrap: wrap; gap: 14px; font-size: 13px; color: #334155; margin-bottom: 8px; }
    .job-summary { font-size: 13px; color: #475569; margin: 6px 0 10px; }
    .job-reasons { font-size: 12px; color: #065f46; background: #f0fdf4; padding: 6px 10px; border-radius: 8px; margin-bottom: 8px; }
    .job-risks { font-size: 12px; color: #991b1b; background: #fef2f2; padding: 6px 10px; border-radius: 8px; margin-bottom: 8px; }
    .job-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 7px 13px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      text-decoration: none;
      cursor: pointer;
      border: 1px solid var(--border);
      background: #fff;
      color: var(--text);
    }
    .btn-primary { background: var(--primary); color: #fff; border-color: var(--primary); }
    .btn-success { background: var(--tier-a); color: #fff; border-color: var(--tier-a); }
    .btn-ghost { color: var(--muted); }
    .btn:hover { opacity: 0.92; }
    table { width: 100%; border-collapse: collapse; background: var(--surface); border-radius: var(--radius); overflow: hidden; box-shadow: var(--shadow); font-size: 13px; }
    th, td { padding: 11px 12px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: top; }
    th { background: #f8fafc; font-weight: 700; color: #334155; }
    .stale-tag { background: var(--danger-bg); color: var(--danger); padding: 2px 7px; border-radius: 6px; font-weight: 600; font-size: 12px; white-space: nowrap; }
    .ok-tag { background: var(--tier-a-bg); color: var(--tier-a); padding: 2px 7px; border-radius: 6px; font-weight: 600; font-size: 12px; }
    .table-wrap { overflow-x: auto; }
    .form-grid {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 14px;
      margin-bottom: 14px;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 8px;
    }
    .form-grid input, .form-grid select {
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 7px 10px;
      font-size: 13px;
    }
    .empty { text-align: center; padding: 40px 16px; color: var(--muted); background: var(--surface); border-radius: var(--radius); border: 1px dashed var(--border); }
    footer { text-align: center; font-size: 12px; color: var(--muted); margin-top: 28px; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div class="header-top">
        <div>
          <h1>2027 届校招全云端监控看板</h1>
          <p class="subtitle">云端每日自动抓取（GitHub Actions）· 宽口径全国覆盖 · 三层分池不藏岗 · 含投递停滞提醒</p>
        </div>
        <div class="update-badge" id="updatedAtBadge">最近云端更新：加载中...</div>
      </div>
      <div class="profile-pills" id="profilePills"></div>
    </header>

    <section class="kpi-grid" id="kpiGrid"></section>

    <div class="tabs">
      <button class="tab-btn active" data-tab="jobs">招聘岗位池</button>
      <button class="tab-btn" data-tab="apps">我的投递与停滞提醒</button>
      <button class="tab-btn" data-tab="portals">重点官网与线索直达</button>
      <button class="tab-btn" data-tab="logs">云端运行日志</button>
    </div>

    <!-- TAB 1: 岗位池 -->
    <section id="panel-jobs" class="panel active">
      <div class="filters">
        <input type="text" id="searchInput" placeholder="搜索公司、岗位、城市、关键词（如 储能 / 武汉 / 岩土）..." />
        <select id="tierFilter">
          <option value="ALL">全部层级 (A/B/C)</option>
          <option value="A">仅 A 池（核心主攻）</option>
          <option value="B">仅 B 池（扩面增量）</option>
          <option value="C">仅 C 池（冲刺/需核验）</option>
          <option value="AB">A + B 池（优先投递）</option>
          <option value="NEW">仅今日新增</option>
          <option value="FAV">仅已收藏</option>
        </select>
        <select id="regionFilter">
          <option value="ALL">全部地区（全国）</option>
          <option value="武汉">武汉</option>
          <option value="湖北(非武汉)">湖北(非武汉)</option>
          <option value="长三角">长三角</option>
          <option value="珠三角/华南">珠三角/华南</option>
          <option value="成渝/西南">成渝/西南</option>
          <option value="京津/华北">京津/华北</option>
          <option value="华中/西北">华中/西北</option>
          <option value="沿海/东北">沿海/东北</option>
          <option value="全国/多地">全国/多地</option>
        </select>
        <select id="trackFilter">
          <option value="ALL">全部赛道</option>
          <option value="岩土/地下/隧道">岩土/地下/隧道</option>
          <option value="储能/新能源">储能/新能源</option>
          <option value="水利/水文地质">水利/水文地质</option>
          <option value="矿山/地勘/地灾">矿山/地勘/地灾</option>
          <option value="仿真/监测/数字化">仿真/监测/数字化</option>
          <option value="工程咨询/技术管理">工程咨询/技术管理</option>
        </select>
        <select id="sourceFilter">
          <option value="ALL">全部来源</option>
          <option value="iguopin">国聘网（央国企）</option>
          <option value="ncss">国家24365平台</option>
          <option value="bysjy">云就业高校联盟</option>
          <option value="slrsks">水利部人事平台</option>
          <option value="sasac">国务院国资委</option>
        </select>
        <select id="jobKindFilter">
          <option value="ALL">全职 + 实习</option>
          <option value="FULLTIME">仅2027全职校招</option>
          <option value="INTERN">仅可转正实习</option>
        </select>
        <label class="check-label"><input type="checkbox" id="hideCet6" /> 隐藏CET-6硬要求</label>
        <label class="check-label"><input type="checkbox" id="hideIgnored" checked /> 隐藏已忽略</label>
      </div>
      <div class="result-bar">
        <span id="resultCount">正在加载岗位...</span>
        <span>提示：标记“已投递”会自动同步到「我的投递」页（保存在当前浏览器，支持导出备份）</span>
      </div>
      <div class="job-list" id="jobList"></div>
    </section>

    <!-- TAB 2: 我的投递 -->
    <section id="panel-apps" class="panel">
      <div class="form-grid">
        <input id="newAppCompany" placeholder="公司名称 *" />
        <input id="newAppRole" placeholder="投递岗位 *" />
        <input id="newAppCity" placeholder="城市（如 武汉）" />
        <select id="newAppStatus">
          <option value="已投递">已投递</option>
          <option value="笔试/测评">笔试/测评</option>
          <option value="面试中">面试中</option>
          <option value="Offer">Offer</option>
          <option value="已结束">已结束</option>
        </select>
        <input id="newAppTodo" placeholder="当前待办/备注" />
        <button class="btn btn-primary" id="addAppBtn">+ 新增投递记录</button>
        <button class="btn" id="exportAppsBtn">导出 CSV 备份</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>公司与岗位</th>
              <th>城市/性质</th>
              <th>当前状态</th>
              <th>投递/更新日期</th>
              <th>停滞/提醒</th>
              <th>当前待办与备注</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody id="appsTbody"></tbody>
        </table>
      </div>
    </section>

    <!-- TAB 3: 重点官网与线索直达 -->
    <section id="panel-portals" class="panel">
      <div class="job-card" style="margin-bottom:14px;">
        <div class="job-role" style="margin-bottom:6px;">为什么还要配合看这页？（补齐 20% 自动化爬虫盲区）</div>
        <div class="job-summary" style="margin:0;">
          云端爬虫已覆盖国聘网、国家24365、云就业高校联盟、水利部人事平台等 ~80% 公开校招；但<strong>本校宣讲会、央企独立网申系统、腾讯线索表、以及不卡六级/双非的 Boss 直聘直聊岗</strong>有登录墙或反爬。建议<strong>每周花 5 分钟</strong>按下方分组点一遍，做到零遗漏。
        </div>
      </div>
      <div class="job-list" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));">
        <div class="job-card">
          <div class="job-role">一、武汉核心设计院与科研院所</div>
          <div class="job-actions">
            <a class="btn" href="https://www.cjwsjy.com.cn/" target="_blank" rel="noopener">长江设计集团 ↗</a>
            <a class="btn" href="http://www.hubwpdi.com/" target="_blank" rel="noopener">湖北水院 ↗</a>
            <a class="btn" href="http://www.csepdi.ceec.net.cn/" target="_blank" rel="noopener">中南电力设计院 ↗</a>
            <a class="btn" href="https://www.crfsdi.com/" target="_blank" rel="noopener">中铁第四勘察设计院 ↗</a>
            <a class="btn" href="https://www.brdi.com.cn/" target="_blank" rel="noopener">中铁大桥院 ↗</a>
            <a class="btn" href="https://www.ccshcc.cn/" target="_blank" rel="noopener">中交二公院 ↗</a>
            <a class="btn" href="http://www.whrsm.cas.cn/" target="_blank" rel="noopener">中科院武汉岩土所 ↗</a>
            <a class="btn" href="http://www.crsri.cn/" target="_blank" rel="noopener">长江科学院 ↗</a>
            <a class="btn" href="https://dzj.hubei.gov.cn/" target="_blank" rel="noopener">湖北省地质局 ↗</a>
          </div>
        </div>
        <div class="job-card">
          <div class="job-role">二、能源、储能、矿业与央企总入口</div>
          <div class="job-actions">
            <a class="btn btn-primary" href="https://www.iguopin.com/" target="_blank" rel="noopener">国聘网总平台 ↗</a>
            <a class="btn" href="https://www.slrsks.cn/" target="_blank" rel="noopener">水利部人事招聘平台 ↗</a>
            <a class="btn" href="https://zhaopin.chnenergy.com.cn/" target="_blank" rel="noopener">国家能源集团 ↗</a>
            <a class="btn" href="https://www.powerchina.cn/" target="_blank" rel="noopener">中国电建 ↗</a>
            <a class="btn" href="https://www.ceec.net.cn/" target="_blank" rel="noopener">中国能建 ↗</a>
            <a class="btn" href="https://www.ctg.com.cn/" target="_blank" rel="noopener">中国三峡集团 ↗</a>
            <a class="btn" href="https://www.cgs.gov.cn/" target="_blank" rel="noopener">中国地质调查局 ↗</a>
            <a class="btn" href="https://www.zijinmining.com/" target="_blank" rel="noopener">紫金矿业 ↗</a>
          </div>
        </div>
        <div class="job-card">
          <div class="job-role">三、高校就业网、个人线索表与直聊渠道</div>
          <div class="job-actions">
            <a class="btn btn-primary" href="https://docs.qq.com/smartsheet/DZkdPVGtGb1ZvaG5R?tab=t00i2h" target="_blank" rel="noopener">你的腾讯校招线索表 ↗</a>
            <a class="btn" href="https://www.ncss.cn/student/jobs/index.html" target="_blank" rel="noopener">国家24365大学生就业网 ↗</a>
            <a class="btn" href="https://cug.91wllm.com/" target="_blank" rel="noopener">地大(武汉)就业网 ↗</a>
            <a class="btn" href="https://ncwu.bysjy.com.cn/" target="_blank" rel="noopener">云就业水利高校联盟 ↗</a>
            <a class="btn" href="https://www.zhipin.com/" target="_blank" rel="noopener">Boss直聘(民企/科技/咨询直聊) ↗</a>
            <a class="btn" href="https://www.shixiseng.com/" target="_blank" rel="noopener">实习僧(寒春季转正实习) ↗</a>
          </div>
        </div>
      </div>
    </section>

    <!-- TAB 4: 云端日志 -->
    <section id="panel-logs" class="panel">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>北京时间</th>
              <th>耗时</th>
              <th>原始抓取</th>
              <th>合格总数 (今日新增)</th>
              <th>A / B / C 池</th>
              <th>各数据源状态</th>
            </tr>
          </thead>
          <tbody id="logsTbody"></tbody>
        </table>
      </div>
    </section>

    <footer>
      本看板由云端 GitHub Actions 定时生成并自动发布，不依赖本地电脑开机。仅展示公开招聘信息与脱敏配置，不含个人敏感证件。
    </footer>
  </div>

  <script>
    window.__INITIAL_DATA__ = ${safeEmbeddedJson};
  </script>
  <script>
    const LS_STATE_KEY = "xph_job_board_state_v2";
    const LS_APPS_KEY = "xph_job_board_apps_v2";

    let DATA = window.__INITIAL_DATA__;
    let userState = loadJson(LS_STATE_KEY, { fav: {}, ignored: {}, applied: {} });
    let userApps = null;

    function loadJson(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch {
        return fallback;
      }
    }
    function saveJson(key, val) {
      try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
    }

    function esc(s) {
      return String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function daysDiff(fromDate, toDate) {
      if (!fromDate || !toDate) return null;
      const a = new Date(fromDate.slice(0, 10) + "T00:00:00Z");
      const b = new Date(toDate.slice(0, 10) + "T00:00:00Z");
      if (isNaN(a) || isNaN(b)) return null;
      return Math.round((b - a) / 86400000);
    }

    function initApps() {
      const saved = loadJson(LS_APPS_KEY, null);
      if (Array.isArray(saved) && saved.length > 0) {
        userApps = saved;
      } else {
        userApps = (DATA.applications || []).map((x) => ({ ...x }));
      }
    }

    function computeStaleCount() {
      const today = DATA.todayBj || new Date().toISOString().slice(0, 10);
      return userApps.filter((a) => {
        if (["Offer", "已录用", "已签约", "已结束", "已淘汰", "已拒绝", "放弃"].includes(a.status) || ["已拒绝", "已淘汰", "Offer"].includes(a.result)) {
          return false;
        }
        const d = daysDiff(a.lastUpdate || a.appliedDate, today);
        return d !== null && d >= 7;
      }).length;
    }

    function renderHeaderAndKpis() {
      document.getElementById("updatedAtBadge").textContent = "最近云端更新：" + (DATA.generatedAtBj || "未运行") + " (北京时间)";
      const p = DATA.profile || {};
      const pills = [
        p.graduation || "2027届硕士",
        "英语：" + (p.english || "CET-4"),
        "地域：全国主要城市（武汉优先）",
        "工具：FLAC3D / GMS / Ansys / Slide / ArcGIS / MATLAB",
      ];
      document.getElementById("profilePills").innerHTML = pills.map((t) => '<span class="profile-pill">' + esc(t) + "</span>").join("");

      const s = DATA.stats || {};
      const stale = computeStaleCount();
      const kpis = [
        { label: "今日新增岗位", value: s.newToday ?? 0, sub: "全量在招 " + (s.total ?? 0) + " 岗", color: "#1d4ed8" },
        { label: "A 池 · 核心主攻", value: s.tierA ?? 0, sub: "高专业匹配 & 无六级硬卡", color: "#047857" },
        { label: "B 池 · 扩面增量", value: s.tierB ?? 0, sub: "省市院/储能/咨询/泛工科", color: "#2563eb" },
        { label: "C 池 · 冲刺/公告", value: s.tierC ?? 0, sub: "含CET-6标注或集团总公告", color: "#b45309" },
        { label: "武汉本地岗位", value: s.wuhanCount ?? 0, sub: "3天内临近截止 " + (s.urgentCount ?? 0) + " 岗", color: "#0f172a" },
        { label: "投递停滞提醒", value: stale, sub: "累计台账 " + userApps.length + " 家（≥7天高亮）", color: stale > 0 ? "#dc2626" : "#047857" },
      ];
      document.getElementById("kpiGrid").innerHTML = kpis
        .map(
          (k) =>
            '<div class="kpi-card"><div class="kpi-label">' +
            esc(k.label) +
            '</div><div class="kpi-value" style="color:' +
            k.color +
            '">' +
            esc(k.value) +
            '</div><div class="kpi-sub">' +
            esc(k.sub) +
            "</div></div>"
        )
        .join("");
    }

    function renderJobs() {
      const q = document.getElementById("searchInput").value.trim().toLowerCase();
      const tier = document.getElementById("tierFilter").value;
      const region = document.getElementById("regionFilter").value;
      const track = document.getElementById("trackFilter").value;
      const src = document.getElementById("sourceFilter").value;
      const jobKind = document.getElementById("jobKindFilter").value;
      const hideCet6 = document.getElementById("hideCet6").checked;
      const hideIgnored = document.getElementById("hideIgnored").checked;

      const list = (DATA.jobs || []).filter((j) => {
        if (hideIgnored && userState.ignored[j.id]) return false;
        if (hideCet6 && j.englishRisk === "hard") return false;
        if (src !== "ALL" && j.sourceKey !== src) return false;
        if (jobKind === "FULLTIME" && j.isIntern) return false;
        if (jobKind === "INTERN" && !j.isIntern) return false;
        if (tier === "A" || tier === "B" || tier === "C") {
          if (j.tier !== tier) return false;
        } else if (tier === "AB") {
          if (j.tier !== "A" && j.tier !== "B") return false;
        } else if (tier === "NEW") {
          if (!j.isNewToday) return false;
        } else if (tier === "FAV") {
          if (!userState.fav[j.id]) return false;
        }
        if (region !== "ALL" && j.region !== region) return false;
        if (track !== "ALL" && j.track !== track) return false;
        if (q) {
          const hay = (j.company + " " + j.role + " " + j.city + " " + j.track + " " + j.orgType + " " + j.summary + " " + j.major).toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      document.getElementById("resultCount").textContent = "当前筛选命中 " + list.length + " 个岗位（总库 " + (DATA.jobs || []).length + " 个）";

      if (list.length === 0) {
        document.getElementById("jobList").innerHTML = '<div class="empty">当前筛选条件下暂无岗位，请放宽地区/层级筛选条件。</div>';
        return;
      }

      document.getElementById("jobList").innerHTML = list
        .map((j) => {
          const isFav = !!userState.fav[j.id];
          const isApplied = !!userState.applied[j.id];
          const tierClass = j.tier === "A" ? "badge-a" : j.tier === "B" ? "badge-b" : "badge-c";
          const tierText = j.tier === "A" ? "A池 · 核心主攻" : j.tier === "B" ? "B池 · 扩面可投" : "C池 · 冲刺/核验";
          const urgentBadge =
            j.daysLeft !== null && j.daysLeft >= 0 && j.daysLeft <= 3
              ? '<span class="badge badge-urgent">剩 ' + j.daysLeft + " 天截止</span>"
              : "";
          const newBadge = j.isNewToday ? '<span class="badge badge-new">今日新增</span>' : "";
          const cetBadge =
            j.englishRisk === "hard"
              ? '<span class="badge badge-risk">标注CET-6</span>'
              : j.englishRisk === "prefer"
              ? '<span class="badge badge-c">CET-6优先</span>'
              : '<span class="badge badge-a">CET-4友好</span>';

          return (
            '<article class="job-card ' +
            (isApplied ? "applied" : "") +
            '">' +
            '<div class="job-head">' +
            '<div class="job-title-wrap">' +
            '<div class="job-company">' +
            esc(j.company) +
            " · " +
            esc(j.orgType) +
            "</div>" +
            '<div class="job-role">' +
            esc(j.role) +
            "</div>" +
            '<div class="badges">' +
            '<span class="badge ' +
            tierClass +
            '">' +
            tierText +
            "</span>" +
            newBadge +
            urgentBadge +
            cetBadge +
            '<span class="badge badge-soft">' +
            esc(j.track) +
            "</span>" +
            '<span class="badge badge-soft">' +
            esc(j.source) +
            "</span>" +
            "</div></div>" +
            '<div class="score-box"><div class="score-num">' +
            esc(j.score) +
            '</div><div class="score-lbl">匹配分</div></div></div>' +
            '<div class="job-meta">' +
            "<span>📍 " +
            esc(j.city) +
            "</span>" +
            "<span>🎓 " +
            esc(j.education) +
            "</span>" +
            "<span>💰 " +
            esc(j.salary) +
            "</span>" +
            "<span>📅 发布/更新：" +
            esc(j.publishDate) +
            (j.deadline ? " ｜ 截止：" + esc(j.deadline) : "") +
            "</span></div>" +
            (j.reasons && j.reasons.length
              ? '<div class="job-reasons"><strong>匹配亮点：</strong>' + esc(j.reasons.join("；")) + "</div>"
              : "") +
            (j.risks && j.risks.length
              ? '<div class="job-risks"><strong>风险与核验提示：</strong>' + esc(j.risks.join("；")) + "</div>"
              : "") +
            (j.summary ? '<div class="job-summary">' + esc(j.summary) + "</div>" : "") +
            '<div class="job-actions">' +
            '<a class="btn btn-primary" href="' +
            esc(j.url) +
            '" target="_blank" rel="noopener noreferrer">直达官方公告/网申 ↗</a>' +
            '<button class="btn ' +
            (isApplied ? "btn-success" : "") +
            '" data-action="apply" data-id="' +
            esc(j.id) +
            '">' +
            (isApplied ? "✓ 已标记投递" : "标记为已投递") +
            "</button>" +
            '<button class="btn" data-action="fav" data-id="' +
            esc(j.id) +
            '">' +
            (isFav ? "★ 已收藏" : "☆ 收藏") +
            "</button>" +
            '<button class="btn btn-ghost" data-action="ignore" data-id="' +
            esc(j.id) +
            '">忽略</button>' +
            "</div></article>"
          );
        })
        .join("");
    }

    function renderApps() {
      const today = DATA.todayBj || new Date().toISOString().slice(0, 10);
      const rows = userApps.map((a, idx) => {
        const closed = ["Offer", "已录用", "已签约", "已结束", "已淘汰", "已拒绝", "放弃"].includes(a.status);
        const staleDays = daysDiff(a.lastUpdate || a.appliedDate, today);
        const staleHtml = closed
          ? '<span class="ok-tag">已闭环</span>'
          : staleDays !== null && staleDays >= 7
          ? '<span class="stale-tag">停滞 ' + staleDays + " 天</span>"
          : '<span class="ok-tag">正常跟进</span>';
        return (
          "<tr>" +
          "<td><strong>" +
          esc(a.company) +
          "</strong><br/>" +
          esc(a.role) +
          "</td>" +
          "<td>" +
          esc(a.city || "-") +
          "<br/><span style='color:#64748b'>" +
          esc(a.orgType || "-") +
          "</span></td>" +
          '<td><select data-app-status-idx="' +
          idx +
          '">' +
          ["已投递", "笔试/测评", "面试中", "Offer", "已结束"]
            .map((st) => '<option value="' + st + '" ' + (a.status === st ? "selected" : "") + ">" + st + "</option>")
            .join("") +
          "</select></td>" +
          "<td>投递：" +
          esc(a.appliedDate || "-") +
          "<br/>更新：" +
          esc(a.lastUpdate || "-") +
          "</td>" +
          "<td>" +
          staleHtml +
          "</td>" +
          "<td>" +
          esc(a.todo || "") +
          (a.notes ? "<br/><span style='color:#64748b'>" + esc(a.notes) + "</span>" : "") +
          "</td>" +
          '<td><button class="btn btn-ghost" data-app-delete-idx="' +
          idx +
          '">删除</button></td>' +
          "</tr>"
        );
      });
      document.getElementById("appsTbody").innerHTML = rows.join("") || '<tr><td colspan="7">暂无投递记录</td></tr>';
    }

    function renderLogs() {
      const logs = DATA.runLogs || [];
      document.getElementById("logsTbody").innerHTML =
        logs
          .map((l) => {
            const srcText = (l.sources || [])
              .map((s) => s.source + ": " + s.status + "(" + s.fetched + ")")
              .join(" ｜ ");
            return (
              "<tr>" +
              "<td>" +
              esc(l.runAtBj) +
              "</td>" +
              "<td>" +
              esc(l.durationSec) +
              "s</td>" +
              "<td>" +
              esc(l.rawFetched) +
              "</td>" +
              "<td><strong>" +
              esc(l.total) +
              "</strong> (+" +
              esc(l.newToday) +
              ")</td>" +
              "<td>A:" +
              esc(l.tierA) +
              " / B:" +
              esc(l.tierB) +
              " / C:" +
              esc(l.tierC) +
              "</td>" +
              "<td>" +
              esc(srcText) +
              "</td></tr>"
            );
          })
          .join("") || '<tr><td colspan="6">暂无运行日志</td></tr>';
    }

    window.toggleFav = (id) => {
      userState.fav[id] = !userState.fav[id];
      saveJson(LS_STATE_KEY, userState);
      renderJobs();
    };
    window.toggleIgnore = (id) => {
      userState.ignored[id] = !userState.ignored[id];
      saveJson(LS_STATE_KEY, userState);
      renderJobs();
    };
    window.markApplied = (id) => {
      const job = (DATA.jobs || []).find((j) => j.id === id);
      if (!job) return;
      userState.applied[id] = true;
      saveJson(LS_STATE_KEY, userState);
      const today = DATA.todayBj || new Date().toISOString().slice(0, 10);
      const exists = userApps.some((a) => a.company === job.company && a.role === job.role);
      if (!exists) {
        userApps.unshift({
          id: "app-" + Date.now(),
          company: job.company,
          role: job.role,
          orgType: job.orgType,
          city: job.city,
          status: "已投递",
          appliedDate: today,
          lastUpdate: today,
          nextFollowUp: "",
          result: "待定",
          todo: "等待初筛/测评通知",
          notes: "通过云端看板投递：" + job.url,
        });
        saveJson(LS_APPS_KEY, userApps);
      }
      renderHeaderAndKpis();
      renderJobs();
      renderApps();
    };
    window.updateAppStatus = (idx, val) => {
      const today = DATA.todayBj || new Date().toISOString().slice(0, 10);
      userApps[idx].status = val;
      userApps[idx].lastUpdate = today;
      saveJson(LS_APPS_KEY, userApps);
      renderHeaderAndKpis();
      renderApps();
    };
    window.deleteApp = (idx) => {
      if (!confirm("确定删除这条投递记录？")) return;
      userApps.splice(idx, 1);
      saveJson(LS_APPS_KEY, userApps);
      renderHeaderAndKpis();
      renderApps();
    };

    document.getElementById("addAppBtn").addEventListener("click", () => {
      const company = document.getElementById("newAppCompany").value.trim();
      const role = document.getElementById("newAppRole").value.trim();
      if (!company || !role) {
        alert("请填写公司名称和投递岗位");
        return;
      }
      const today = DATA.todayBj || new Date().toISOString().slice(0, 10);
      userApps.unshift({
        id: "app-" + Date.now(),
        company,
        role,
        orgType: "-",
        city: document.getElementById("newAppCity").value.trim() || "全国",
        status: document.getElementById("newAppStatus").value,
        appliedDate: today,
        lastUpdate: today,
        todo: document.getElementById("newAppTodo").value.trim() || "等待初筛通知",
        notes: "",
      });
      saveJson(LS_APPS_KEY, userApps);
      document.getElementById("newAppCompany").value = "";
      document.getElementById("newAppRole").value = "";
      document.getElementById("newAppTodo").value = "";
      renderHeaderAndKpis();
      renderApps();
    });

    document.getElementById("exportAppsBtn").addEventListener("click", () => {
      const header = ["公司", "岗位", "城市", "性质", "状态", "投递日期", "最近更新", "待办", "备注"];
      const lines = [header.join(",")].concat(
        userApps.map((a) =>
          [a.company, a.role, a.city, a.orgType, a.status, a.appliedDate, a.lastUpdate, a.todo, a.notes]
            .map((v) => '"' + String(v || "").replace(/"/g, '""') + '"')
            .join(",")
        )
      );
      const blob = new Blob(["\\ufeff" + lines.join("\\n")], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "2027校招投递台账_" + (DATA.todayBj || "backup") + ".csv";
      a.click();
      URL.revokeObjectURL(url);
    });

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
        document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
        btn.classList.add("active");
        document.getElementById("panel-" + btn.dataset.tab).classList.add("active");
      });
    });

    ["searchInput", "tierFilter", "regionFilter", "trackFilter", "sourceFilter", "jobKindFilter", "hideCet6", "hideIgnored"].forEach((id) => {
      document.getElementById(id).addEventListener("input", renderJobs);
      document.getElementById(id).addEventListener("change", renderJobs);
    });

    document.getElementById("jobList").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const id = btn.dataset.id;
      const act = btn.dataset.action;
      if (act === "apply") markApplied(id);
      else if (act === "fav") toggleFav(id);
      else if (act === "ignore") toggleIgnore(id);
    });

    document.getElementById("appsTbody").addEventListener("change", (e) => {
      const sel = e.target.closest("select[data-app-status-idx]");
      if (!sel) return;
      updateAppStatus(Number(sel.dataset.appStatusIdx), sel.value);
    });

    document.getElementById("appsTbody").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-app-delete-idx]");
      if (!btn) return;
      deleteApp(Number(btn.dataset.appDeleteIdx));
    });

    async function boot() {
      // 先用内嵌数据 0ms 首屏秒开渲染
      initApps();
      renderHeaderAndKpis();
      renderJobs();
      renderApps();
      renderLogs();
      // 线上访问时再后台静默拉取最新 data.json 刷新
      try {
        if (location.protocol.startsWith("http")) {
          const r = await fetch("./data.json?t=" + Date.now());
          if (r.ok) {
            DATA = await r.json();
            renderHeaderAndKpis();
            renderJobs();
            renderApps();
            renderLogs();
          }
        }
      } catch {}
    }
    boot();
  </script>
</body>
</html>
`;

// 自动校验内联 JS 语法，防止生成带语法错误的页面
for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  new vm.Script(m[1], { filename: "docs/index.html" });
}
fs.writeFileSync(path.join(DOCS_DIR, "index.html"), html, "utf-8");
console.log(`Built & verified web dashboard at ${path.join(DOCS_DIR, "index.html")} (${payload.jobs.length} jobs)`);
