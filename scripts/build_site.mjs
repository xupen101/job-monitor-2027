#!/usr/bin/env node
/**
 * 构建「手机端每日计划打卡 + 武汉/湖北考公选岗指南 + 全云端2027校招看板」一体化静态网页 (docs/)
 * 自动校验内联 JS 语法，零外部 CDN 依赖，手机竖屏与电脑桌面双自适应。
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
  examNotices: [],
  jobs: [],
});
const applicationsData = readJsonSafe(path.join(DATA_DIR, "applications.json"), []);
const runLogData = readJsonSafe(path.join(DATA_DIR, "run_log.json"), []);
const profileData = readJsonSafe(path.join(ROOT, "config", "profile.json"), {});
const dailyPlanData = readJsonSafe(path.join(ROOT, "config", "daily_plan.json"), { days: [], recurring_weekly_template: {}, exam_guide: {} });

const payload = {
  generatedAtBj: jobsData.updatedAtBj,
  todayBj: jobsData.todayBj,
  profile: profileData.candidate_summary || {},
  stats: jobsData.stats,
  sources: jobsData.sources || [],
  examNotices: jobsData.examNotices || [],
  jobs: jobsData.jobs || [],
  applications: applicationsData,
  runLogs: runLogData,
  dailyPlan: dailyPlanData,
};

fs.mkdirSync(DOCS_DIR, { recursive: true });
fs.writeFileSync(path.join(DOCS_DIR, "data.json"), JSON.stringify(payload, null, 2), "utf-8");

const safeEmbeddedJson = JSON.stringify(payload).replace(/<\/script/gi, "<\\/script");

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <title>2027 毕业破局中控台 · 每日计划与云端校招</title>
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
      -webkit-tap-highlight-color: transparent;
    }
    .container { max-width: 1180px; margin: 0 auto; padding: 14px 12px 60px; }
    header {
      background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%);
      color: #fff;
      border-radius: 16px;
      padding: 18px 20px;
      margin-bottom: 14px;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.16);
    }
    .header-top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 10px; }
    header h1 { margin: 0 0 4px; font-size: 20px; letter-spacing: 0.3px; }
    .subtitle { color: #cbd5e1; font-size: 12.5px; margin: 0; }
    .update-badge {
      background: rgba(255, 255, 255, 0.14);
      border: 1px solid rgba(255, 255, 255, 0.22);
      padding: 5px 11px;
      border-radius: 999px;
      font-size: 11.5px;
      white-space: nowrap;
    }
    .profile-pills { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
    .profile-pill {
      background: rgba(255, 255, 255, 0.12);
      color: #e2e8f0;
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 11.5px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
      gap: 10px;
      margin-bottom: 14px;
    }
    .kpi-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 12px 14px;
      box-shadow: var(--shadow);
    }
    .kpi-label { font-size: 11.5px; color: var(--muted); }
    .kpi-value { font-size: 24px; font-weight: 800; margin-top: 2px; }
    .kpi-sub { font-size: 11px; color: var(--muted); margin-top: 2px; }
    .tabs {
      display: flex;
      overflow-x: auto;
      gap: 7px;
      margin-bottom: 14px;
      padding-bottom: 4px;
      -webkit-overflow-scrolling: touch;
    }
    .tab-btn {
      flex: 0 0 auto;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      padding: 9px 14px;
      border-radius: 10px;
      cursor: pointer;
      font-size: 13.5px;
      font-weight: 600;
      white-space: nowrap;
    }
    .tab-btn.active { background: var(--primary); color: #fff; border-color: var(--primary); }
    .panel { display: none; }
    .panel.active { display: block; }
    /* Daily Plan Styles */
    .plan-toolbar {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 14px 16px;
      margin-bottom: 12px;
      box-shadow: var(--shadow);
    }
    .date-nav { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .date-title { font-size: 17px; font-weight: 800; color: var(--text); }
    .progress-wrap { width: 100%; height: 9px; background: #e2e8f0; border-radius: 999px; overflow: hidden; margin-top: 8px; }
    .progress-bar { height: 100%; background: linear-gradient(90deg, #1d4ed8, #047857); transition: width 0.25s; }
    .task-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 14px 16px;
      margin-bottom: 10px;
      box-shadow: var(--shadow);
      display: flex;
      gap: 12px;
      align-items: flex-start;
      cursor: pointer;
      transition: all 0.15s;
    }
    .task-card.done { background: #f0fdf4; border-color: #86efac; opacity: 0.88; }
    .task-check {
      width: 24px;
      height: 24px;
      min-width: 24px;
      border-radius: 7px;
      border: 2px solid #94a3b8;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 15px;
      font-weight: 800;
      margin-top: 2px;
      background: #fff;
      color: #fff;
    }
    .task-card.done .task-check { background: var(--tier-a); border-color: var(--tier-a); }
    .task-body { flex: 1; }
    .task-meta { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 4px; font-size: 12px; }
    .task-title { font-size: 15px; font-weight: 700; color: var(--text); margin-bottom: 3px; }
    .task-card.done .task-title { text-decoration: line-through; color: #475569; }
    .task-detail { font-size: 13px; color: #475569; }
    .task-resource { margin-top: 6px; display: flex; flex-direction: column; gap: 5px; }
    .task-mat { font-size: 12.5px; color: #065f46; background: #f0fdf4; border: 1px solid #bbf7d0; padding: 5px 9px; border-radius: 7px; }
    .task-skip { font-size: 12.5px; color: #9a3412; background: #fff7ed; border: 1px solid #fed7aa; padding: 5px 9px; border-radius: 7px; }
    .task-course-link {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 12.5px;
      font-weight: 700;
      color: #1d4ed8;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      padding: 5px 10px;
      border-radius: 7px;
      text-decoration: none;
      width: fit-content;
    }
    .task-course-link:hover { background: #dbeafe; }
    .notice-banner {
      background: #fffbeb;
      border: 1px solid #fde68a;
      border-left: 4px solid #d97706;
      border-radius: var(--radius);
      padding: 12px 15px;
      margin-bottom: 12px;
    }
    .notice-banner h3 { margin: 0 0 6px; font-size: 14px; color: #92400e; }
    .notice-banner ul { margin: 0; padding-left: 18px; font-size: 13px; }
    .notice-banner li { margin-bottom: 4px; }
    .notice-banner a { color: #1d4ed8; text-decoration: none; }
    .guide-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 12px; margin-bottom: 14px; }
    .guide-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 15px 17px; box-shadow: var(--shadow); }
    .guide-card h3 { margin: 0 0 8px; font-size: 15px; color: #1e3a8a; }
    .guide-step { padding: 8px 10px; background: #f8fafc; border-left: 3px solid #1d4ed8; border-radius: 6px; margin-bottom: 8px; font-size: 13px; }
    /* Job Board Styles */
    .filters {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 12px;
      margin-bottom: 12px;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      box-shadow: var(--shadow);
    }
    .filters input[type="text"], .filters select {
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 7px 10px;
      font-size: 13px;
      background: #fff;
      color: var(--text);
    }
    .filters input[type="text"] { min-width: 190px; flex: 1; }
    .check-label { font-size: 13px; color: var(--text); display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
    .result-bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; font-size: 12.5px; color: var(--muted); flex-wrap: wrap; gap: 6px; }
    .job-list { display: grid; grid-template-columns: 1fr; gap: 11px; }
    .job-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 15px 16px;
      box-shadow: var(--shadow);
    }
    .job-card.applied { border-left: 4px solid var(--tier-a); }
    .job-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: wrap; }
    .job-title-wrap { flex: 1; min-width: 220px; }
    .job-company { font-size: 13px; color: var(--muted); font-weight: 600; }
    .job-role { font-size: 16px; font-weight: 700; margin: 2px 0 6px; color: var(--text); }
    .badges { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 7px; }
    .badge { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 6px; font-size: 11.5px; font-weight: 600; }
    .badge-a { background: var(--tier-a-bg); color: var(--tier-a); }
    .badge-b { background: var(--tier-b-bg); color: var(--tier-b); }
    .badge-c { background: var(--tier-c-bg); color: var(--tier-c); }
    .badge-new { background: #fef3c7; color: #92400e; }
    .badge-urgent { background: var(--danger-bg); color: var(--danger); }
    .badge-risk { background: var(--danger-bg); color: var(--danger); font-weight: 500; }
    .badge-soft { background: #f1f5f9; color: #334155; font-weight: 500; }
    .score-box { text-align: center; min-width: 58px; padding: 5px 9px; border-radius: 10px; background: var(--surface-soft); border: 1px solid var(--border); }
    .score-num { font-size: 19px; font-weight: 800; color: var(--primary); line-height: 1.1; }
    .score-lbl { font-size: 10.5px; color: var(--muted); }
    .job-meta { display: flex; flex-wrap: wrap; gap: 12px; font-size: 12.5px; color: #334155; margin-bottom: 7px; }
    .job-summary { font-size: 12.5px; color: #475569; margin: 5px 0 8px; }
    .job-reasons { font-size: 12px; color: #065f46; background: #f0fdf4; padding: 6px 10px; border-radius: 8px; margin-bottom: 7px; }
    .job-risks { font-size: 12px; color: #991b1b; background: #fef2f2; padding: 6px 10px; border-radius: 8px; margin-bottom: 7px; }
    .job-actions { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 9px; }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 7px 12px;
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
    table { width: 100%; border-collapse: collapse; background: var(--surface); border-radius: var(--radius); overflow: hidden; box-shadow: var(--shadow); font-size: 13px; }
    th, td { padding: 10px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: top; }
    th { background: #f8fafc; font-weight: 700; color: #334155; }
    .stale-tag { background: var(--danger-bg); color: var(--danger); padding: 2px 7px; border-radius: 6px; font-weight: 600; font-size: 11.5px; white-space: nowrap; }
    .ok-tag { background: var(--tier-a-bg); color: var(--tier-a); padding: 2px 7px; border-radius: 6px; font-weight: 600; font-size: 11.5px; }
    .table-wrap { overflow-x: auto; }
    .form-grid { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 12px; margin-bottom: 12px; display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; }
    .form-grid input, .form-grid select { border: 1px solid var(--border); border-radius: 8px; padding: 7px 10px; font-size: 13px; }
    .sync-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 11px 14px;
      margin-bottom: 12px;
      box-shadow: var(--shadow);
    }
    .sync-row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
    .sync-status { font-size: 12.5px; color: var(--muted); }
    .sync-status strong { color: var(--text); }
    .sync-actions { display: flex; flex-wrap: wrap; gap: 6px; }
    .sync-btn { padding: 6px 10px; font-size: 12.5px; }
    .sync-drawer {
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px dashed var(--border);
      display: none;
      font-size: 12.5px;
      color: #334155;
    }
    .sync-drawer.open { display: block; }
    .sync-input-row { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 8px; align-items: center; }
    .sync-input-row input[type="password"], .sync-input-row input[type="text"] {
      flex: 1;
      min-width: 210px;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 7px 10px;
      font-size: 12.5px;
    }
    .sync-preview {
      margin-top: 8px;
      width: 100%;
      min-height: 110px;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      color: #1e293b;
      background: #f8fafc;
      display: none;
    }
    .sync-preview.open { display: block; }
    .empty { text-align: center; padding: 34px 16px; color: var(--muted); background: var(--surface); border-radius: var(--radius); border: 1px dashed var(--border); }
    footer { text-align: center; font-size: 12px; color: var(--muted); margin-top: 26px; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div class="header-top">
        <div>
          <h1>2027 毕业破局中控台（手机/电脑同步）</h1>
          <p class="subtitle">每日 6-8h 考公事业编冲刺 + 45m 武汉优先求职 · 全云端早晚自动更新并推送 QQ 邮箱</p>
        </div>
        <div class="update-badge" id="updatedAtBadge">最近云端更新：加载中...</div>
      </div>
      <div class="profile-pills" id="profilePills"></div>
    </header>

    <section class="kpi-grid" id="kpiGrid"></section>

    <div class="tabs">
      <button class="tab-btn active" data-tab="plan">📅 今日计划与打卡</button>
      <button class="tab-btn" data-tab="exam">🏛️ 考公/事业编选岗指南</button>
      <button class="tab-btn" data-tab="jobs">💼 招聘岗位池</button>
      <button class="tab-btn" data-tab="apps">📋 我的投递与提醒</button>
      <button class="tab-btn" data-tab="portals">🔗 重点官网与开源</button>
      <button class="tab-btn" data-tab="logs">☁️ 云端运行日志</button>
    </div>

    <!-- TAB 1: 今日计划与打卡 -->
    <section id="panel-plan" class="panel active">
      <div id="examNoticeBanner"></div>
      <div class="plan-toolbar">
        <div style="flex:1;min-width:240px;">
          <div class="date-nav">
            <button class="btn" id="prevDayBtn">← 前一天</button>
            <span class="date-title" id="planDateTitle">加载中...</span>
            <button class="btn" id="todayBtn">回到今天</button>
            <button class="btn" id="nextDayBtn">后一天 →</button>
          </div>
          <div style="font-size:13px;color:#475569;margin-top:6px;" id="planPhaseFocus"></div>
          <div class="progress-wrap"><div class="progress-bar" id="planProgressBar" style="width:0%"></div></div>
        </div>
        <div style="text-align:right;min-width:130px;">
          <div style="font-size:22px;font-weight:800;color:#047857;" id="planProgressText">0 / 0</div>
          <div style="font-size:12px;color:#64748b;" id="planStreakText">已打卡 0 天</div>
        </div>
      </div>
      <div class="sync-card">
        <div class="sync-row">
          <div class="sync-status" id="syncStatusText">☁️ 进度仅存本机浏览器 · 点右侧按钮一键复制或同步 GitHub</div>
          <div class="sync-actions">
            <button class="btn sync-btn" id="copyProgressBtn">📋 一键复制进度</button>
            <button class="btn btn-primary sync-btn" id="pushSyncBtn">⬆️ 同步到 GitHub</button>
            <button class="btn sync-btn" id="pullSyncBtn">⬇️ 从云端恢复</button>
            <button class="btn btn-ghost sync-btn" id="toggleSyncCfgBtn">⚙️ 绑定 Token</button>
          </div>
        </div>
        <div class="sync-drawer" id="syncDrawer">
          <div style="line-height:1.6;">
            <strong>跨设备 &amp; AI 直读同步说明（仅需配置 1 次）：</strong><br/>
            1. 点这里打开 GitHub 创建最小权限令牌：<a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener" style="color:#1d4ed8;font-weight:600;">创建 Fine-grained Token ↗</a><br/>
            2. Repository access 选 <code>Only select repositories</code> → 仅勾选 <code>job-monitor-2027</code>；Permissions → <code>Repository permissions</code> → <code>Contents</code> 选 <strong>Read and write</strong>。<br/>
            3. 生成后粘贴到下方保存（<strong>仅存在你当前浏览器本地</strong>，同步文件为仓库内 <code>data/user_progress.json</code>，请勿在备注填写隐私信息）。
          </div>
          <div class="sync-input-row">
            <input type="password" id="ghTokenInput" placeholder="粘贴 github_pat_... 令牌（仅存本机浏览器）" autocomplete="off" />
            <button class="btn btn-success sync-btn" id="saveTokenBtn">保存 Token</button>
            <button class="btn btn-ghost sync-btn" id="clearTokenBtn">清除本机 Token</button>
            <label class="check-label" style="font-size:12px;"><input type="checkbox" id="autoSyncToggle" /> 打卡后自动同步</label>
          </div>
        </div>
        <textarea class="sync-preview" id="copyPreviewBox" readonly></textarea>
      </div>
      <div id="planTaskList"></div>
    </section>

    <!-- TAB 2: 考公/事业编选岗指南 -->
    <section id="panel-exam" class="panel">
      <div id="examGuideContent"></div>
    </section>

    <!-- TAB 3: 招聘岗位池 -->
    <section id="panel-jobs" class="panel">
      <div class="filters">
        <input type="text" id="searchInput" placeholder="搜索公司、岗位、城市（如 武汉 / 岩土 / 储能 / 地质）..." />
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
          <option value="ALL">全部地区（武汉已置顶）</option>
          <option value="武汉">仅看武汉</option>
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
        <label class="check-label"><input type="checkbox" id="hideCet6" checked /> 默认隐藏CET-6硬要求</label>
        <label class="check-label"><input type="checkbox" id="hideApplied" checked /> 隐藏已投递</label>
        <label class="check-label"><input type="checkbox" id="hideIgnored" checked /> 隐藏已忽略</label>
      </div>
      <div class="result-bar">
        <span id="resultCount">正在加载岗位...</span>
        <span>提示：武汉岗位已自动提权置顶；点「标记为已投递」自动进入台账</span>
      </div>
      <div class="job-list" id="jobList"></div>
    </section>

    <!-- TAB 4: 我的投递与提醒 -->
    <section id="panel-apps" class="panel">
      <div class="form-grid">
        <input id="newAppCompany" placeholder="公司/单位名称 *" />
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
        <button class="btn btn-primary" id="addAppBtn">+ 新增记录</button>
        <button class="btn" id="exportAppsBtn">导出 CSV 备份</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>单位与岗位</th>
              <th>城市/性质</th>
              <th>状态</th>
              <th>投递/更新日</th>
              <th>停滞提醒</th>
              <th>待办与备注</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody id="appsTbody"></tbody>
        </table>
      </div>
    </section>

    <!-- TAB 5: 重点官网与开源直达 -->
    <section id="panel-portals" class="panel">
      <div class="guide-grid">
        <div class="guide-card">
          <h3>一、湖北/武汉考公与事业编官方入口</h3>
          <div class="job-actions">
            <a class="btn btn-primary" href="https://rst.hubei.gov.cn/hbrsksw/" target="_blank" rel="noopener">湖北省人事考试网 ↗</a>
            <a class="btn btn-primary" href="http://www.whptc.org/" target="_blank" rel="noopener">武汉人事考试院 ↗</a>
            <a class="btn btn-primary" href="http://www.tobacco.gov.cn/gjyc/zpxx/list.shtml" target="_blank" rel="noopener">中国烟草人才招聘平台 ↗</a>
            <a class="btn" href="http://hbgy.tobacco.com.cn/" target="_blank" rel="noopener">湖北中烟官网 ↗</a>
            <a class="btn" href="https://hb.tobacco.gov.cn/portal-web/" target="_blank" rel="noopener">湖北省烟草专卖局 ↗</a>
            <a class="btn" href="https://dzj.hubei.gov.cn/" target="_blank" rel="noopener">湖北省地质局 ↗</a>
            <a class="btn" href="https://www.slrsks.cn/" target="_blank" rel="noopener">水利部人事招聘平台 ↗</a>
            <a class="btn" href="https://www.cgs.gov.cn/" target="_blank" rel="noopener">中国地质调查局 ↗</a>
          </div>
        </div>
        <div class="guide-card">
          <h3>二、你的开源作品名片与核心线索</h3>
          <div class="job-actions">
            <a class="btn btn-success" href="https://github.com/xupen101/geotech-ai-toolkit" target="_blank" rel="noopener">⭐ 你的开源工具箱 geotech-ai-toolkit ↗</a>
            <a class="btn btn-primary" href="https://docs.qq.com/smartsheet/DZkdPVGtGb1ZvaG5R?tab=t00i2h" target="_blank" rel="noopener">你的腾讯校招线索表 ↗</a>
            <a class="btn" href="https://www.zhipin.com/" target="_blank" rel="noopener">Boss直聘(每日直聊) ↗</a>
            <a class="btn" href="https://cug.91wllm.com/" target="_blank" rel="noopener">地大(武汉)就业网 ↗</a>
          </div>
        </div>
        <div class="guide-card">
          <h3>三、武汉核心设计院与能源央企官网</h3>
          <div class="job-actions">
            <a class="btn" href="https://www.cjwsjy.com.cn/" target="_blank" rel="noopener">长江设计集团 ↗</a>
            <a class="btn" href="http://www.hubwpdi.com/" target="_blank" rel="noopener">湖北水院 ↗</a>
            <a class="btn" href="http://www.csepdi.ceec.net.cn/" target="_blank" rel="noopener">中南电力设计院 ↗</a>
            <a class="btn" href="https://www.crfsdi.com/" target="_blank" rel="noopener">铁四院 ↗</a>
            <a class="btn" href="https://www.brdi.com.cn/" target="_blank" rel="noopener">中铁大桥院 ↗</a>
            <a class="btn" href="https://www.ccshcc.cn/" target="_blank" rel="noopener">中交二公院 ↗</a>
            <a class="btn" href="http://www.whrsm.cas.cn/" target="_blank" rel="noopener">武汉岩土所 ↗</a>
            <a class="btn" href="http://www.crsri.cn/" target="_blank" rel="noopener">长江科学院 ↗</a>
            <a class="btn" href="https://www.iguopin.com/" target="_blank" rel="noopener">国聘网 ↗</a>
            <a class="btn" href="https://www.ncss.cn/student/jobs/index.html" target="_blank" rel="noopener">国家24365 ↗</a>
          </div>
        </div>
      </div>
    </section>

    <!-- TAB 6: 云端日志 -->
    <section id="panel-logs" class="panel">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>北京时间</th>
              <th>耗时</th>
              <th>原始抓取</th>
              <th>合格总数 (新增)</th>
              <th>A / B / C 池</th>
              <th>各数据源状态</th>
            </tr>
          </thead>
          <tbody id="logsTbody"></tbody>
        </table>
      </div>
    </section>

    <footer>
      本中控台由云端 GitHub Actions 每天早 8 点与晚 8 点自动更新并推送 QQ 邮箱，手机/电脑随时可打卡查看。
    </footer>
  </div>

  <script>
    window.__INITIAL_DATA__ = ${safeEmbeddedJson};
  </script>
  <script>
    const LS_STATE_KEY = "xph_job_board_state_v2";
    const LS_APPS_KEY = "xph_job_board_apps_v2";
    const LS_PLAN_KEY = "xph_daily_plan_checks_v4";
    const LS_PLAN_META_KEY = "xph_daily_plan_meta_v1";
    const LS_GH_TOKEN_KEY = "xph_gh_sync_token_v1";
    const LS_GH_SYNC_META_KEY = "xph_gh_sync_meta_v1";
    const GH_SYNC_REPO = "xupen101/job-monitor-2027";
    const GH_SYNC_PATH = "data/user_progress.json";

    let DATA = window.__INITIAL_DATA__;
    let userState = loadJson(LS_STATE_KEY, { fav: {}, ignored: {}, applied: {} });
    let planChecks = loadJson(LS_PLAN_KEY, {});
    let planTaskMeta = loadJson(LS_PLAN_META_KEY, {});
    let syncMeta = loadJson(LS_GH_SYNC_META_KEY, { lastSyncAt: "", autoSync: false });
    let autoSyncTimer = null;
    let userApps = null;
    let selectedPlanDate = null;

    function loadJson(key, fallback) {
      try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
    }
    function saveJson(key, val) {
      try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
    }
    function esc(s) {
      return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
    function getLocalTodayBj() {
      const d = new Date(Date.now() + 8 * 3600 * 1000);
      return d.toISOString().slice(0, 10);
    }
    function getLocalNowBj() {
      const d = new Date(Date.now() + 8 * 3600 * 1000);
      return d.toISOString().replace("T", " ").slice(0, 19);
    }
    function getGhToken() {
      try { return (localStorage.getItem(LS_GH_TOKEN_KEY) || "").trim(); } catch { return ""; }
    }
    function setGhToken(tok) {
      try {
        if (tok) localStorage.setItem(LS_GH_TOKEN_KEY, tok.trim());
        else localStorage.removeItem(LS_GH_TOKEN_KEY);
      } catch {}
    }
    function utf8ToBase64(str) {
      return btoa(unescape(encodeURIComponent(str)));
    }
    function base64ToUtf8(b64) {
      return decodeURIComponent(escape(atob(String(b64 || "").replace(/\\s/g, ""))));
    }
    function setSyncStatus(msg, isError) {
      const el = document.getElementById("syncStatusText");
      if (!el) return;
      el.style.color = isError ? "#b91c1c" : "";
      el.innerHTML = msg;
    }
    function refreshSyncUi() {
      const hasTok = !!getGhToken();
      const autoEl = document.getElementById("autoSyncToggle");
      if (autoEl) autoEl.checked = !!syncMeta.autoSync;
      const cfgBtn = document.getElementById("toggleSyncCfgBtn");
      if (cfgBtn) cfgBtn.textContent = hasTok ? "⚙️ Token 已绑定" : "⚙️ 绑定 Token";
      if (syncMeta.lastSyncAt) {
        setSyncStatus("☁️ 最近云端同步：<strong>" + esc(syncMeta.lastSyncAt) + "</strong>" + (hasTok ? (syncMeta.autoSync ? " · 自动同步已开" : " · Token已绑定") : " · 仅可读恢复"));
      } else if (hasTok) {
        setSyncStatus("🔑 本机已绑定 Token，点「⬆️ 同步到 GitHub」即可上传进度");
      } else {
        setSyncStatus("☁️ 进度仅存本机浏览器 · 可直接点「📋 一键复制进度」或绑定 Token 同步 GitHub");
      }
    }
    function buildProgressSummary() {
      const today = getLocalTodayBj();
      const dp = DATA.dailyPlan || {};
      const planVer = dp.version || "-";
      const dates = Object.keys(planChecks)
        .filter((d) => Object.values(planChecks[d] || {}).some(Boolean))
        .sort();
      const lines = [];
      lines.push("【2027毕业破局中控台 · 进度快照】");
      lines.push("导出时间：" + getLocalNowBj() + "｜当前计划版本：v" + planVer + "｜累计打卡：" + dates.length + " 天｜投递台账：" + (userApps || []).length + " 家");
      lines.push("");
      if (!dates.length) {
        lines.push("打卡记录：暂无已勾选任务。");
      } else {
        lines.push("一、已打卡明细：");
        for (const d of dates) {
          const checkedIds = Object.keys(planChecks[d] || {}).filter((k) => planChecks[d][k]).sort();
          const exactDay = (dp.days || []).find((x) => x.date === d);
          const metaDay = planTaskMeta[d] || {};
          lines.push("- " + d + "（" + weekdayCn(d) + "，已完成 " + checkedIds.length + " 项）：");
          for (const tid of checkedIds) {
            const metaItem = metaDay[tid];
            const planItem = exactDay && (exactDay.tasks || []).find((t) => t.id === tid);
            const title = (metaItem && metaItem.title) || (planItem && planItem.title) || ("任务 " + tid + "（旧版计划已勾选）");
            lines.push("  [x] " + tid + ": " + title);
          }
          if (exactDay) {
            const undone = (exactDay.tasks || []).filter((t) => !planChecks[d][t.id]);
            for (const u of undone) {
              lines.push("  [ ] " + u.id + ": " + u.title);
            }
          }
        }
      }
      const curPlan = getPlanForDate(selectedPlanDate || today);
      if (curPlan && !dates.includes(curPlan.date) && (curPlan.tasks || []).length) {
        lines.push("");
        lines.push("二、当前视图日期（" + curPlan.date + " · " + (curPlan.phase || "") + "）：尚未勾选");
      }
      if ((userApps || []).length) {
        lines.push("");
        lines.push("三、投递台账（共 " + userApps.length + " 家，按最近更新）：");
        for (const a of userApps.slice(0, 12)) {
          lines.push("- " + a.company + "｜" + a.role + "｜" + (a.status || "-") + "（更新：" + (a.lastUpdate || a.appliedDate || "-") + "）");
        }
      }
      return lines.join("\\n");
    }
    async function copyProgressToClipboard() {
      const text = buildProgressSummary();
      const box = document.getElementById("copyPreviewBox");
      if (box) box.value = text;
      let copied = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          copied = true;
        }
      } catch {}
      if (!copied && box) {
        box.classList.add("open");
        box.focus();
        box.select();
        try { copied = document.execCommand("copy"); } catch {}
      }
      if (copied) {
        setSyncStatus("✅ <strong>进度摘要已复制到剪贴板！</strong>直接粘贴发给 AI 即可（共 " + countCheckedDays() + " 天打卡）");
        if (box) box.classList.remove("open");
      } else {
        setSyncStatus("⚠️ 浏览器拦截了自动复制，请长按下方文本框全选复制", true);
        if (box) box.classList.add("open");
      }
    }
    async function pushProgressToGitHub(isAuto) {
      const tok = getGhToken();
      if (!tok) {
        if (!isAuto) {
          document.getElementById("syncDrawer").classList.add("open");
          setSyncStatus("🔑 请先在下方粘贴最小权限 GitHub Token（仅存本机浏览器）", true);
        }
        return;
      }
      const pushBtn = document.getElementById("pushSyncBtn");
      if (pushBtn) pushBtn.disabled = true;
      setSyncStatus("⏳ 正在同步打卡与投递进度到 GitHub...");
      try {
        const apiUrl = "https://api.github.com/repos/" + GH_SYNC_REPO + "/contents/" + GH_SYNC_PATH;
        const headers = {
          Accept: "application/vnd.github+json",
          Authorization: "Bearer " + tok,
        };
        let sha = null;
        const getRes = await fetch(apiUrl + "?t=" + Date.now(), { headers, cache: "no-store" });
        if (getRes.ok) {
          const existing = await getRes.json();
          sha = existing.sha || null;
        } else if (getRes.status !== 404) {
          const errJson = await getRes.json().catch(() => ({}));
          throw new Error("读取失败 HTTP " + getRes.status + (errJson.message ? ": " + errJson.message : ""));
        }
        const nowBj = getLocalNowBj();
        const payload = {
          schemaVersion: 1,
          updatedAtBj: nowBj,
          planVersion: (DATA.dailyPlan && DATA.dailyPlan.version) || "",
          checkedDaysCount: countCheckedDays(),
          planChecks,
          planTaskMeta,
          userState,
          userApps: userApps || [],
          readableSummary: buildProgressSummary(),
        };
        const bodyObj = {
          message: "chore(sync): update study & job progress (" + nowBj.slice(0, 16) + ")",
          content: utf8ToBase64(JSON.stringify(payload, null, 2) + "\\n"),
          branch: "main",
        };
        if (sha) bodyObj.sha = sha;
        const putRes = await fetch(apiUrl, {
          method: "PUT",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify(bodyObj),
        });
        if (!putRes.ok) {
          const errJson = await putRes.json().catch(() => ({}));
          throw new Error("写入失败 HTTP " + putRes.status + (errJson.message ? ": " + errJson.message : ""));
        }
        syncMeta.lastSyncAt = nowBj;
        saveJson(LS_GH_SYNC_META_KEY, syncMeta);
        setSyncStatus("✅ <strong>已同步到 GitHub！</strong>(" + esc(nowBj) + ") 手机/电脑可互相同步，AI 也能直接查看");
      } catch (err) {
        setSyncStatus("❌ 同步失败：" + esc(err && err.message ? err.message : String(err)), true);
      } finally {
        if (pushBtn) pushBtn.disabled = false;
      }
    }
    async function pullProgressFromGitHub() {
      const pullBtn = document.getElementById("pullSyncBtn");
      if (pullBtn) pullBtn.disabled = true;
      setSyncStatus("⏳ 正在从 GitHub 拉取云端进度...");
      try {
        const tok = getGhToken();
        const apiUrl = "https://api.github.com/repos/" + GH_SYNC_REPO + "/contents/" + GH_SYNC_PATH + "?t=" + Date.now();
        const headers = { Accept: "application/vnd.github+json" };
        if (tok) headers.Authorization = "Bearer " + tok;
        const res = await fetch(apiUrl, { headers, cache: "no-store" });
        if (res.status === 404) {
          setSyncStatus("ℹ️ 云端暂无同步记录：请先在已打卡设备上点一次「⬆️ 同步到 GitHub」");
          return;
        }
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error("HTTP " + res.status + (errJson.message ? ": " + errJson.message : ""));
        }
        const meta = await res.json();
        const remote = JSON.parse(base64ToUtf8(meta.content || ""));
        const remoteTime = remote.updatedAtBj || "未知时间";
        const remoteDays = Object.keys(remote.planChecks || {}).filter((d) => Object.values(remote.planChecks[d] || {}).some(Boolean)).length;
        if (!confirm("发现云端记录（更新于 " + remoteTime + "，含 " + remoteDays + " 天打卡、" + ((remote.userApps || []).length) + " 条投递）。\\n\\n确认用云端记录覆盖当前设备本地进度吗？")) {
          refreshSyncUi();
          return;
        }
        if (remote.planChecks && typeof remote.planChecks === "object") {
          planChecks = remote.planChecks;
          saveJson(LS_PLAN_KEY, planChecks);
        }
        if (remote.planTaskMeta && typeof remote.planTaskMeta === "object") {
          planTaskMeta = remote.planTaskMeta;
          saveJson(LS_PLAN_META_KEY, planTaskMeta);
        }
        if (remote.userState && typeof remote.userState === "object") {
          userState = { fav: {}, ignored: {}, applied: {}, ...remote.userState };
          saveJson(LS_STATE_KEY, userState);
        }
        if (Array.isArray(remote.userApps)) {
          userApps = remote.userApps;
          saveJson(LS_APPS_KEY, userApps);
        }
        syncMeta.lastSyncAt = remoteTime;
        saveJson(LS_GH_SYNC_META_KEY, syncMeta);
        renderHeaderAndKpis();
        renderDailyPlan();
        renderJobs();
        renderApps();
        setSyncStatus("✅ <strong>已从云端恢复进度！</strong>(云端时间：" + esc(remoteTime) + ")");
      } catch (err) {
        setSyncStatus("❌ 拉取失败：" + esc(err && err.message ? err.message : String(err)), true);
      } finally {
        if (pullBtn) pullBtn.disabled = false;
      }
    }
    function scheduleAutoSync() {
      if (!syncMeta.autoSync || !getGhToken()) return;
      if (autoSyncTimer) clearTimeout(autoSyncTimer);
      setSyncStatus("⏳ 已记录本地打卡，2 秒后自动同步到 GitHub...");
      autoSyncTimer = setTimeout(() => {
        autoSyncTimer = null;
        pushProgressToGitHub(true);
      }, 2200);
    }
    function shiftDate(dateStr, deltaDays) {
      const d = new Date(dateStr + "T00:00:00Z");
      d.setUTCDate(d.getUTCDate() + deltaDays);
      return d.toISOString().slice(0, 10);
    }
    function daysDiff(fromDate, toDate) {
      if (!fromDate || !toDate) return null;
      const a = new Date(fromDate.slice(0, 10) + "T00:00:00Z");
      const b = new Date(toDate.slice(0, 10) + "T00:00:00Z");
      if (isNaN(a) || isNaN(b)) return null;
      return Math.round((b - a) / 86400000);
    }
    function weekdayCn(dateStr) {
      const names = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
      return names[new Date(dateStr + "T00:00:00Z").getUTCDay()];
    }

    function getPlanForDate(dateStr) {
      const dp = DATA.dailyPlan || {};
      const exact = (dp.days || []).find((d) => d.date === dateStr);
      if (exact) return exact;
      if (dp.days && dp.days.length && dateStr < dp.days[0].date) {
        return { date: dateStr, phase: "明日正式启动预热 · " + dp.days[0].phase, focus: dp.days[0].focus, tasks: dp.days[0].tasks };
      }
      const dow = String(new Date(dateStr + "T00:00:00Z").getUTCDay());
      const tpl = (dp.recurring_weekly_template || {})[dow];
      if (tpl) return { date: dateStr, ...tpl };
      return { date: dateStr, phase: "每日推进", focus: "按节奏推进备考与求职", tasks: [] };
    }

    function countCheckedDays() {
      return Object.keys(planChecks).filter((d) => {
        const obj = planChecks[d] || {};
        return Object.values(obj).some(Boolean);
      }).length;
    }

    function normKey(company, role) {
      return (String(company || "").trim() + "|" + String(role || "").trim()).toLowerCase();
    }

    function isJobApplied(job) {
      if (userState.applied[job.id]) return true;
      const k = normKey(job.company, job.role);
      return (userApps || []).some((a) => normKey(a.company, a.role) === k);
    }

    function initApps() {
      const saved = loadJson(LS_APPS_KEY, []);
      const base = (DATA.applications || []).map((x) => ({ ...x }));
      const merged = [];
      const seen = new Set();
      for (const item of [...(Array.isArray(saved) ? saved : []), ...base]) {
        const k = normKey(item.company, item.role);
        if (seen.has(k)) continue;
        seen.add(k);
        merged.push(item);
      }
      userApps = merged;
      saveJson(LS_APPS_KEY, userApps);
    }

    function computeStaleCount() {
      const today = getLocalTodayBj();
      return userApps.filter((a) => {
        if (["Offer", "已录用", "已签约", "已结束", "已淘汰", "已拒绝", "放弃"].includes(a.status)) return false;
        const d = daysDiff(a.lastUpdate || a.appliedDate, today);
        return d !== null && d >= 7;
      }).length;
    }

    function renderHeaderAndKpis() {
      document.getElementById("updatedAtBadge").textContent = "云端更新：" + (DATA.generatedAtBj || "未运行");
      const pills = [
        "武汉有房优先",
        "2027应届硕士 · 0859土木水利",
        "1项已授权专利(CN122527638B)",
        "开源名片已上线",
        "每日6-8h备考 + 45m求职",
      ];
      document.getElementById("profilePills").innerHTML = pills.map((t) => '<span class="profile-pill">' + esc(t) + "</span>").join("");

      const s = DATA.stats || {};
      const today = getLocalTodayBj();
      const examEst = (DATA.dailyPlan && DATA.dailyPlan.target_exam_estimate) || "2027-03-14";
      const daysToExam = Math.max(0, daysDiff(today, examEst) || 0);
      const stale = computeStaleCount();

      const kpis = [
        { label: "距2027湖北省考(预计)", value: daysToExam + " 天", sub: "1月中下旬出公告·3月中笔试", color: "#b45309" },
        { label: "武汉本地在招岗", value: s.wuhanCount ?? 0, sub: "已自动提权置顶（全国" + (s.total ?? 0) + "岗）", color: "#047857" },
        { label: "不卡六级可投池", value: s.noCet6HardCount ?? 0, sub: "A池核心 " + (s.tierA ?? 0) + " 岗", color: "#1d4ed8" },
        { label: "已打卡推进天数", value: countCheckedDays() + " 天", sub: "手机/电脑随时点击打卡", color: "#0f172a" },
        { label: "投递台账 / 停滞", value: userApps.length + " / " + stale, sub: "≥7天未动自动高亮提醒", color: stale > 0 ? "#dc2626" : "#047857" },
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

    function renderDailyPlan() {
      const today = getLocalTodayBj();
      const urgentParts = [];
      if (today >= "2027-01-05" && today <= "2027-01-25") {
        urgentParts.push(
          '<div class="notice-banner" style="background:#fef2f2;border-color:#fca5a5;border-left-color:#dc2626;"><h3 style="color:#991b1b;">🚨 今日必看提醒 · 2027 湖北烟草黄金报名窗口（仅 6-7 天！）</h3><div style="font-size:13px;color:#7f1d1d;">请今天花 30 秒点开瞄一眼湖北中烟 / 湖北烟草局是否发 2027 公告：</div><div class="job-actions" style="margin-top:7px;"><a class="btn btn-primary" href="http://www.tobacco.gov.cn/gjyc/zpxx/list.shtml" target="_blank" rel="noopener">中国烟草人才招聘平台 ↗</a><a class="btn" href="http://hbgy.tobacco.com.cn/" target="_blank" rel="noopener">湖北中烟官网 ↗</a><a class="btn" href="https://hb.tobacco.gov.cn/portal-web/" target="_blank" rel="noopener">湖北烟草局 ↗</a></div></div>'
        );
      }
      if (today >= "2027-01-12" && today <= "2027-02-05") {
        urgentParts.push(
          '<div class="notice-banner" style="background:#fef2f2;border-color:#fca5a5;border-left-color:#dc2626;"><h3 style="color:#991b1b;">🚨 今日必看提醒 · 2027 湖北省考公告窗口</h3><div style="font-size:13px;color:#7f1d1d;">顺手点开 <a href="https://rst.hubei.gov.cn/hbrsksw/" target="_blank" rel="noopener">湖北省人事考试网 ↗</a>，公告一出立刻发给我 10 秒筛岗！</div></div>'
        );
      }
      const notices = DATA.examNotices || [];
      const noticeBox =
        notices.length > 0
          ? '<div class="notice-banner"><h3>🏛️ 湖北考公 / 事业编 / 中国烟草 · 最新官方公告（云端每日监测）</h3><ul>' +
            notices
              .slice(0, 6)
              .map((n) => '<li><a href="' + esc(n.url) + '" target="_blank" rel="noopener">' + esc(n.title) + " ↗</a></li>")
              .join("") +
            "</ul></div>"
          : "";
      document.getElementById("examNoticeBanner").innerHTML = urgentParts.join("") + noticeBox;

      const plan = getPlanForDate(selectedPlanDate);
      const tasks = plan.tasks || [];
      const dayChecks = planChecks[selectedPlanDate] || {};
      const doneCount = tasks.filter((t) => !!dayChecks[t.id]).length;
      const pct = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;

      document.getElementById("planDateTitle").textContent = selectedPlanDate + " (" + weekdayCn(selectedPlanDate) + ")";
      document.getElementById("planPhaseFocus").innerHTML =
        "<strong>" + esc(plan.phase) + "</strong> ｜ 重心：" + esc(plan.focus);
      document.getElementById("planProgressBar").style.width = pct + "%";
      document.getElementById("planProgressText").textContent = doneCount + " / " + tasks.length + " (" + pct + "%)";
      document.getElementById("planStreakText").textContent = "累计已打卡 " + countCheckedDays() + " 天";

      document.getElementById("planTaskList").innerHTML =
        tasks
          .map((t) => {
            const checked = !!dayChecks[t.id];
            const catClass = t.cat === "求职" || t.cat === "选岗" ? "badge-a" : t.cat === "模考" ? "badge-urgent" : "badge-b";
            return (
              '<div class="task-card ' +
              (checked ? "done" : "") +
              '" data-plan-task="' +
              esc(t.id) +
              '">' +
              '<div class="task-check">' +
              (checked ? "✓" : "") +
              "</div>" +
              '<div class="task-body">' +
              '<div class="task-meta">' +
              '<span class="badge ' +
              catClass +
              '">' +
              esc(t.cat) +
              "</span>" +
              '<span class="badge badge-soft">' +
              esc(t.time) +
              "</span>" +
              '<span class="badge badge-soft">' +
              esc(t.device || "📱/💻") +
              "</span></div>" +
              '<div class="task-title">' +
              esc(t.title) +
              "</div>" +
              '<div class="task-detail">' +
              esc(t.detail) +
              "</div>" +
              (t.course || t.materials || t.skipTip
                ? '<div class="task-resource">' +
                  (t.skipTip
                    ? '<div class="task-skip">⚡ <strong>工科跳看建议：</strong>' + esc(t.skipTip) + "</div>"
                    : "") +
                  (t.course
                    ? '<a class="task-course-link" href="' +
                      esc(t.course.url) +
                      '" target="_blank" rel="noopener noreferrer">▶ 今日网课：' +
                      esc(t.course.name) +
                      " ↗</a>"
                    : "") +
                  (t.materials
                    ? '<div class="task-mat">📚 <strong>需要资料：</strong>' + esc(t.materials) + "</div>"
                    : "") +
                  "</div>"
                : "") +
              "</div></div>"
            );
          })
          .join("") || '<div class="empty">今日暂无预设任务</div>';
    }

    function renderExamGuide() {
      const g = (DATA.dailyPlan && DATA.dailyPlan.exam_guide) || {};
      const stepsHtml = (g.four_step_selection || [])
        .map((s) => '<div class="guide-step"><strong>' + esc(s.step) + "</strong><br/>" + esc(s.detail) + "</div>")
        .join("");
      const sysHtml = (g.target_systems || [])
        .map((s) => '<div class="guide-step"><strong>' + esc(s.name) + "</strong><br/>" + esc(s.why) + "</div>")
        .join("");
      const modHtml = (g.one_prep_three_wins || [])
        .map((m) => '<div class="guide-step"><strong>' + esc(m.module) + '</strong> <span class="badge badge-a">' + esc(m.share) + "</span><br/>" + esc(m.tip) + "</div>")
        .join("");
      const toolHtml = (g.mobile_tools || []).map((t) => "<li>" + esc(t) + "</li>").join("");

      document.getElementById("examGuideContent").innerHTML =
        '<div class="notice-banner" style="background:#eff6ff;border-color:#bfdbfe;border-left-color:#1d4ed8;"><h3 style="color:#1e3a8a;">🎯 你的专属考公/事业编优势画像</h3><div style="font-size:13px;color:#1e293b;">' +
        esc(g.profile_fit || "") +
        "</div></div>" +
        '<div class="guide-grid">' +
        '<div class="guide-card"><h3>一、5 分钟极简选岗 4 步法（彻底告别选岗焦虑）</h3>' +
        stepsHtml +
        "</div>" +
        '<div class="guide-card"><h3>二、武汉/湖北最对口的 6 大体制内系统</h3>' +
        sysHtml +
        "</div>" +
        '<div class="guide-card"><h3>三、「一鱼三吃」备考策略（省考 + 事业编 + 央国企行测通用）</h3>' +
        modHtml +
        "</div>" +
        '<div class="guide-card"><h3>四、手机端高效刷题与网课推荐</h3><ul style="padding-left:18px;font-size:13px;margin:0;">' +
        toolHtml +
        '</ul><div class="job-actions" style="margin-top:12px;"><a class="btn btn-primary" href="https://rst.hubei.gov.cn/hbrsksw/" target="_blank" rel="noopener">直达湖北省人事考试网 ↗</a><a class="btn" href="http://www.whptc.org/" target="_blank" rel="noopener">武汉人事考试院 ↗</a></div></div>' +
        "</div>";
    }

    function renderJobs() {
      const q = document.getElementById("searchInput").value.trim().toLowerCase();
      const tier = document.getElementById("tierFilter").value;
      const region = document.getElementById("regionFilter").value;
      const track = document.getElementById("trackFilter").value;
      const src = document.getElementById("sourceFilter").value;
      const jobKind = document.getElementById("jobKindFilter").value;
      const hideCet6 = document.getElementById("hideCet6").checked;
      const hideApplied = document.getElementById("hideApplied").checked;
      const hideIgnored = document.getElementById("hideIgnored").checked;

      const list = (DATA.jobs || []).filter((j) => {
        if (hideIgnored && userState.ignored[j.id]) return false;
        if (hideApplied && isJobApplied(j)) return false;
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

      document.getElementById("resultCount").textContent = "当前命中 " + list.length + " 岗（总库 " + (DATA.jobs || []).length + " 岗）";
      if (list.length === 0) {
        document.getElementById("jobList").innerHTML = '<div class="empty">当前筛选条件下暂无岗位，请放宽地区或层级。</div>';
        return;
      }

      document.getElementById("jobList").innerHTML = list
        .slice(0, 120)
        .map((j) => {
          const isFav = !!userState.fav[j.id];
          const isApplied = isJobApplied(j);
          const tierClass = j.tier === "A" ? "badge-a" : j.tier === "B" ? "badge-b" : "badge-c";
          const tierText = j.tier === "A" ? "A池·主攻" : j.tier === "B" ? "B池·扩面" : "C池·核验";
          const urgentBadge = j.daysLeft !== null && j.daysLeft >= 0 && j.daysLeft <= 3 ? '<span class="badge badge-urgent">剩 ' + j.daysLeft + " 天</span>" : "";
          const wuhanBadge = j.region === "武汉" ? '<span class="badge badge-a">📍武汉本地</span>' : "";
          const cetBadge = j.englishRisk === "hard" ? '<span class="badge badge-risk">标注CET-6</span>' : '<span class="badge badge-a">CET-4友好</span>';

          return (
            '<article class="job-card ' +
            (isApplied ? "applied" : "") +
            '">' +
            '<div class="job-head"><div class="job-title-wrap">' +
            '<div class="job-company">' +
            esc(j.company) +
            " · " +
            esc(j.orgType) +
            "</div>" +
            '<div class="job-role">' +
            esc(j.role) +
            "</div>" +
            '<div class="badges">' +
            wuhanBadge +
            '<span class="badge ' +
            tierClass +
            '">' +
            tierText +
            "</span>" +
            urgentBadge +
            cetBadge +
            '<span class="badge badge-soft">' +
            esc(j.track) +
            "</span>" +
            '<span class="badge badge-soft">' +
            esc(j.source) +
            "</span></div></div>" +
            '<div class="score-box"><div class="score-num">' +
            esc(j.score) +
            '</div><div class="score-lbl">匹配分</div></div></div>' +
            '<div class="job-meta"><span>📍 ' +
            esc(j.city) +
            "</span><span>🎓 " +
            esc(j.education) +
            "</span><span>💰 " +
            esc(j.salary) +
            "</span><span>📅 " +
            esc(j.publishDate) +
            (j.deadline ? " ｜ 截止：" + esc(j.deadline) : "") +
            "</span></div>" +
            (j.reasons && j.reasons.length ? '<div class="job-reasons"><strong>亮点：</strong>' + esc(j.reasons.join("；")) + "</div>" : "") +
            (j.risks && j.risks.length ? '<div class="job-risks"><strong>提示：</strong>' + esc(j.risks.join("；")) + "</div>" : "") +
            '<div class="job-actions">' +
            '<a class="btn btn-primary" href="' +
            esc(j.url) +
            '" target="_blank" rel="noopener noreferrer">直达官方网申 ↗</a>' +
            '<button class="btn ' +
            (isApplied ? "btn-success" : "") +
            '" data-action="apply" data-id="' +
            esc(j.id) +
            '">' +
            (isApplied ? "✓ 已投递" : "标记已投递") +
            "</button>" +
            '<button class="btn" data-action="fav" data-id="' +
            esc(j.id) +
            '">' +
            (isFav ? "★ 已收藏" : "☆ 收藏") +
            "</button>" +
            '<button class="btn btn-ghost" data-action="ignore" data-id="' +
            esc(j.id) +
            '">忽略</button></div></article>'
          );
        })
        .join("");
    }

    function renderApps() {
      const today = getLocalTodayBj();
      const rows = userApps.map((a, idx) => {
        const closed = ["Offer", "已录用", "已签约", "已结束", "已淘汰", "已拒绝", "放弃"].includes(a.status);
        const staleDays = daysDiff(a.lastUpdate || a.appliedDate, today);
        const staleHtml = closed
          ? '<span class="ok-tag">已闭环</span>'
          : staleDays !== null && staleDays >= 7
          ? '<span class="stale-tag">停滞 ' + staleDays + " 天</span>"
          : '<span class="ok-tag">正常</span>';
        return (
          "<tr><td><strong>" +
          esc(a.company) +
          "</strong><br/>" +
          esc(a.role) +
          "</td><td>" +
          esc(a.city || "-") +
          '</td><td><select data-app-status-idx="' +
          idx +
          '">' +
          ["已投递", "笔试/测评", "面试中", "Offer", "已结束"]
            .map((st) => '<option value="' + st + '" ' + (a.status === st ? "selected" : "") + ">" + st + "</option>")
            .join("") +
          "</select></td><td>投递：" +
          esc(a.appliedDate || "-") +
          "<br/>更新：" +
          esc(a.lastUpdate || "-") +
          "</td><td>" +
          staleHtml +
          "</td><td>" +
          esc(a.todo || "") +
          (a.notes ? "<br/><span style='color:#64748b'>" + esc(a.notes) + "</span>" : "") +
          '</td><td><button class="btn btn-ghost" data-app-delete-idx="' +
          idx +
          '">删除</button></td></tr>'
        );
      });
      document.getElementById("appsTbody").innerHTML = rows.join("") || '<tr><td colspan="7">暂无投递记录</td></tr>';
    }

    function renderLogs() {
      const logs = DATA.runLogs || [];
      document.getElementById("logsTbody").innerHTML =
        logs
          .map((l) => {
            const srcText = (l.sources || []).map((s) => s.source + ":" + s.status + "(" + s.fetched + ")").join(" ｜ ");
            return (
              "<tr><td>" +
              esc(l.runAtBj) +
              "</td><td>" +
              esc(l.durationSec) +
              "s</td><td>" +
              esc(l.rawFetched) +
              "</td><td><strong>" +
              esc(l.total) +
              "</strong> (+" +
              esc(l.newToday) +
              ")</td><td>A:" +
              esc(l.tierA) +
              "/B:" +
              esc(l.tierB) +
              "/C:" +
              esc(l.tierC) +
              "</td><td>" +
              esc(srcText) +
              "</td></tr>"
            );
          })
          .join("") || '<tr><td colspan="6">暂无日志</td></tr>';
    }

    function togglePlanTask(taskId) {
      if (!planChecks[selectedPlanDate]) planChecks[selectedPlanDate] = {};
      const nextVal = !planChecks[selectedPlanDate][taskId];
      planChecks[selectedPlanDate][taskId] = nextVal;
      saveJson(LS_PLAN_KEY, planChecks);
      if (!planTaskMeta[selectedPlanDate]) planTaskMeta[selectedPlanDate] = {};
      if (nextVal) {
        const curPlan = getPlanForDate(selectedPlanDate);
        const taskObj = (curPlan.tasks || []).find((t) => t.id === taskId);
        if (taskObj) {
          planTaskMeta[selectedPlanDate][taskId] = {
            title: taskObj.title,
            cat: taskObj.cat || "",
            time: taskObj.time || "",
            doneAt: getLocalNowBj(),
          };
        }
      } else {
        delete planTaskMeta[selectedPlanDate][taskId];
      }
      saveJson(LS_PLAN_META_KEY, planTaskMeta);
      renderHeaderAndKpis();
      renderDailyPlan();
      scheduleAutoSync();
    }

    function toggleFav(id) {
      userState.fav[id] = !userState.fav[id];
      saveJson(LS_STATE_KEY, userState);
      renderJobs();
    }
    function toggleIgnore(id) {
      userState.ignored[id] = !userState.ignored[id];
      saveJson(LS_STATE_KEY, userState);
      renderJobs();
    }
    function markApplied(id) {
      const job = (DATA.jobs || []).find((j) => j.id === id);
      if (!job) return;
      userState.applied[id] = true;
      saveJson(LS_STATE_KEY, userState);
      const today = getLocalTodayBj();
      if (!userApps.some((a) => a.company === job.company && a.role === job.role)) {
        userApps.unshift({
          id: "app-" + Date.now(),
          company: job.company,
          role: job.role,
          orgType: job.orgType,
          city: job.city,
          status: "已投递",
          appliedDate: today,
          lastUpdate: today,
          todo: "等待初筛/测评通知",
          notes: job.url,
        });
        saveJson(LS_APPS_KEY, userApps);
      }
      renderHeaderAndKpis();
      renderJobs();
      renderApps();
      scheduleAutoSync();
    }

    document.getElementById("planTaskList").addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      const card = e.target.closest(".task-card[data-plan-task]");
      if (card) togglePlanTask(card.dataset.planTask);
    });
    document.getElementById("prevDayBtn").addEventListener("click", () => {
      selectedPlanDate = shiftDate(selectedPlanDate, -1);
      renderDailyPlan();
    });
    document.getElementById("nextDayBtn").addEventListener("click", () => {
      selectedPlanDate = shiftDate(selectedPlanDate, 1);
      renderDailyPlan();
    });
    document.getElementById("todayBtn").addEventListener("click", () => {
      selectedPlanDate = getLocalTodayBj();
      renderDailyPlan();
    });
    document.getElementById("copyProgressBtn").addEventListener("click", copyProgressToClipboard);
    document.getElementById("pushSyncBtn").addEventListener("click", () => pushProgressToGitHub(false));
    document.getElementById("pullSyncBtn").addEventListener("click", pullProgressFromGitHub);
    document.getElementById("toggleSyncCfgBtn").addEventListener("click", () => {
      const drawer = document.getElementById("syncDrawer");
      drawer.classList.toggle("open");
      const inp = document.getElementById("ghTokenInput");
      if (drawer.classList.contains("open") && inp && !inp.value) {
        const cur = getGhToken();
        if (cur) inp.placeholder = "已保存 Token（" + cur.slice(0, 12) + "...），留空保留或粘贴新值替换";
      }
    });
    document.getElementById("saveTokenBtn").addEventListener("click", () => {
      const inp = document.getElementById("ghTokenInput");
      const val = (inp.value || "").trim();
      if (!val) { setSyncStatus("⚠️ 请先粘贴有效 Token", true); return; }
      setGhToken(val);
      inp.value = "";
      document.getElementById("syncDrawer").classList.remove("open");
      refreshSyncUi();
      setSyncStatus("✅ Token 已保存到本机浏览器！现在可以点「⬆️ 同步到 GitHub」");
    });
    document.getElementById("clearTokenBtn").addEventListener("click", () => {
      setGhToken("");
      syncMeta.autoSync = false;
      saveJson(LS_GH_SYNC_META_KEY, syncMeta);
      document.getElementById("ghTokenInput").value = "";
      refreshSyncUi();
      setSyncStatus("🗑️ 已清除本机保存的 Token");
    });
    document.getElementById("autoSyncToggle").addEventListener("change", (e) => {
      syncMeta.autoSync = !!e.target.checked;
      saveJson(LS_GH_SYNC_META_KEY, syncMeta);
      refreshSyncUi();
    });

    document.getElementById("jobList").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      if (btn.dataset.action === "apply") markApplied(btn.dataset.id);
      else if (btn.dataset.action === "fav") toggleFav(btn.dataset.id);
      else if (btn.dataset.action === "ignore") toggleIgnore(btn.dataset.id);
    });
    document.getElementById("appsTbody").addEventListener("change", (e) => {
      const sel = e.target.closest("select[data-app-status-idx]");
      if (!sel) return;
      const idx = Number(sel.dataset.appStatusIdx);
      userApps[idx].status = sel.value;
      userApps[idx].lastUpdate = getLocalTodayBj();
      saveJson(LS_APPS_KEY, userApps);
      renderHeaderAndKpis();
      renderApps();
      scheduleAutoSync();
    });
    document.getElementById("appsTbody").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-app-delete-idx]");
      if (!btn || !confirm("确定删除？")) return;
      const removed = userApps.splice(Number(btn.dataset.appDeleteIdx), 1)[0];
      if (removed) {
        for (const j of DATA.jobs || []) {
          if (normKey(j.company, j.role) === normKey(removed.company, removed.role)) {
            delete userState.applied[j.id];
          }
        }
        saveJson(LS_STATE_KEY, userState);
      }
      saveJson(LS_APPS_KEY, userApps);
      renderHeaderAndKpis();
      renderJobs();
      renderApps();
      scheduleAutoSync();
    });
    document.getElementById("addAppBtn").addEventListener("click", () => {
      const company = document.getElementById("newAppCompany").value.trim();
      const role = document.getElementById("newAppRole").value.trim();
      if (!company || !role) { alert("请填写单位和岗位"); return; }
      const today = getLocalTodayBj();
      userApps.unshift({
        id: "app-" + Date.now(),
        company,
        role,
        orgType: "-",
        city: document.getElementById("newAppCity").value.trim() || "武汉",
        status: document.getElementById("newAppStatus").value,
        appliedDate: today,
        lastUpdate: today,
        todo: document.getElementById("newAppTodo").value.trim() || "等待通知",
        notes: "",
      });
      saveJson(LS_APPS_KEY, userApps);
      document.getElementById("newAppCompany").value = "";
      document.getElementById("newAppRole").value = "";
      document.getElementById("newAppTodo").value = "";
      renderHeaderAndKpis();
      renderApps();
      scheduleAutoSync();
    });
    document.getElementById("exportAppsBtn").addEventListener("click", () => {
      const header = ["单位", "岗位", "城市", "性质", "状态", "投递日", "更新日", "待办", "备注"];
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
      a.download = "2027求职投递台账_" + getLocalTodayBj() + ".csv";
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
    ["searchInput", "tierFilter", "regionFilter", "trackFilter", "sourceFilter", "jobKindFilter", "hideCet6", "hideApplied", "hideIgnored"].forEach((id) => {
      document.getElementById(id).addEventListener("input", renderJobs);
      document.getElementById(id).addEventListener("change", renderJobs);
    });

    async function boot() {
      selectedPlanDate = getLocalTodayBj();
      initApps();
      renderHeaderAndKpis();
      renderDailyPlan();
      refreshSyncUi();
      renderExamGuide();
      renderJobs();
      renderApps();
      renderLogs();
      try {
        if (location.protocol.startsWith("http")) {
          const r = await fetch("./data.json?t=" + Date.now());
          if (r.ok) {
            DATA = await r.json();
            initApps();
            renderHeaderAndKpis();
            renderDailyPlan();
            renderExamGuide();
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

for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  new vm.Script(m[1], { filename: "docs/index.html" });
}
fs.writeFileSync(path.join(DOCS_DIR, "index.html"), html, "utf-8");
console.log(`Built & verified v4.0 mobile command center at ${path.join(DOCS_DIR, "index.html")} (${payload.jobs.length} jobs)`);
