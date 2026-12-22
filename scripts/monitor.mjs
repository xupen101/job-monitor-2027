#!/usr/bin/env node
/**
 * 2027届全云端扩面校招监控引擎 v3.0（零外部依赖，Node 20+）
 * 5大官方/高校数据源：
 *  1. 国聘网官方校招+实习 API (gp-api.iguopin.com，26词×2页)
 *  2. 教育部 24365 国家大学生就业服务平台 (www.ncss.cn，26词)
 *  3. 云就业全国高校联盟岗位库与招聘简章 (ncwu.bysjy.com.cn，20词，含校招+实习)
 *  4. 水利部水利人事招聘考试平台 (www.slrsks.cn，盯紧水利部/长江委2027公开招考)
 *  5. 国务院国资委央企招聘专栏 (www.sasac.gov.cn)
 * 推送通道：飞书 / 企业微信 / Server酱 / PushPlus + 自动生成每日 HTML 邮件早报
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PROFILE_PATH = path.join(ROOT, "config", "profile.json");
const DAILY_PLAN_PATH = path.join(ROOT, "config", "daily_plan.json");
const DATA_DIR = path.join(ROOT, "data");
const JOBS_PATH = path.join(DATA_DIR, "jobs.json");
const RUN_LOG_PATH = path.join(DATA_DIR, "run_log.json");
const DIGEST_HTML_PATH = path.join(DATA_DIR, "daily_digest.html");

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function getBeijingNow() {
  const now = new Date();
  const bj = new Date(now.getTime() + 8 * 3600 * 1000);
  return {
    now,
    bj,
    isoDate: bj.toISOString().slice(0, 10),
    isoTime: bj.toISOString().replace("T", " ").slice(0, 19),
  };
}

function daysBetween(dateStrA, dateStrB) {
  if (!dateStrA || !dateStrB) return null;
  const a = new Date(dateStrA.slice(0, 10) + "T00:00:00Z");
  const b = new Date(dateStrB.slice(0, 10) + "T00:00:00Z");
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  return Math.round((b - a) / 86400000);
}

function cleanText(s) {
  if (!s) return "";
  return String(s)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function makeId(str) {
  return crypto.createHash("sha1").update(str).digest("hex").slice(0, 14);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
  return fetch(url, {
    ...options,
    headers: { "User-Agent": UA, ...(options.headers || {}) },
    signal: AbortSignal.timeout(timeoutMs),
  });
}

// ============================================================
// 过滤、分类、评分规则
// ============================================================
const HARD_EXCLUDE_TITLE = [
  "博士后", "会计", "出纳", "审计", "法务", "律师", "税务", "财务",
  "临床", "护理", "护士", "医生", "医师", "药师", "厨师", "保安",
  "司机", "驾驶员", "保洁", "客服", "主播", "带货", "销售代表",
  "电话销售", "房产经纪", "房产销售", "俄语", "日语", "法语",
  "西班牙语", "英语翻译", "平面设计", "美工", "叉车", "焊工",
  "普工", "操作工", "学前教育", "幼师", "小学教师", "中学教师",
  "辅导员", "人事专员", "招聘专员", "行政前台", "区域产品经理",
  "大客户经理", "林业", "园林绿化", "畜牧", "兽医", "农学",
  "电商", "新媒体运营", "短视频", "剪辑", "前台", "文员",
  "销售经理", "业务员", "置业顾问", "保险", "理财顾问",
];

const SITE_CONSTRUCTION_EXCLUDE = [
  "施工员", "劳务员", "材料员", "资料员", "现场施工管理", "工地现场",
  "常驻工地", "海外施工", "盾构操作", "架子工", "测量工",
];

const RESEARCH_OR_HQ_EXEMPT = [
  "研究院", "设计院", "勘测设计", "勘察设计", "技术中心", "研发",
  "咨询", "科研", "数值模拟", "仿真", "总部", "数字化",
];

const CORE_DOMAIN_KEYWORDS = [
  "岩土", "地下工程", "地下空间", "地下洞室", "隧道", "地质工程",
  "工程地质", "水文地质", "地下水", "水文", "水利", "水工",
  "压气储能", "压缩空气储能", "抽水蓄能", "深地储能", "储能",
  "新能源", "边坡", "地灾", "地质灾害", "勘察", "勘测", "矿山",
  "露天矿", "采矿", "帷幕", "数值模拟", "有限元", "flac", "ansys",
  "gms", "arcgis", "gis", "土木水利", "岩土设计", "基坑", "地基",
  "安全监测", "工程监测", "工程咨询", "可行性研究", "可研",
  "生态修复", "水务",
];

const SECONDARY_DOMAIN_KEYWORDS = [
  "土木工程", "土木类", "土木", "结构工程", "桥梁", "道路",
  "工程管理", "项目管理", "技术管理", "科研管理", "质量管理",
  "安全管理", "ehs", "管培生", "地质", "测绘", "矿业", "能源",
  "电力设计", "城投", "交投", "水投", "环保", "环境工程",
];

function classifyTrack(text) {
  const t = text.toLowerCase();
  if (/压气储能|压缩空气储能|抽水蓄能|储能|新能源|风电|光伏|氢能|地热/.test(t)) return "储能/新能源";
  if (/岩土|地下工程|地下空间|地下洞室|隧道|基坑|地基|边坡|围岩/.test(t)) return "岩土/地下/隧道";
  if (/水文|地下水|水利|水工|截水|防洪|水务|水资源/.test(t)) return "水利/水文地质";
  if (/矿山|露天矿|采矿|矿业|地质灾害|地灾|地质勘查|勘察|地勘|物探|测绘/.test(t)) return "矿山/地勘/地灾";
  if (/监测|数值模拟|有限元|仿真|flac|ansys|arcgis|数字化|软件|cae|gis/.test(t)) return "仿真/监测/数字化";
  return "工程咨询/技术管理";
}

function classifyOrgType(company, rawNature = "") {
  const c = `${company} ${rawNature}`;
  if (/中科院|科学院|研究所|科研院所|事业单位|地质局|水文局|监测总站|水利部|流域/.test(c) && !/有限公司|股份/.test(company)) {
    return "事业单位/科研院所";
  }
  if (/中能建|中国能建|电建|中铁|中交|中建|中冶|中煤|国能|国家能源|三峡|华能|大唐|华电|国电投|国核|中广核|中核|中石化|中石油|中海油|南方电网|国家电网|中国黄金|中国有色|国投|招商局|葛洲坝|中航|中材|央企/.test(c)) {
    return "央企/央企院所";
  }
  if (/省|市|城投|交投|水务|水发|水投|建投|能源集团|地质|勘察院|设计院|设计研究|国企|国有/.test(c)) {
    return "省市国企/设计地勘院";
  }
  return "科技企业/民企/咨询";
}

function classifyRegion(city = "") {
  const c = city || "";
  if (/武汉/.test(c)) return "武汉";
  if (/湖北|宜昌|襄阳|荆州|黄石|十堰|孝感|荆门|黄冈|咸宁|恩施/.test(c)) return "湖北(非武汉)";
  if (/上海|杭州|南京|苏州|合肥|宁波|无锡|常州|嘉兴|温州|徐州|南通|江苏|浙江|安徽/.test(c)) return "长三角";
  if (/广州|深圳|佛山|东莞|珠海|惠州|中山|江门|广东|海南|南宁|广西/.test(c)) return "珠三角/华南";
  if (/成都|重庆|昆明|贵阳|四川|云南|贵州/.test(c)) return "成渝/西南";
  if (/北京|天津|石家庄|雄安|太原|呼和浩特|河北|山西|内蒙/.test(c)) return "京津/华北";
  if (/长沙|郑州|南昌|西安|兰州|湖南|河南|江西|陕西|西北/.test(c)) return "华中/西北";
  if (/青岛|济南|烟台|厦门|福州|沈阳|大连|哈尔滨|长春|山东|福建|辽宁/.test(c)) return "沿海/东北";
  return "全国/多地";
}

function evaluateJob(raw, todayStr) {
  const title = cleanText(raw.role);
  const company = cleanText(raw.company);
  const desc = cleanText(raw.description);
  const major = cleanText(raw.major);
  const edu = cleanText(raw.education);
  const city = cleanText(raw.city) || "全国/待确认";
  if (!title || !company) return null;

  const combined = `${company} ${title} ${major} ${desc}`;
  const lower = combined.toLowerCase();
  const titleLower = title.toLowerCase();

  let daysLeft = null;
  if (raw.deadline) {
    daysLeft = daysBetween(todayStr, raw.deadline);
    if (daysLeft !== null && daysLeft < 0) return null;
  }

  if (titleLower.includes("博士后")) return null;
  if (/(^博士$|博士及以上|仅限博士|博士研究生及以上|博士学历)/.test(edu) && !/硕士|本科/.test(edu)) return null;
  if (/博士/.test(title) && !/硕士|硕博|本硕/.test(title + edu)) return null;
  if (/^大专$|^专科$|^中专$/.test(edu)) return null;
  if (/仅限2026届|仅招2026届|2025届|2024届/.test(combined) && !/2027/.test(combined)) return null;

  for (const bad of HARD_EXCLUDE_TITLE) {
    if (titleLower.includes(bad)) return null;
  }

  const isExempt = RESEARCH_OR_HQ_EXEMPT.some((k) => `${company} ${title}`.includes(k));
  if (!isExempt) {
    for (const sbad of SITE_CONSTRUCTION_EXCLUDE) {
      if (title.includes(sbad) || (desc.includes(sbad) && /常驻项目|长期驻场|住工地/.test(desc))) return null;
    }
    if (/中建|中铁.*局|中交.*局|水电.*局|葛洲坝|一冶/.test(company) && /施工|现场|项目经理助理|安全员|测量|工程技术员/.test(title)) {
      return null;
    }
  }

  const coreHits = CORE_DOMAIN_KEYWORDS.filter((k) => lower.includes(k));
  const secHits = SECONDARY_DOMAIN_KEYWORDS.filter((k) => lower.includes(k));
  if (coreHits.length === 0 && secHits.length < 2) return null;

  let englishRisk = "none";
  if (/(cet-?6|英语六级|大学英语六级|六级\s*425|通过六级|具备六级)/.test(lower)) {
    englishRisk = /(六级优先|cet-?6优先|六级者优先|英语六级优先)/.test(lower) ? "prefer" : "hard";
  }

  let travelRisk = "low";
  if (/(全国调配|服从全国分配|长期驻外|常驻海外|常年驻现场)/.test(desc)) {
    travelRisk = "verify_dispatch";
  } else if (/(出差|现场踏勘|野外|阶段性驻|项目服务|轮岗|现场技术服务)/.test(desc)) {
    travelRisk = "short_travel";
  }

  let score = 38;
  const reasons = [];

  if (coreHits.length > 0) {
    score += Math.min(28, coreHits.length * 8);
    reasons.push(`专业命中：${coreHits.slice(0, 4).join("、")}`);
  } else {
    score += Math.min(14, secHits.length * 5);
    reasons.push(`泛工科匹配：${secHits.slice(0, 3).join("、")}`);
  }

  const toolHits = [
    "flac3d", "flac", "gms", "ansys", "slide", "arcgis", "matlab", "python",
    "数值模拟", "有限元", "渗流", "帷幕", "封堵", "压气储能", "抽水蓄能",
  ].filter((k) => lower.includes(k));
  if (toolHits.length > 0) {
    score += Math.min(12, toolHits.length * 5);
    reasons.push(`技能/经历重合：${toolHits.slice(0, 3).join("、")}`);
  }

  if (/硕士|研究生/.test(edu) || /硕士|研究生/.test(title)) {
    score += 8;
    reasons.push("学历明确匹配硕士");
  } else if (/本科及以上|本硕|不限/.test(edu)) {
    score += 4;
  }

  const region = classifyRegion(city);
  if (region === "武汉") {
    score += 18;
    reasons.push("武汉本地定居绝对优先");
  } else if (region === "湖北(非武汉)") {
    score += 8;
    reasons.push("湖北省内优先");
  } else if (["长三角", "珠三角/华南", "成渝/西南", "京津/华北", "华中/西北"].includes(region)) {
    score += 3;
  }

  const orgType = classifyOrgType(company, raw.orgNature);
  if (/设计院|研究院|勘察|勘测|储能|深地|新能源|地质|矿业|水务|咨询|水利/.test(company)) {
    score += 6;
  }

  const isIntern = Boolean(raw.isIntern) || /实习生|实习岗|寒假实习|春季实习/.test(title);
  if (isIntern) reasons.push("实习机会（可争取转正/补经历）");

  const risks = [];
  if (englishRisk === "hard") {
    score -= 12;
    risks.push("标注CET-6硬要求（可核实是否机筛，或走线下宣讲/内推）");
  } else if (englishRisk === "prefer") {
    score -= 3;
    risks.push("标注CET-6优先（CET-4仍可投递）");
  }
  if (travelRisk === "verify_dispatch") {
    score -= 10;
    risks.push("含外派/调配表述，投递前请核实驻场比例");
  } else if (travelRisk === "short_travel") {
    risks.push("含短期出差/现场服务（非纯工地施工）");
  }
  if (raw.announcementOnly) {
    risks.push("汇总/公告线索，请点击直达官网核对具体2027子岗位与截止日期");
  }

  score = Math.max(20, Math.min(98, score));

  let tier = "B";
  if (raw.announcementOnly || englishRisk === "hard" || travelRisk === "verify_dispatch") {
    tier = "C";
  } else if (score >= 66) {
    tier = "A";
  } else if (score >= 46) {
    tier = "B";
  } else {
    return null;
  }

  const track = classifyTrack(combined);
  // 跨源去重指纹：公司+岗位+城市
  const fingerprint = makeId(`${company.toLowerCase()}|${title.toLowerCase()}|${region}`);

  return {
    id: fingerprint,
    company,
    role: title,
    tier,
    score,
    track,
    orgType,
    isIntern,
    city,
    region,
    education: edu || "本科及以上/详见公告",
    salary: raw.salary || "面议/详见公告",
    major: major || "详见公告",
    publishDate: raw.publishDate || todayStr,
    deadline: raw.deadline || "",
    daysLeft,
    englishRisk,
    travelRisk,
    source: raw.sourceLabel,
    sourceKey: raw.sourceKey,
    url: raw.url,
    reasons,
    risks,
    summary: desc.slice(0, 220) + (desc.length > 220 ? "..." : ""),
    announcementOnly: Boolean(raw.announcementOnly),
  };
}

// ============================================================
// 数据源 1：国聘网（校园招聘 API，26词 × 2页）
// ============================================================
async function fetchIGuopin(keywords, todayStr) {
  const results = [];
  const seenJobIds = new Set();
  let okQueries = 0;
  const errors = [];

  for (const kw of keywords) {
    for (const page of [1, 2]) {
      try {
        const res = await fetchWithTimeout(
          "https://gp-api.iguopin.com/api/jobs/v1/list",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Origin: "https://www.iguopin.com",
              Referer: "https://www.iguopin.com/",
            },
            body: JSON.stringify({
              page,
              page_size: 20,
              keyword: kw,
              recruitment_type: ["1161T1j6"],
            }),
          },
          10000
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        okQueries++;
        const list = json?.data?.list || [];
        for (const item of list) {
          if (!item?.job_id || seenJobIds.has(item.job_id)) continue;
          seenJobIds.add(item.job_id);
          const cities = (item.district_list || [])
            .map((d) => (d.area_cn || "").replace(/^中国-/, "").replace(/-市辖区$/, ""))
            .filter(Boolean);
          const salary =
            item.min_wage && item.max_wage
              ? `${item.min_wage}-${item.max_wage} ${item.wage_unit_cn || "元/月"}`
              : "面议/校招定薪";
          results.push({
            sourceKey: "iguopin",
            sourceLabel: "国聘网（央国企官方）",
            company: item.company_name || item.company_info?.name || "",
            role: item.job_name || "",
            city: cities.slice(0, 3).join("、") || "全国",
            education: item.education_cn || "",
            major: (item.major_cn || []).join("、"),
            salary,
            orgNature: item.company_info?.nature_cn || "",
            publishDate: (item.refresh_time || item.update_time || item.start_time || todayStr).slice(0, 10),
            deadline: item.end_time ? item.end_time.slice(0, 10) : "",
            description: item.contents || "",
            url: `https://www.iguopin.com/job/detail?id=${item.job_id}`,
            isIntern: /实习/.test(item.nature_cn || item.job_name || ""),
            announcementOnly: false,
          });
        }
        if (list.length < 20) break;
        await sleep(120);
      } catch (err) {
        errors.push(`${kw}#p${page}: ${err.message}`);
        break;
      }
    }
  }

  return {
    source: "国聘网（校招API×2页）",
    status: okQueries > 0 ? (errors.length === 0 ? "ok" : "partial") : "failed",
    fetched: results.length,
    errors: errors.slice(0, 5),
    items: results,
  };
}

// ============================================================
// 数据源 2：教育部 24365 国家大学生就业服务平台 (ncss.cn)
// ============================================================
async function fetchNcss(keywords, todayStr, keepDaysWindow) {
  const results = [];
  const seenIds = new Set();
  let okQueries = 0;
  const errors = [];

  for (const kw of keywords) {
    try {
      const url = `https://www.ncss.cn/student/jobs/jobslist/ajax/?jobName=${encodeURIComponent(kw)}&limit=30&offset=1`;
      const res = await fetchWithTimeout(url, { Referer: "https://www.ncss.cn/student/jobs/index.html" }, 10000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      okQueries++;
      const list = json?.data?.list || [];
      for (const item of list) {
        if (!item?.jobId || seenIds.has(item.jobId)) continue;
        seenIds.add(item.jobId);
        const ts = item.updateDate || item.publishDate;
        const pubDate = ts ? new Date(Number(ts) + 8 * 3600 * 1000).toISOString().slice(0, 10) : todayStr;
        const ageDays = daysBetween(pubDate, todayStr);
        if (ageDays !== null && ageDays > keepDaysWindow) continue;
        const salary =
          item.lowMonthPay || item.highMonthPay
            ? `${item.lowMonthPay || "?"}-${item.highMonthPay || "?"}K/月`
            : "面议/详见公告";
        results.push({
          sourceKey: "ncss",
          sourceLabel: "国家24365大学生就业平台",
          company: item.recName || "",
          role: item.jobName || "",
          city: item.areaCodeName || "全国",
          education: item.degreeName || "",
          major: item.major || "",
          salary,
          orgNature: item.recProperty || "",
          publishDate: pubDate,
          deadline: "",
          description: `高校就业来源：${item.sourcesNameCh || "教育部24365"}；专业要求：${item.major || "详见官网"}；招聘人数：${item.headCount || "若干"}`,
          url: `https://www.ncss.cn/student/jobs/${item.jobId}/detail.html`,
          isIntern: /实习/.test(item.jobName || ""),
          announcementOnly: false,
        });
      }
      await sleep(120);
    } catch (err) {
      errors.push(`${kw}: ${err.message}`);
    }
  }

  return {
    source: "国家大学生就业服务平台（24365）",
    status: okQueries > 0 ? (errors.length === 0 ? "ok" : "partial") : "failed",
    fetched: results.length,
    errors: errors.slice(0, 5),
    items: results,
  };
}

// ============================================================
// 数据源 3：云就业全国高校联盟岗位库 + 校招简章 (ncwu.bysjy.com.cn)
// ============================================================
async function fetchBysjy(keywords, todayStr, keepDaysWindow) {
  const results = [];
  const seenIds = new Set();
  let okQueries = 0;
  const errors = [];

  for (const kw of keywords) {
    // 3a. 岗位库 (getjobs)
    try {
      const u = `https://ncwu.bysjy.com.cn/module/getjobs?keyword=${encodeURIComponent(kw)}&start=0&count=25`;
      const res = await fetchWithTimeout(u, {}, 9000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      okQueries++;
      for (const item of json?.data || []) {
        if (!item?.publish_id || item.overdue || seenIds.has("j-" + item.publish_id)) continue;
        seenIds.add("j-" + item.publish_id);
        const pubDate = (item.publish_time || todayStr).slice(0, 10);
        const ageDays = daysBetween(pubDate, todayStr);
        if (ageDays !== null && ageDays > keepDaysWindow) continue;
        results.push({
          sourceKey: "bysjy",
          sourceLabel: "云就业全国高校联盟",
          company: item.company_name || "",
          role: item.job_name || "",
          city: (item.city_name || "全国").replace(/\s+/g, " "),
          education: item.degree_require || "本科及以上",
          major: item.about_major || "",
          salary: item.salary || "面议/详见公告",
          orgNature: item.company_property || "",
          publishDate: pubDate,
          deadline: item.end_time ? item.end_time.slice(0, 10) : "",
          description: `行业：${item.industry_category || "-"}；规模：${item.scale || "-"}；专业：${item.about_major || "详见公告"}；亮点：${item.keywords || ""}`,
          url: `https://ncwu.bysjy.com.cn/detail/job?id=${item.publish_id}`,
          isIntern: String(item.is_practice) === "1" || /实习/.test(item.job_name || ""),
          announcementOnly: false,
        });
      }
      await sleep(100);
    } catch (err) {
      errors.push(`jobs:${kw}: ${err.message}`);
    }

    // 3b. 校招简章 (getonlines)
    try {
      const u2 = `https://ncwu.bysjy.com.cn/module/getonlines?keyword=${encodeURIComponent(kw)}&start=0&count=15`;
      const res2 = await fetchWithTimeout(u2, {}, 9000);
      if (!res2.ok) throw new Error(`HTTP ${res2.status}`);
      const json2 = await res2.json();
      okQueries++;
      for (const item of json2?.data || []) {
        if (!item?.recruitment_id || seenIds.has("o-" + item.recruitment_id)) continue;
        seenIds.add("o-" + item.recruitment_id);
        const pubDate = (item.create_time || todayStr).slice(0, 10);
        const ageDays = daysBetween(pubDate, todayStr);
        if (ageDays !== null && ageDays > keepDaysWindow) continue;
        results.push({
          sourceKey: "bysjy",
          sourceLabel: "云就业高校招聘简章",
          company: item.company_name || "",
          role: item.job_recruitment ? `${item.title}（${item.job_recruitment.slice(0, 40)}）` : item.title || "",
          city: (item.work_city || "全国").slice(0, 24),
          education: item.is_above_master_degree === "1" ? "硕士及以上" : "本科及以上",
          major: item.professionals || "",
          salary: "详见简章",
          orgNature: "",
          publishDate: pubDate,
          deadline: "",
          description: `${item.job_recruitment || ""} ${item.content || ""}`,
          url: `https://ncwu.bysjy.com.cn/detail/online?id=${item.recruitment_id}`,
          isIntern: /实习/.test((item.recruit_type || "") + (item.title || "")),
          announcementOnly: false,
        });
      }
      await sleep(100);
    } catch (err) {
      errors.push(`onlines:${kw}: ${err.message}`);
    }
  }

  return {
    source: "云就业全国高校联盟（岗位+简章）",
    status: okQueries > 0 ? (errors.length === 0 ? "ok" : "partial") : "failed",
    fetched: results.length,
    errors: errors.slice(0, 5),
    items: results,
  };
}

// ============================================================
// 数据源 4：水利部水利人事招聘考试平台 (www.slrsks.cn)
// ============================================================
async function fetchSlrsks(todayStr) {
  const results = [];
  try {
    const res = await fetchWithTimeout("https://www.slrsks.cn/", {}, 10000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const seen = new Set();
    const aMatches = [...html.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];

    // 提取报名截止日期辅助判断是否已过期
    const endDateMatch = html.match(/至\s*(202[67])年(\d{1,2})月(\d{1,2})日/);
    let globalDeadline = "";
    if (endDateMatch) {
      globalDeadline = `${endDateMatch[1]}-${String(endDateMatch[2]).padStart(2, "0")}-${String(endDateMatch[3]).padStart(2, "0")}`;
    }

    for (const m of aMatches) {
      const href = m[1];
      const text = cleanText(m[2]);
      if (!text || text.length < 8) continue;
      if (!/2027|招聘|公开招聘|补录|招录/.test(text)) continue;
      if (/报名时间：/.test(text)) continue;
      const fullUrl = href.startsWith("http") ? href : new URL(href, "https://www.slrsks.cn/").href;
      const key = `${text}|${fullUrl}`;
      if (seen.has(key)) continue;
      seen.add(key);

      // 若页面标注的报名截止日期已过期则跳过，等到 2027 第二批/补录开放会自动抓入
      if (globalDeadline && daysBetween(todayStr, globalDeadline) < 0 && /第一批/.test(text)) {
        continue;
      }

      results.push({
        sourceKey: "slrsks",
        sourceLabel: "水利部人事招聘平台",
        company: "水利部直属单位 / 流域科研院所",
        role: text,
        city: "全国/武汉(长江委等)",
        education: "硕士及以上/详见公告",
        major: "水利工程、土木水利、水文地质、岩土工程",
        salary: "事业单位编制待遇",
        orgNature: "事业单位",
        publishDate: todayStr,
        deadline: globalDeadline,
        description: `水利部官方公开招聘公告：${text}（涵盖长江委、水科院、各流域管理机构与科研事业单位）`,
        url: fullUrl,
        isIntern: false,
        announcementOnly: true,
      });
    }
    return { source: "水利部人事招聘考试平台", status: "ok", fetched: results.length, errors: [], items: results };
  } catch (err) {
    return { source: "水利部人事招聘考试平台", status: "failed", fetched: 0, errors: [err.message], items: [] };
  }
}

// ============================================================
// 数据源 5：国务院国资委央企招聘栏 (sasac.gov.cn)
// ============================================================
async function fetchSasac(todayStr) {
  const results = [];
  try {
    const baseUrl = "http://www.sasac.gov.cn/n2588035/n2588325/n2588350/index.html";
    const res = await fetchWithTimeout(baseUrl, {}, 8000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const re = /<a[^>]+href="([^"]+content\.html)"[^>]*title="([^"]+)"/g;
    let m;
    while ((m = re.exec(html)) !== null) {
      const title = cleanText(m[2]);
      if (!/2027|校招|校园|应届|毕业生|招聘/.test(title)) continue;
      if (/社会招聘|社招|公务员|博士招聘/.test(title) && !/校招|校园|应届/.test(title)) continue;
      results.push({
        sourceKey: "sasac",
        sourceLabel: "国务院国资委官网",
        company: title.replace(/(202\d.*|招聘.*|公开.*)$/, "").trim() || "央企集团",
        role: title,
        city: "全国/多地",
        education: "硕士及以上/详见公告",
        major: "工程/能源/地质/水利/综合（见官网）",
        salary: "央企标准",
        orgNature: "央企",
        publishDate: todayStr,
        deadline: "",
        description: `国资委官网央企招聘公告：${title}`,
        url: new URL(m[1], baseUrl).href,
        isIntern: false,
        announcementOnly: true,
      });
    }
    return { source: "国务院国资委央企招聘栏", status: "ok", fetched: results.length, errors: [], items: results };
  } catch (err) {
    return { source: "国务院国资委央企招聘栏", status: "failed", fetched: 0, errors: [err.message], items: [] };
  }
}

// ============================================================
// 数据源 6：湖北省人事考试网（2027 湖北省考 / 省直事业单位 / 选调生）
// ============================================================
async function fetchHubeiExam(todayStr) {
  const notices = [];
  const baseUrl = "https://rst.hubei.gov.cn/hbrsksw/";
  try {
    const res = await fetchWithTimeout(baseUrl, {}, 10000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const seen = new Set();
    const re = /<a[^>]+href="([^"]+)"[^>]*title="([^"]+)"/g;
    let m;
    while ((m = re.exec(html)) !== null) {
      const title = cleanText(m[2]);
      if (!/2027|2026/.test(title)) continue;
      if (!/公务员|事业|招聘|招录|选调|报名|公告/.test(title)) continue;
      if (/报名人数|三支一扶.*西藏/.test(title)) continue;
      const url = m[1].startsWith("http") ? m[1] : new URL(m[1], baseUrl).href;
      if (seen.has(title)) continue;
      seen.add(title);
      notices.push({
        id: makeId("hbexam|" + title),
        title,
        url,
        source: "湖北省人事考试网",
        checkedAt: todayStr,
      });
    }
    return { source: "湖北省人事考试网（考公/事业编）", status: "ok", fetched: notices.length, errors: [], notices };
  } catch (err) {
    return { source: "湖北省人事考试网（考公/事业编）", status: "failed", fetched: 0, errors: [err.message], notices: [] };
  }
}

// ============================================================
// 数据源 7：中国烟草人才招聘平台（盯紧 2027 湖北中烟 + 湖北省烟草专卖局）
// ============================================================
async function fetchChinaTobacco(todayStr) {
  const notices = [];
  const baseUrl = "http://www.tobacco.gov.cn/gjyc/zpxx/list.shtml";
  try {
    const res = await fetchWithTimeout(baseUrl, {}, 10000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const seen = new Set();
    const re = /<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
    let m;
    while ((m = re.exec(html)) !== null) {
      const title = cleanText(m[2]);
      if (title.length < 8) continue;
      if (!/2027/.test(title)) continue;
      if (!/招聘|招录|公告|补录/.test(title)) continue;
      if (/拟录用|公示/.test(title) && !/招聘公告/.test(title)) continue;
      const url = m[1].startsWith("http") ? m[1] : new URL(m[1], baseUrl).href;
      if (seen.has(title)) continue;
      seen.add(title);
      notices.push({
        id: makeId("tobacco|" + title),
        title: (/湖北/.test(title) ? "🔥【湖北烟草】" : "【中国烟草】") + title,
        url,
        source: "中国烟草人才招聘平台",
        checkedAt: todayStr,
      });
    }
    return { source: "中国烟草人才招聘平台（湖北中烟/省局）", status: "ok", fetched: notices.length, errors: [], notices };
  } catch (err) {
    return { source: "中国烟草人才招聘平台（湖北中烟/省局）", status: "failed", fetched: 0, errors: [err.message], notices: [] };
  }
}

// ============================================================
// 按当前北京时间抽取今日详细行动计划
// ============================================================
function pickTodayPlan(planConfig, todayStr) {
  if (!planConfig) return null;
  const exact = (planConfig.days || []).find((d) => d.date === todayStr);
  if (exact) return exact;
  // 若早于 start_date（如 12-19 晚预览明天）则展示第 1 天
  if (planConfig.days?.length && todayStr < planConfig.days[0].date) {
    return { ...planConfig.days[0], date: todayStr, note: "明日启动预热" };
  }
  const dow = String(new Date(todayStr + "T00:00:00+08:00").getDay());
  const tpl = planConfig.recurring_weekly_template?.[dow];
  return tpl ? { date: todayStr, ...tpl } : null;
}

// ============================================================
// 每日 HTML 邮件早报生成 + 手机 Webhook 推送（顶部放今日详细计划！）
// ============================================================
function buildEmailDigestHtml(todayStr, stats, jobs, examNotices, todayPlan, dashboardUrl) {
  const inTobaccoWindow = todayStr >= "2027-01-05" && todayStr <= "2027-01-25";
  const inHubeiProvWindow = todayStr >= "2027-01-12" && todayStr <= "2027-02-05";
  const urgentAlerts = [];
  if (inTobaccoWindow) {
    urgentAlerts.push(
      `🚨 <strong>【今日必盯 · 湖北烟草 2027 黄金报名窗口】</strong>往年湖北中烟(1月9-18日)与湖北省烟草局(1月13-19日)仅开放 6-7 天！请今天花 30 秒瞄一眼：<a href="http://www.tobacco.gov.cn/gjyc/zpxx/list.shtml" style="color:#b91c1c;font-weight:700;">中国烟草人才招聘平台 ↗</a> ｜ <a href="http://hbgy.tobacco.com.cn/" style="color:#b91c1c;">湖北中烟 ↗</a> ｜ <a href="https://hb.tobacco.gov.cn/portal-web/" style="color:#b91c1c;">湖北烟草局 ↗</a>`
    );
  }
  if (inHubeiProvWindow) {
    urgentAlerts.push(
      `🚨 <strong>【今日必盯 · 2027 湖北省考公告窗口】</strong>请顺手点开 <a href="https://rst.hubei.gov.cn/hbrsksw/" style="color:#b91c1c;font-weight:700;">湖北省人事考试网 ↗</a>，公告一出立刻把职位表发给 Antigravity 10 秒筛出武汉 0859 岗！`
    );
  }
  const urgentHtml = urgentAlerts.length
    ? `<div style="background:#fef2f2;border:2px solid #ef4444;border-radius:8px;padding:10px 14px;margin:10px 0;font-size:13px;color:#991b1b;">${urgentAlerts.join("<br/><br/>")}</div>`
    : "";

  const planHtml = todayPlan
    ? `
    <div style="background:#eff6ff;border:1px solid #bfdbfe;border-left:4px solid #1d4ed8;border-radius:8px;padding:12px 14px;margin:12px 0;">
      <div style="font-size:15px;font-weight:700;color:#1e3a8a;margin-bottom:4px;">📅 今日详细行动清单（${todayStr} · ${todayPlan.phase}）</div>
      <div style="font-size:12px;color:#475569;margin-bottom:8px;">今日重心：${todayPlan.focus}</div>
      ${(todayPlan.tasks || [])
        .map(
          (t) => `
          <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;padding:9px 11px;margin-bottom:7px;">
            <div style="font-size:13px;font-weight:700;color:#0f172a;">[${t.cat}] ${t.time} · ${t.title}</div>
            ${t.skipTip ? `<div style="font-size:12px;color:#9a3412;background:#fff7ed;padding:4px 7px;border-radius:4px;margin-top:4px;">⚡ <strong>工科跳看建议：</strong>${t.skipTip}</div>` : ""}
            ${t.course ? `<div style="font-size:12px;margin-top:4px;">📺 <strong>今日网课：</strong><a href="${t.course.url}" style="color:#1d4ed8;font-weight:600;">${t.course.name} ↗</a></div>` : ""}
            ${t.materials ? `<div style="font-size:12px;color:#047857;margin-top:3px;">📚 <strong>配套资料：</strong>${t.materials}</div>` : ""}
            <div style="font-size:12px;color:#475569;margin-top:3px;">📝 ${t.detail}</div>
          </div>`
        )
        .join("")}
    </div>`
    : "";

  const examHtml =
    examNotices && examNotices.length > 0
      ? `
      <div style="background:#fffbeb;border:1px solid #fde68a;border-left:4px solid #d97706;border-radius:8px;padding:10px 14px;margin:12px 0;">
        <div style="font-size:14px;font-weight:700;color:#92400e;margin-bottom:6px;">🏛️ 湖北省考 / 事业编最新官方动态（湖北省人事考试网）</div>
        <ul style="margin:0;padding-left:18px;font-size:13px;">
          ${examNotices
            .slice(0, 6)
            .map((n) => `<li style="margin-bottom:4px;"><a href="${n.url}" style="color:#1d4ed8;">${n.title}</a></li>`)
            .join("")}
        </ul>
      </div>`
      : "";

  const wuhanTop = jobs.filter((j) => j.region === "武汉" && j.tier !== "C").slice(0, 6);
  const otherA = jobs.filter((j) => j.region !== "武汉" && j.tier === "A").slice(0, 6);
  const displayList = [...wuhanTop, ...otherA].slice(0, 12);
  const rows = displayList
    .map(
      (j, i) => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${i + 1}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;"><strong>${j.tier}池 (${j.score}分)</strong>${j.region === "武汉" ? ' <span style="color:#047857;">[武汉]</span>' : ""}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;"><strong>${j.company}</strong><br/>${j.role}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${j.city}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${j.deadline || j.publishDate}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;"><a href="${j.url}">直达</a></td>
      </tr>`
    )
    .join("");

  return `
  <div style="font-family:Microsoft YaHei,Arial,sans-serif;max-width:760px;margin:0 auto;color:#0f172a;">
    <h2 style="color:#1e3a8a;margin-bottom:6px;">2027 毕业破局每日早报（${todayStr}）</h2>
    <p style="font-size:13px;color:#334155;margin-top:0;">武汉本地 <strong>${stats.wuhanCount}</strong> 岗 ｜ 全量在招 <strong>${stats.total}</strong> 岗（A池 ${stats.tierA} / 无CET-6硬卡 ${stats.noCet6HardCount}）</p>
    <p><a href="${dashboardUrl}" style="display:inline-block;background:#1d4ed8;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold;">📱 打开手机端打卡与求职中控台 ↗</a></p>
    ${urgentHtml}
    ${planHtml}
    ${examHtml}
    <h3 style="color:#0f172a;font-size:15px;margin:14px 0 6px;">💼 武汉优先 & A 池重点岗位精选</h3>
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      <thead>
        <tr style="background:#f1f5f9;text-align:left;">
          <th style="padding:8px;">#</th><th style="padding:8px;">层级</th><th style="padding:8px;">单位与岗位</th><th style="padding:8px;">城市</th><th style="padding:8px;">时间</th><th style="padding:8px;">入口</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <p style="font-size:12px;color:#64748b;margin-top:16px;">本早报由 GitHub Actions 云端定时生成发送，不依赖本地电脑。</p>
  </div>`;
}

async function sendOptionalWebhooks(title, textSummary, htmlDigest) {
  const feishu = process.env.FEISHU_WEBHOOK;
  const wecom = process.env.WECOM_WEBHOOK;
  const serverchan = process.env.SERVERCHAN_KEY;
  const pushplus = process.env.PUSHPLUS_TOKEN;

  if (feishu) {
    try {
      await fetchWithTimeout(feishu, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ msg_type: "text", content: { text: textSummary } }),
      });
      console.log("Feishu notified.");
    } catch (e) { console.warn("Feishu err:", e.message); }
  }
  if (wecom) {
    try {
      await fetchWithTimeout(wecom, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ msgtype: "markdown", markdown: { content: textSummary } }),
      });
      console.log("WeCom notified.");
    } catch (e) { console.warn("WeCom err:", e.message); }
  }
  if (serverchan) {
    try {
      await fetchWithTimeout(`https://sctapi.ftqq.com/${serverchan}.send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, desp: textSummary }),
      });
      console.log("ServerChan notified.");
    } catch (e) { console.warn("ServerChan err:", e.message); }
  }
  if (pushplus) {
    try {
      await fetchWithTimeout("https://www.pushplus.plus/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: pushplus, title, content: htmlDigest, template: "html" }),
      });
      console.log("PushPlus notified.");
    } catch (e) { console.warn("PushPlus err:", e.message); }
  }
}

// ============================================================
// 主流程
// ============================================================
async function main() {
  const startMs = Date.now();
  const { isoDate: todayStr, isoTime: nowBj } = getBeijingNow();
  const profile = JSON.parse(fs.readFileSync(PROFILE_PATH, "utf-8"));
  const keepDays = profile.scope_rules.keep_days_window || 45;

  console.log(`[${nowBj} Asia/Shanghai] Starting v3.0 cloud job monitor...`);

  const [igRes, ncssRes, bysjyRes, slrsksRes, sasacRes, hbExamRes, tobaccoRes] = await Promise.all([
    fetchIGuopin(profile.search_queries.iguopin_campus, todayStr),
    fetchNcss(profile.search_queries.ncss_campus, todayStr, keepDays),
    fetchBysjy(profile.search_queries.bysjy_campus, todayStr, keepDays),
    fetchSlrsks(todayStr),
    fetchSasac(todayStr),
    fetchHubeiExam(todayStr),
    fetchChinaTobacco(todayStr),
  ]);

  const sourceReports = [igRes, ncssRes, bysjyRes, slrsksRes, sasacRes, hbExamRes, tobaccoRes].map(({ items, notices, ...rest }) => rest);
  const rawItems = [...igRes.items, ...ncssRes.items, ...bysjyRes.items, ...slrsksRes.items, ...sasacRes.items];
  let examNotices = [...(tobaccoRes.notices || []), ...(hbExamRes.notices || [])];

  let prevMap = new Map();
  let prevExamNotices = [];
  if (fs.existsSync(JOBS_PATH)) {
    try {
      const prev = JSON.parse(fs.readFileSync(JOBS_PATH, "utf-8"));
      for (const j of prev.jobs || []) prevMap.set(j.id, j);
      prevExamNotices = prev.examNotices || [];
    } catch { prevMap = new Map(); }
  }
  if (examNotices.length === 0 && prevExamNotices.length > 0) {
    examNotices = prevExamNotices;
  }

  const currentMap = new Map();
  for (const raw of rawItems) {
    const evaluated = evaluateJob(raw, todayStr);
    if (!evaluated) continue;
    const existing = currentMap.get(evaluated.id);
    if (!existing || evaluated.score > existing.score) {
      currentMap.set(evaluated.id, evaluated);
    }
  }

  const merged = [];
  let newTodayCount = 0;

  for (const [id, job] of currentMap.entries()) {
    const old = prevMap.get(id);
    const firstSeen = old?.firstSeen || todayStr;
    const isNewToday = !old || firstSeen === todayStr;
    if (isNewToday) newTodayCount++;
    merged.push({ ...job, firstSeen, lastSeen: todayStr, isNewToday });
  }

  for (const [id, old] of prevMap.entries()) {
    if (currentMap.has(id)) continue;
    const daysSinceSeen = daysBetween(old.lastSeen, todayStr);
    if (daysSinceSeen !== null && daysSinceSeen > 14) continue;
    if (old.deadline) {
      const left = daysBetween(todayStr, old.deadline);
      if (left !== null && left < 0) continue;
      old.daysLeft = left;
    }
    merged.push({ ...old, isNewToday: old.firstSeen === todayStr });
  }

  const tierRank = { A: 0, B: 1, C: 2 };
  merged.sort((a, b) => {
    if (tierRank[a.tier] !== tierRank[b.tier]) return tierRank[a.tier] - tierRank[b.tier];
    if (a.isNewToday !== b.isNewToday) return a.isNewToday ? -1 : 1;
    if (a.score !== b.score) return b.score - a.score;
    return (b.publishDate || "").localeCompare(a.publishDate || "");
  });

  const stats = {
    total: merged.length,
    newToday: newTodayCount,
    tierA: merged.filter((j) => j.tier === "A").length,
    tierB: merged.filter((j) => j.tier === "B").length,
    tierC: merged.filter((j) => j.tier === "C").length,
    wuhanCount: merged.filter((j) => j.region === "武汉").length,
    internCount: merged.filter((j) => j.isIntern).length,
    urgentCount: merged.filter((j) => j.daysLeft !== null && j.daysLeft >= 0 && j.daysLeft <= 3).length,
    noCet6HardCount: merged.filter((j) => j.englishRisk !== "hard").length,
  };

  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(
    JOBS_PATH,
    JSON.stringify({ updatedAtBj: nowBj, todayBj: todayStr, stats, sources: sourceReports, examNotices, jobs: merged }, null, 2),
    "utf-8"
  );

  let logs = [];
  if (fs.existsSync(RUN_LOG_PATH)) {
    try { logs = JSON.parse(fs.readFileSync(RUN_LOG_PATH, "utf-8")); } catch { logs = []; }
  }
  logs.unshift({
    runAtBj: nowBj,
    durationSec: Number(((Date.now() - startMs) / 1000).toFixed(1)),
    rawFetched: rawItems.length,
    ...stats,
    sources: sourceReports,
  });
  fs.writeFileSync(RUN_LOG_PATH, JSON.stringify(logs.slice(0, 30), null, 2), "utf-8");

  let planConfig = null;
  try { planConfig = JSON.parse(fs.readFileSync(DAILY_PLAN_PATH, "utf-8")); } catch {}
  const todayPlan = pickTodayPlan(planConfig, todayStr);
  const dashboardUrl = process.env.DASHBOARD_URL || "https://xupen101.github.io/job-monitor-2027/";
  const digestHtml = buildEmailDigestHtml(todayStr, stats, merged, examNotices, todayPlan, dashboardUrl);
  fs.writeFileSync(DIGEST_HTML_PATH, digestHtml, "utf-8");

  console.log(`Done in ${((Date.now() - startMs) / 1000).toFixed(1)}s:`, stats);
  for (const s of sourceReports) {
    console.log(`  - ${s.source}: ${s.status} (raw=${s.fetched}${s.errors?.length ? ", err=" + s.errors.length : ""})`);
  }

  const top8 = merged
    .filter((j) => j.tier !== "C")
    .slice(0, 8)
    .map((j, i) => `${i + 1}. [${j.tier}池|${j.city}] ${j.company} - ${j.role} (${j.score}分)\n   ${j.url}`)
    .join("\n");
  const title = `2027校招云端日报 ${todayStr}（在招${stats.total}｜新增${stats.newToday}）`;
  const textSummary = `【${title}】\nA池 ${stats.tierA} ｜ B池 ${stats.tierB} ｜ 武汉 ${stats.wuhanCount} ｜ 实习 ${stats.internCount} ｜ 无CET-6硬卡 ${stats.noCet6HardCount}\n\n重点推荐：\n${top8}\n\n完整网页看板：${dashboardUrl}`;

  if (newTodayCount > 0 || process.env.FORCE_NOTIFY === "1") {
    await sendOptionalWebhooks(title, textSummary, digestHtml);
  }
}

main().catch((err) => {
  console.error("Monitor failed:", err);
  process.exit(1);
});
