#!/usr/bin/env node
/**
 * 2027届全云端扩面校招监控引擎（零外部依赖，Node 20+）
 * 数据源：
 *  1. 国聘网官方校招 API (gp-api.iguopin.com)
 *  2. 教育部 24365 国家大学生就业服务平台 (www.ncss.cn)
 *  3. 国务院国资委央企招聘专栏 (www.sasac.gov.cn)
 *  4. Bing RSS 官方公告定向抓取 (www.bing.com)
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PROFILE_PATH = path.join(ROOT, "config", "profile.json");
const DATA_DIR = path.join(ROOT, "data");
const JOBS_PATH = path.join(DATA_DIR, "jobs.json");
const RUN_LOG_PATH = path.join(DATA_DIR, "run_log.json");

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function getBeijingNow() {
  const now = new Date();
  const bj = new Date(now.getTime() + 8 * 3600 * 1000);
  const isoDate = bj.toISOString().slice(0, 10);
  const isoTime = bj.toISOString().replace("T", " ").slice(0, 19);
  return { now, bj, isoDate, isoTime };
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
  const res = await fetch(url, {
    ...options,
    headers: { "User-Agent": UA, ...(options.headers || {}) },
    signal: AbortSignal.timeout(timeoutMs),
  });
  return res;
}

// ============================================================
// 规则：排除项、领域匹配、赛道归类、单位性质、风险识别、评分
// ============================================================

const HARD_EXCLUDE_TITLE = [
  "博士后",
  "会计",
  "出纳",
  "审计",
  "法务",
  "律师",
  "税务",
  "财务",
  "临床",
  "护理",
  "护士",
  "医生",
  "医师",
  "药师",
  "厨师",
  "保安",
  "司机",
  "驾驶员",
  "保洁",
  "客服",
  "主播",
  "带货",
  "销售代表",
  "电话销售",
  "房产经纪",
  "房产销售",
  "俄语",
  "日语",
  "法语",
  "西班牙语",
  "英语翻译",
  "平面设计",
  "美工",
  "叉车",
  "焊工",
  "普工",
  "操作工",
  "学前教育",
  "幼师",
  "小学教师",
  "中学教师",
  "辅导员",
  "人事专员",
  "招聘专员",
  "行政前台",
  "区域产品经理",
  "大客户经理",
  "林业",
  "园林绿化",
  "畜牧",
  "兽医",
  "农学",
];

const SITE_CONSTRUCTION_EXCLUDE = [
  "施工员",
  "劳务员",
  "材料员",
  "资料员",
  "现场施工管理",
  "工地现场",
  "常驻工地",
  "海外施工",
  "盾构操作",
  "架子工",
  "测量工",
];

const RESEARCH_OR_HQ_EXEMPT = [
  "研究院",
  "设计院",
  "勘测设计",
  "勘察设计",
  "技术中心",
  "研发",
  "咨询",
  "科研",
  "数值模拟",
  "仿真",
  "总部",
  "数字化",
];

const CORE_DOMAIN_KEYWORDS = [
  "岩土",
  "地下工程",
  "地下空间",
  "地下洞室",
  "隧道",
  "地质工程",
  "工程地质",
  "水文地质",
  "地下水",
  "水文",
  "水利",
  "水工",
  "压气储能",
  "压缩空气储能",
  "抽水蓄能",
  "深地储能",
  "储能",
  "新能源",
  "边坡",
  "地灾",
  "地质灾害",
  "勘察",
  "勘测",
  "矿山",
  "露天矿",
  "采矿",
  "帷幕",
  "数值模拟",
  "有限元",
  "flac",
  "ansys",
  "gms",
  "arcgis",
  "gis",
  "土木水利",
  "岩土设计",
  "基坑",
  "地基",
  "安全监测",
  "工程监测",
  "工程咨询",
  "可行性研究",
  "可研",
  "生态修复",
  "水务",
];

const SECONDARY_DOMAIN_KEYWORDS = [
  "土木工程",
  "土木类",
  "土木",
  "结构工程",
  "桥梁",
  "道路",
  "工程管理",
  "项目管理",
  "技术管理",
  "科研管理",
  "质量管理",
  "安全管理",
  "ehs",
  "管培生",
  "地质",
  "测绘",
  "矿业",
  "能源",
  "电力设计",
  "城投",
  "交投",
  "水投",
];

function classifyTrack(text) {
  const t = text.toLowerCase();
  if (/压气储能|压缩空气储能|抽水蓄能|储能|新能源|风电|光伏|氢能|地热/.test(t)) {
    return "储能/新能源";
  }
  if (/岩土|地下工程|地下空间|地下洞室|隧道|基坑|地基|边坡|围岩/.test(t)) {
    return "岩土/地下/隧道";
  }
  if (/水文|地下水|水利|水工|截水|防洪|水务|水资源/.test(t)) {
    return "水利/水文地质";
  }
  if (/矿山|露天矿|采矿|矿业|地质灾害|地灾|地质勘查|勘察|地勘|物探/.test(t)) {
    return "矿山/地勘/地灾";
  }
  if (/监测|数值模拟|有限元|仿真|flac|ansys|arcgis|数字化|软件|cae|gis/.test(t)) {
    return "仿真/监测/数字化";
  }
  return "工程咨询/技术管理";
}

function classifyOrgType(company, rawNature = "") {
  const c = `${company} ${rawNature}`;
  if (/中科院|科学院|研究所|科研院所|事业单位|地质局|水文局|监测总站|中心/.test(c) && !/有限公司|股份/.test(company)) {
    return "事业单位/科研院所";
  }
  if (
    /中能建|中国能建|电建|中铁|中交|中建|中冶|中煤|国能|国家能源|三峡|华能|大唐|华电|国电投|国核|中广核|中核|中石化|中石油|中海油|南方电网|国家电网|中国黄金|中国有色|国投|招商局|央企/.test(
      c
    )
  ) {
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

function evaluateJob(raw, profile, todayStr) {
  const title = cleanText(raw.role);
  const company = cleanText(raw.company);
  const desc = cleanText(raw.description);
  const major = cleanText(raw.major);
  const edu = cleanText(raw.education);
  const city = cleanText(raw.city) || "全国/待确认";
  const combined = `${company} ${title} ${major} ${desc}`;
  const lower = combined.toLowerCase();
  const titleLower = title.toLowerCase();

  // 1. 截止日期过期检查
  let daysLeft = null;
  if (raw.deadline) {
    daysLeft = daysBetween(todayStr, raw.deadline);
    if (daysLeft !== null && daysLeft < 0) return null;
  }

  // 2. 排除纯博士 / 纯大专 / 明显无关岗位
  if (titleLower.includes("博士后")) return null;
  if (/(^博士$|博士及以上|仅限博士|博士研究生及以上|博士学历)/.test(edu) && !/硕士|本科/.test(edu)) return null;
  if (/博士/.test(title) && !/硕士|硕博|本硕/.test(title + edu)) return null;
  if (/^大专$|^专科$|^中专$/.test(edu)) return null;
  if (/仅限2026届|仅招2026届|2025届|2024届/.test(combined) && !/2027/.test(combined)) return null;

  for (const bad of HARD_EXCLUDE_TITLE) {
    if (titleLower.includes(bad)) return null;
  }

  // 3. 排除常年工地施工一线岗（研究院/设计院/研发/咨询豁免）
  const isExempt = RESEARCH_OR_HQ_EXEMPT.some((k) => `${company} ${title}`.includes(k));
  if (!isExempt) {
    for (const sbad of SITE_CONSTRUCTION_EXCLUDE) {
      if (title.includes(sbad) || (desc.includes(sbad) && /常驻项目|长期驻场|住工地/.test(desc))) {
        return null;
      }
    }
    if (/中建|中铁.*局|中交.*局|水电.*局|葛洲坝/.test(company) && /施工|现场|项目经理助理|安全员|测量/.test(title)) {
      return null;
    }
  }

  // 4. 领域相关性检查
  const coreHits = CORE_DOMAIN_KEYWORDS.filter((k) => lower.includes(k));
  const secHits = SECONDARY_DOMAIN_KEYWORDS.filter((k) => lower.includes(k));
  if (coreHits.length === 0 && secHits.length < 2) return null;

  // 5. 英语（CET-6）与出差/外派识别
  let englishRisk = "none"; // none | prefer | hard
  if (/(cet-?6|英语六级|大学英语六级|六级\s*425|通过六级|具备六级)/.test(lower)) {
    if (/(六级优先|cet-?6优先|六级者优先|英语六级优先)/.test(lower)) {
      englishRisk = "prefer";
    } else {
      englishRisk = "hard";
    }
  }

  let travelRisk = "low"; // low | short_travel | verify_dispatch
  if (/(全国调配|服从全国分配|长期驻外|常驻海外|常年驻现场)/.test(desc)) {
    travelRisk = "verify_dispatch";
  } else if (/(出差|现场踏勘|野外|阶段性驻|项目服务|轮岗|现场技术服务)/.test(desc)) {
    travelRisk = "short_travel";
  }

  // 6. 打分（0-100）
  let score = 38;
  const reasons = [];

  if (coreHits.length > 0) {
    score += Math.min(28, coreHits.length * 8);
    reasons.push(`专业命中：${coreHits.slice(0, 4).join("、")}`);
  } else {
    score += Math.min(14, secHits.length * 5);
    reasons.push(`泛工科匹配：${secHits.slice(0, 3).join("、")}`);
  }

  // 工具与项目高亮加分
  const toolHits = ["flac3d", "flac", "gms", "ansys", "slide", "arcgis", "matlab", "python", "数值模拟", "有限元", "渗流", "帷幕", "封堵", "压气储能", "抽水蓄能"].filter(
    (k) => lower.includes(k)
  );
  if (toolHits.length > 0) {
    score += Math.min(12, toolHits.length * 5);
    reasons.push(`技能/经历高度重合：${toolHits.slice(0, 3).join("、")}`);
  }

  // 学历契合度
  if (/硕士|研究生/.test(edu) || /硕士|研究生/.test(title)) {
    score += 8;
    reasons.push("学历明确匹配硕士");
  } else if (/本科及以上|本硕|不限/.test(edu)) {
    score += 4;
  }

  // 地域加分（全国都看，武汉/湖北优先加分）
  const region = classifyRegion(city);
  if (region === "武汉") {
    score += 10;
    reasons.push("武汉本地优先");
  } else if (region === "湖北(非武汉)") {
    score += 5;
  } else if (["长三角", "珠三角/华南", "成渝/西南", "京津/华北", "华中/西北"].includes(region)) {
    score += 4;
  }

  // 单位类型加分
  const orgType = classifyOrgType(company, raw.orgNature);
  if (/设计院|研究院|勘察|勘测|储能|深地|新能源|地质|矿业|水务|咨询/.test(company)) {
    score += 6;
  }

  // 风险扣分（但不静默丢弃，让用户看到）
  const risks = [];
  if (englishRisk === "hard") {
    score -= 12;
    risks.push("标注CET-6硬要求（建议核实是否机筛，或走线下宣讲/内推）");
  } else if (englishRisk === "prefer") {
    score -= 3;
    risks.push("标注CET-6优先（CET-4仍可投递）");
  }
  if (travelRisk === "verify_dispatch") {
    score -= 10;
    risks.push("含外派/调配表述，投递前请核实驻场比例");
  } else if (travelRisk === "short_travel") {
    risks.push("含短期出差/项目现场服务（非纯工地施工）");
  }
  if (raw.announcementOnly) {
    risks.push("集团/汇总公告线索，请点击直达官网核对具体2027子岗位与截止日期");
  }

  score = Math.max(20, Math.min(98, score));

  // 7. 分池（A: 核心主攻 / B: 扩面可投 / C: 冲刺与需核验）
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
  const fingerprint = makeId(
    `${company.toLowerCase()}|${title.toLowerCase()}|${city.toLowerCase()}|${raw.sourceKey}`
  );

  return {
    id: fingerprint,
    company,
    role: title,
    tier,
    score,
    track,
    orgType,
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
// 数据源 1：国聘网官方校园招聘 API
// ============================================================
async function fetchIGuopin(keywords, todayStr) {
  const results = [];
  const seenJobIds = new Set();
  let okQueries = 0;
  const errors = [];

  for (const kw of keywords) {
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
            page: 1,
            page_size: 20,
            keyword: kw,
            recruitment_type: ["1161T1j6"], // 校园招聘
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
          announcementOnly: false,
        });
      }
      await sleep(180);
    } catch (err) {
      errors.push(`${kw}: ${err.message}`);
    }
  }

  return {
    source: "国聘网（校园招聘API）",
    status: okQueries > 0 ? (errors.length === 0 ? "ok" : "partial") : "failed",
    fetched: results.length,
    okQueries,
    totalQueries: keywords.length,
    errors: errors.slice(0, 5),
    items: results,
  };
}

// ============================================================
// 数据源 2：国家大学生就业服务平台 24365 (ncss.cn)
// ============================================================
async function fetchNcss(keywords, todayStr, keepDaysWindow) {
  const results = [];
  const seenIds = new Set();
  let okQueries = 0;
  const errors = [];

  for (const kw of keywords) {
    try {
      const url = `https://www.ncss.cn/student/jobs/jobslist/ajax/?jobName=${encodeURIComponent(kw)}&limit=20&offset=1`;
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
          description: `高校就业来源：${item.sourcesNameCh || "教育部24365平台"}；专业要求：${item.major || "详见官网"}；招聘人数：${item.headCount || "若干"}`,
          url: `https://www.ncss.cn/student/jobs/${item.jobId}/detail.html`,
          announcementOnly: false,
        });
      }
      await sleep(180);
    } catch (err) {
      errors.push(`${kw}: ${err.message}`);
    }
  }

  return {
    source: "国家大学生就业服务平台（24365）",
    status: okQueries > 0 ? (errors.length === 0 ? "ok" : "partial") : "failed",
    fetched: results.length,
    okQueries,
    totalQueries: keywords.length,
    errors: errors.slice(0, 5),
    items: results,
  };
}

// ============================================================
// 数据源 3：国务院国资委央企招聘栏目 (sasac.gov.cn)
// ============================================================
async function fetchSasac(todayStr) {
  const results = [];
  try {
    const baseUrl = "http://www.sasac.gov.cn/n2588035/n2588325/n2588350/index.html";
    const res = await fetchWithTimeout(baseUrl, {}, 10000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const re = /<a[^>]+href="([^"]+content\.html)"[^>]*title="([^"]+)"/g;
    let m;
    while ((m = re.exec(html)) !== null) {
      const relUrl = m[1];
      const title = cleanText(m[2]);
      if (!/2027|校招|校园|应届|毕业生|招聘/.test(title)) continue;
      if (/社会招聘|社招|公务员|博士招聘/.test(title) && !/校招|校园|应届/.test(title)) continue;
      const fullUrl = new URL(relUrl, baseUrl).href;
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
        description: `国资委官网央企招聘公告：${title}（请点进官网查看土木水利/岩土/地下/储能/工程管理子岗位）`,
        url: fullUrl,
        announcementOnly: true,
      });
    }
    return { source: "国务院国资委央企招聘栏", status: "ok", fetched: results.length, errors: [], items: results };
  } catch (err) {
    return { source: "国务院国资委央企招聘栏", status: "failed", fetched: 0, errors: [err.message], items: [] };
  }
}

// ============================================================
// 数据源 4：Bing RSS 官方招聘公告定向检索
// ============================================================
async function fetchBingRss(queries, todayStr) {
  const results = [];
  const seenLinks = new Set();
  let okQueries = 0;
  const errors = [];

  for (const q of queries) {
    try {
      const url = `https://www.bing.com/search?q=${encodeURIComponent(q)}&format=rss`;
      const res = await fetchWithTimeout(url, { "Accept-Language": "zh-CN,zh;q=0.9" }, 10000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const xml = await res.text();
      okQueries++;
      const items = xml.split("<item>").slice(1);
      for (const rawItem of items) {
        const title = cleanText((rawItem.match(/<title>([\s\S]*?)<\/title>/) || [])[1]);
        const link = cleanText((rawItem.match(/<link>([\s\S]*?)<\/link>/) || [])[1]);
        const desc = cleanText((rawItem.match(/<description>([\s\S]*?)<\/description>/) || [])[1]);
        const pubRaw = cleanText((rawItem.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1]);
        if (!title || !link || seenLinks.has(link)) continue;
        // 排除低质量内容农场、培训机构广告、明显非招聘页面
        if (/知乎|小红书|抖音|bilibili|csdn|百度知道|搜狐|网易新闻|新浪财经|培训|课程|保过/.test(link + title)) {
          continue;
        }
        if (!/招聘|校招|补录|实习|录用|招考|人才引进|宣讲/.test(title + desc)) continue;
        seenLinks.add(link);

        let pubDate = todayStr;
        if (pubRaw) {
          const d = new Date(pubRaw);
          if (!Number.isNaN(d.getTime())) {
            pubDate = new Date(d.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
          }
        }
        results.push({
          sourceKey: "bing_rss",
          sourceLabel: "全网官方公告线索",
          company: title.split(/[_\-—|｜：:]/)[0].slice(0, 32) || "招聘公告",
          role: title.slice(0, 68),
          city: /武汉/.test(title + desc) ? "武汉" : "全国/详见公告",
          education: /硕士|研究生/.test(title + desc) ? "硕士及以上" : "详见公告",
          major: "岩土/地质/水利/储能/工程类",
          salary: "详见公告",
          orgNature: "",
          publishDate: pubDate,
          deadline: "",
          description: desc || title,
          url: link,
          announcementOnly: true,
        });
      }
      await sleep(250);
    } catch (err) {
      errors.push(`${q.slice(0, 24)}: ${err.message}`);
    }
  }

  return {
    source: "全网官方招聘公告定向抓取（RSS）",
    status: okQueries > 0 ? (errors.length === 0 ? "ok" : "partial") : "failed",
    fetched: results.length,
    okQueries,
    totalQueries: queries.length,
    errors: errors.slice(0, 5),
    items: results,
  };
}

// ============================================================
// 可选：Webhook 通知（飞书 / 企业微信，未配置环境变量时跳过）
// ============================================================
async function sendOptionalWebhook(summaryText) {
  const feishu = process.env.FEISHU_WEBHOOK;
  const wecom = process.env.WECOM_WEBHOOK;
  if (feishu) {
    try {
      await fetchWithTimeout(feishu, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ msg_type: "text", content: { text: summaryText } }),
      });
      console.log("Feishu webhook notified.");
    } catch (e) {
      console.warn("Feishu webhook failed:", e.message);
    }
  }
  if (wecom) {
    try {
      await fetchWithTimeout(wecom, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ msgtype: "markdown", markdown: { content: summaryText } }),
      });
      console.log("WeCom webhook notified.");
    } catch (e) {
      console.warn("WeCom webhook failed:", e.message);
    }
  }
}

// ============================================================
// 主流程
// ============================================================
async function main() {
  const startMs = Date.now();
  const { isoDate: todayStr, isoTime: nowBj } = getBeijingNow();
  const profile = JSON.parse(fs.readFileSync(PROFILE_PATH, "utf-8"));

  console.log(`[${nowBj} Asia/Shanghai] Starting broadened 2027 cloud job monitor...`);

  const [igRes, ncssRes, sasacRes, bingRes] = await Promise.all([
    fetchIGuopin(profile.search_queries.iguopin_campus, todayStr),
    fetchNcss(profile.search_queries.ncss_campus, todayStr, profile.scope_rules.keep_days_window || 45),
    fetchSasac(todayStr),
    fetchBingRss(profile.search_queries.bing_rss, todayStr),
  ]);

  const sourceReports = [igRes, ncssRes, sasacRes, bingRes].map(({ items, ...rest }) => rest);
  const rawItems = [...igRes.items, ...ncssRes.items, ...sasacRes.items, ...bingRes.items];

  // 加载历史岗位库（用于去重与识别今日新增）
  let prevMap = new Map();
  if (fs.existsSync(JOBS_PATH)) {
    try {
      const prev = JSON.parse(fs.readFileSync(JOBS_PATH, "utf-8"));
      for (const j of prev.jobs || []) prevMap.set(j.id, j);
    } catch {
      prevMap = new Map();
    }
  }

  // 评估并去重
  const currentMap = new Map();
  for (const raw of rawItems) {
    const evaluated = evaluateJob(raw, profile, todayStr);
    if (!evaluated) continue;
    const existing = currentMap.get(evaluated.id);
    if (!existing || evaluated.score > existing.score) {
      currentMap.set(evaluated.id, evaluated);
    }
  }

  // 合并历史未过期岗位，标记 isNewToday
  const merged = [];
  let newTodayCount = 0;

  for (const [id, job] of currentMap.entries()) {
    const old = prevMap.get(id);
    const firstSeen = old?.firstSeen || todayStr;
    const isNewToday = !old || firstSeen === todayStr;
    if (isNewToday) newTodayCount++;
    merged.push({
      ...job,
      firstSeen,
      lastSeen: todayStr,
      isNewToday,
    });
  }

  // 保留最近 14 天内曾见过且未过期的历史岗位（防止某次接口波动导致岗位闪烁消失）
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

  // 排序：A池 > B池 > C池，然后是否今日新增，再按武汉优先 + 分数降序 + 临近截止优先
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
    urgentCount: merged.filter((j) => j.daysLeft !== null && j.daysLeft >= 0 && j.daysLeft <= 3).length,
    noCet6HardCount: merged.filter((j) => j.englishRisk !== "hard").length,
  };

  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(
    JOBS_PATH,
    JSON.stringify(
      {
        updatedAtBj: nowBj,
        todayBj: todayStr,
        stats,
        sources: sourceReports,
        jobs: merged,
      },
      null,
      2
    ),
    "utf-8"
  );

  // 追加云端运行日志（保留最近 30 次）
  let logs = [];
  if (fs.existsSync(RUN_LOG_PATH)) {
    try {
      logs = JSON.parse(fs.readFileSync(RUN_LOG_PATH, "utf-8"));
    } catch {
      logs = [];
    }
  }
  logs.unshift({
    runAtBj: nowBj,
    durationSec: Number(((Date.now() - startMs) / 1000).toFixed(1)),
    rawFetched: rawItems.length,
    ...stats,
    sources: sourceReports,
  });
  fs.writeFileSync(RUN_LOG_PATH, JSON.stringify(logs.slice(0, 30), null, 2), "utf-8");

  console.log(`Done in ${((Date.now() - startMs) / 1000).toFixed(1)}s:`, stats);
  for (const s of sourceReports) {
    console.log(`  - ${s.source}: ${s.status} (raw=${s.fetched}${s.errors?.length ? ", err=" + s.errors.length : ""})`);
  }

  if (newTodayCount > 0) {
    const top5 = merged
      .filter((j) => j.tier !== "C")
      .slice(0, 5)
      .map((j, i) => `${i + 1}. [${j.tier}池|${j.city}] ${j.company} - ${j.role} (${j.score}分)`)
      .join("\n");
    const pageUrl = process.env.DASHBOARD_URL || "请打开 GitHub Pages 看板查看完整清单";
    await sendOptionalWebhook(
      `【2027校招云端日报 ${todayStr}】\n全量在招 ${stats.total} 岗（今日新增 ${stats.newToday}，A池 ${stats.tierA}，B池 ${stats.tierB}，武汉 ${stats.wuhanCount}）\n\n重点推荐：\n${top5}\n\n网页看板：${pageUrl}`
    );
  }
}

main().catch((err) => {
  console.error("Monitor failed:", err);
  process.exit(1);
});
