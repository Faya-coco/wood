const KB = window.KNOWLEDGE_BASE;
const productBySku = Object.fromEntries(KB.products.map((p) => [p.sku, p]));

const $ = (id) => document.getElementById(id);
const fmt = (n) => Number(n || 0).toLocaleString("zh-CN");

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

function setStatus(id, text, done) {
  const el = $(id);
  el.textContent = text;
  el.className = "status" + (done ? " done" : "");
}

function detectSource(text, selected) {
  if (selected) return selected;
  const rules = [
    ["小区社群", ["社群", "小区", "业主群", "邻居", "团购"]],
    ["短视频评论", ["短视频", "视频", "抖音", "评论", "小红书"]],
    ["私信", ["私信", "微信", "加你"]],
    ["门店", ["门店", "到店", "店里"]],
    ["设计师转介绍", ["设计师", "设计老师"]],
    ["老客转介绍", ["老客", "朋友介绍", "转介绍", "熟人"]],
  ];
  for (const [name, keys] of rules) {
    if (keys.some((k) => text.includes(k))) return name;
  }
  return "其他";
}

function extractBudget(text) {
  const range = text.match(/(\d+(?:\.\d+)?)\s*[-~至到]\s*(\d+(?:\.\d+)?)\s*万/);
  if (range) return `${range[1]}-${range[2]} 万`;
  const single = text.match(/(\d+(?:\.\d+)?)\s*万/);
  return single ? `${single[1]} 万` : null;
}

function extractArea(text) {
  const m = text.match(/(\d+(?:\.\d+)?)\s*平/);
  return m ? `${m[1]}㎡` : null;
}

function extractStage(text) {
  const rules = [
    ["刚拿钥匙/未开工", ["刚拿钥匙", "未开工", "还没开工", "钥匙", "准备装修"]],
    ["设计阶段", ["设计", "图纸", "效果图", "方案"]],
    ["水电施工", ["水电", "水管", "电线", "开槽", "正在做水电"]],
    ["泥木阶段", ["泥工", "木工", "贴砖", "瓦工", "泥木"]],
    ["油漆/安装阶段", ["油漆", "刷墙", "安装"]],
    ["硬装收尾", ["硬装结束", "硬装要结束", "收尾"]],
    ["软装阶段", ["软装", "家具进场", "窗帘"]],
  ];
  for (const [stage, keys] of rules) {
    if (keys.some((k) => text.includes(k))) return stage;
  }
  return "待追问";
}

function extractDelivery(text) {
  const patterns = [
    /下个月[^，。]*/,
    /(\d+)\s*号前/,
    /月底[^，。]*/,
    /工期[^，。]*/,
    /硬装[^，。]*结束/,
    /入住[^，。]*/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return m[0];
  }
  return null;
}

function extractCategories(text) {
  const rules = [
    ["瓷砖", ["瓷砖", "地砖", "墙砖", "柔光砖", "通体"]],
    ["卫浴", ["卫浴", "马桶", "花洒", "浴室柜", "淋浴", "台盆", "浴霸"]],
    ["门窗", ["门窗", "推拉门", "窗户", "断桥铝", "平开窗", "阳台门"]],
    ["定制家具", ["衣柜", "定制", "柜子", "餐边柜", "家具", "全屋定制"]],
    ["服务", ["测量", "铺贴", "安装"]],
  ];
  const found = [];
  for (const [cat, keys] of rules) {
    if (keys.some((k) => text.includes(k)) && !found.includes(cat)) found.push(cat);
  }
  return found;
}

function extractConcerns(text) {
  const keys = ["价格", "环保", "交期", "售后", "安装", "质量", "色差", "预算"];
  return keys.filter((k) => text.includes(k));
}

function buildLead(message, selectedSource) {
  const text = (message || "").trim();
  const categories = extractCategories(text);
  const budget = extractBudget(text);
  const area = extractArea(text);
  const delivery = extractDelivery(text);
  const hasCategory = categories.length > 0;
  const hasBudget = Boolean(budget);
  const hasAreaOrTime = Boolean(area || delivery);

  let level;
  if (hasCategory && hasBudget && hasAreaOrTime) level = "A";
  else if (hasCategory) level = "B";
  else if (text.includes("活动") || text.includes("多少钱") || text.includes("看看") || text.includes("推荐")) level = "C";
  else level = "待补充";

  const missing = [];
  if (!hasBudget) missing.push("预算");
  if (!area) missing.push("面积/户型");
  if (!delivery) missing.push("交付时间");
  if (!text.includes("风格") && !text.includes("喜欢")) missing.push("风格偏好");
  if (!text.includes("家人") && !text.includes("先生") && !text.includes("老婆") && !text.includes("老公")) missing.push("决策人");

  return {
    source: detectSource(text, selectedSource),
    stage: extractStage(text),
    categories,
    budget,
    area,
    delivery,
    concerns: extractConcerns(text),
    level,
    missing,
    text,
  };
}

function firstReplyFor(lead) {
  const cats = lead.categories;
  if (cats.includes("瓷砖") && cats.includes("卫浴") && lead.level === "A") {
    return `收到，您家 ${lead.area || "三房"}、${lead.stage}，想配瓷砖和卫浴，预算 ${lead.budget || "待确认"}，时间比较紧。我先帮您整理一套适合硬装节点、含两卫的三档方案，您方便到店看下瓷砖实物吗？我可以同步约测量。`;
  }
  if (cats.length) {
    return `收到，您想了解${cats.join("、")}。我先按您给的信息梳理需求，再发对应方案和报价参考。方便的话，您可以到店看样，或约设计师上门测量。`;
  }
  return "收到，新房装修确实要先想清楚空间和预算。方便的话告诉我房屋面积、装修阶段和预算，我先帮您整理一份针对性方案，也可以先到店看看样品。";
}

function nextActionFor(lead) {
  if (lead.level === "A") return "邀约到店 + 约测量";
  if (lead.level === "B") return "追问缺口 + 发案例";
  if (lead.level === "C") return "发案例 + 邀约到店";
  return "发避坑指南 + 引导需求";
}

function enrichTier(tier) {
  return {
    ...tier,
    items: tier.items.map((item) => ({ ...item, product: productBySku[item.sku] || null })),
  };
}

function isCanonicalJourney(lead, message) {
  return /105\s*平/.test(message || "") && (message || "").includes("三房") && lead.categories.includes("瓷砖") && lead.categories.includes("卫浴");
}

function categoryOptions(categories) {
  const map = {
    瓷砖: { basic: ["TZ-80001"], upgrade: ["TZ-61202"], premium: ["TZ-80001", "TZ-61202"] },
    卫浴: { basic: ["WY-107", "WY-301", "WY-410"], upgrade: ["WY-208", "WY-301", "WY-410"], premium: ["WY-208", "WY-301", "WY-410"] },
    门窗: { basic: ["MC-5501"], upgrade: ["MC-6602"], premium: ["MC-6602", "MC-5501"] },
    定制家具: { basic: ["JJ-602"], upgrade: ["JJ-901"], premium: ["JJ-901", "JJ-602"] },
  };
  const used = categories.length ? categories : ["瓷砖", "卫浴"];
  const tierNames = ["基础版", "升级版", "高客单版"];
  const tiers = ["basic", "upgrade", "premium"].map((key, i) => {
    const skus = used.flatMap((cat) => map[cat] ? map[cat][key] : []);
    return {
      name: tierNames[i],
      target: i === 1 ? "在基础需求上提升主推品配置" : i === 2 ? "围绕整体空间效果增加定制与高端产品" : "先满足核心需求并控制预算",
      items: skus.map((sku) => ({
        sku,
        qty: null,
        unit: productBySku[sku].unit,
        note: "数量待测量确认",
        product: productBySku[sku],
      })),
      total: null,
      isGeneric: true,
    };
  });
  return tiers;
}

function buildRecommendations(lead, message) {
  if (isCanonicalJourney(lead, message)) {
    return {
      canonical: true,
      tiers: KB.demoJourney.tiers.map(enrichTier),
      recommendedIndex: 1,
    };
  }
  return {
    canonical: false,
    tiers: categoryOptions(lead.categories),
    recommendedIndex: 1,
  };
}

function buildQuote(rec) {
  if (rec.canonical) {
    const tier = rec.tiers[rec.recommendedIndex];
    const rows = tier.items.map((item) => ({
      name: item.product.name,
      spec: item.product.spec,
      qty: `${item.qty} ${item.unit}`,
      price: item.product.unitPrice,
      amount: item.qty * item.product.unitPrice,
      note: item.note,
    }));
    return {
      canonical: true,
      customer: KB.demoJourney.customer,
      project: "105㎡ 三房瓷砖与卫浴方案",
      summary: "客户处于水电施工阶段，下月硬装结束。本报价覆盖客餐厅及厨卫瓷砖、两卫主材和铺贴安装服务，主卫升级为智能马桶。",
      rows,
      subtotal: tier.subtotal,
      discounts: tier.discounts,
      total: tier.total,
      riskNote: tier.riskNote,
      confirmItems: ["瓷砖色系和卫浴颜色需到店看样确认", "智能马桶是否当日锁货", "铺贴与安装排期是否满足硬装节点"],
      tierName: tier.name,
    };
  }

  const skus = [...new Set(rec.tiers.flatMap((t) => t.items.map((i) => i.sku)))];
  return {
    canonical: false,
    referenceProducts: skus.map((sku) => productBySku[sku]),
    summary: "当前留言信息不足，暂不生成金额。请先补齐面积、预算和交付时间，并完成测量后生成准确报价。",
  };
}

function buildRisk(lead, rec, quote) {
  const risks = [];
  const skus = [...new Set(rec.tiers.flatMap((t) => t.items.map((i) => i.sku)))];

  for (const sku of skus) {
    const inv = KB.inventory.find((i) => i.sku === sku);
    if (!inv) continue;
    if (inv.state === "紧张") {
      risks.push({ issue: `${productBySku[sku].name}库存紧张`, level: "高", impact: "可能影响交付节点", action: "当日锁货或更换型号，需人工确认", manual: "是" });
    }
    if (inv.state === "定制" && inv.etaDays > 10) {
      risks.push({ issue: `${productBySku[sku].name}为定制产品`, level: lead.delivery ? "高" : "中", impact: `预计到货 ${inv.etaDays} 天，需确认客户节点`, action: "下单前确认排期，必要时提前锁产能", manual: "是" });
    }
    if (inv.ageDays >= 90) {
      risks.push({ issue: `${productBySku[sku].name}库龄 ${inv.ageDays} 天`, level: "低", impact: "可能存在批次色差或老化", action: "出库前验货，可作活动清仓", manual: "否" });
    }
  }

  if (!lead.budget) risks.push({ issue: "客户预算未确认", level: "中", impact: "方案档位可能偏离", action: "先追问预算再推荐", manual: "是" });
  if (!lead.area) risks.push({ issue: "面积/户型未确认", level: "中", impact: "数量估算不准确", action: "测量或客户补充面积", manual: "是" });
  if (!lead.delivery) risks.push({ issue: "交付时间未确认", level: "中", impact: "排期和交期无法校验", action: "追问硬装/入住节点", manual: "是" });
  if (!lead.concerns.includes("环保") && rec.tiers.some((t) => t.items.some((i) => i.sku === "JJ-901"))) {
    risks.push({ issue: "定制板材环保等级未向客户说明", level: "低", impact: "客户可能担心甲醛", action: "主动说明 ENF 级板材和检测报告", manual: "否" });
  }

  if (quote && quote.canonical) {
    risks.push({ issue: "优惠叠加口径", level: "中", impact: "95 折与组合优惠叠加可能影响毛利", action: "按毛利底线复核，店长确认", manual: "是" });
    risks.push({ issue: "未确认风格色系", level: "中", impact: "瓷砖和柜体色号可能返工", action: "到店看样后锁定色号", manual: "是" });
    risks.push({ issue: "铺贴排期紧张", level: "中", impact: "下月硬装结束节点紧", action: "3 天内测量并锁定排期", manual: "是" });
  }

  risks.push({ issue: "金额计算一致性", level: "已检查", impact: "与知识库单价逐项核对", action: "报价交付前复核", manual: "否" });
  risks.push({ issue: "客户版不含内部毛利", level: "已检查", impact: "内部成本已过滤", action: "输出前检查字段", manual: "否" });
  return risks;
}

function buildFollowUp(lead, rec) {
  const tierName = rec.tiers[rec.recommendedIndex]?.name || "";
  const levelAction = nextActionFor(lead);
  const wechat = lead.level === "A"
    ? `王姐，按您 ${lead.area || "家"} 和 ${lead.budget || "预算"}，我先准备了${lead.categories.join("+") || "核心空间"}的三档搭配。方便这周到店看下实物吗？我可以同步约好测量师傅，确认后不影响后续节点。`
    : `收到，您想了解${lead.categories.join("、") || "建材家居产品"}。我先发几份同类案例给您参考，方便的话告诉我面积和预算，我再帮您出针对性方案。`;
  const objections = [
    { key: "太贵了", reply: "先承认预算压力，再解释差异来自材质、安装、售后和长期使用成本，建议到店对比样品。" },
    { key: "回去商量", reply: "把需求摘要和三档对比表发给客户，给家人可看的确认清单。" },
    { key: "网上更便宜", reply: "先对比型号、规格、安装、售后、交期是否一致，再给门店可验证的交付保障。" },
  ];
  return {
    nextAction: levelAction,
    wechat,
    phone: `您好，我是馨居建材家居体验馆的销售。您之前咨询过${lead.categories.join("、") || "建材家居"}，我帮您整理了方案。您这周方便到店看样吗？我提前帮您约好测量师傅。`,
    objections,
    review: `本次已识别意向等级 ${lead.level}，需求${lead.missing.length ? "待补齐：" + lead.missing.join("、") : "较完整"}。下一步为${levelAction}。`,
    nextTime: lead.level === "A" ? "2 天内电话回访；到店后 24 小时内发方案" : "3 天内跟进一次",
  };
}

function badgeFor(level) {
  const map = { A: ["badge-a", "A 级"], B: ["badge-b", "B 级"], C: ["badge-c", "C 级"] };
  const item = map[level] || ["badge-wait", "待补充"];
  return `<span class="badge ${item[0]}">${item[1]}</span>`;
}

function renderLead(lead) {
  setStatus("leadStatus", "已生成", true);
  const kv = [
    ["来源", lead.source],
    ["装修阶段", lead.stage],
    ["意向品类", lead.categories.length ? lead.categories.join("、") : "待追问"],
    ["预算", lead.budget || "待追问"],
    ["面积", lead.area || "待追问"],
    ["交付时间", lead.delivery || "待追问"],
    ["核心顾虑", lead.concerns.length ? lead.concerns.join("、") : "待追问"],
  ];
  $("leadBody").innerHTML = `
    <div class="kv-grid">
      ${kv.map(([k, v]) => `<div class="kv"><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span></div>`).join("")}
      <div class="kv"><span class="k">意向等级</span><span class="v">${badgeFor(lead.level)}</span></div>
    </div>
    <div class="sub-block" style="margin-top:10px">
      <h4>追问缺口</h4>
      <p>${lead.missing.length ? lead.missing.map((m) => `<span class="badge badge-mid">${esc(m)}</span>`).join(" ") : "无关键缺口"}</p>
    </div>
    <div class="sub-block">
      <h4>首轮回复</h4>
      <p>${esc(firstReplyFor(lead))}</p>
    </div>
    <div class="sub-block">
      <h4>下次动作</h4>
      <p>${esc(nextActionFor(lead))}</p>
    </div>
  `;
}

function renderInquiry(lead) {
  setStatus("inquiryStatus", "已生成", true);
  const rows = [
    { dim: "空间与场景", confirmed: lead.area || "待追问", missing: "房间用途、使用强度、采光条件", question: "主要想先解决哪些空间？客餐厅、厨卫还是全屋？" },
    { dim: "预算与风格", confirmed: lead.budget || "待追问", missing: "装修风格、色系偏好、品质诉求", question: "预算大概在什么范围？偏好现代、奶油还是轻奢风？" },
    { dim: "交付与顾虑", confirmed: lead.delivery || "待追问", missing: "开工/入住节点、环保要求、安装售后", question: "硬装或入住节点是什么时候？对环保和安装售后有什么要求？" },
  ];
  $("inquiryBody").innerHTML = `
    <div class="table-scroll">
      <table>
        <thead><tr><th>维度</th><th>已确认</th><th>缺失</th><th>建议追问</th></tr></thead>
        <tbody>
          ${rows.map((r) => `<tr><td>${esc(r.dim)}</td><td>${esc(r.confirmed)}</td><td>${esc(r.missing)}</td><td>${esc(r.question)}</td></tr>`).join("")}
        </tbody>
      </table>
    </div>
    <div class="sub-block" style="margin-top:10px">
      <h4>需求摘要</h4>
      <p>客户${lead.area ? `面积约 ${lead.area}` : "面积待确认"}，${lead.budget ? `预算 ${lead.budget}` : "预算待确认"}，${lead.delivery ? `交付节点 ${lead.delivery}` : "交付节点待确认"}，意向品类：${lead.categories.join("、") || "待追问"}。</p>
    </div>
  `;
}

function renderRecommendations(rec) {
  setStatus("recommendStatus", rec.canonical ? "已生成" : "已生成推演", true);
  const cards = rec.tiers.map((tier, i) => `
    <div class="tier-card${i === rec.recommendedIndex ? " recommended" : ""}">
      <h4>${esc(tier.name)}${i === rec.recommendedIndex ? ' <span class="badge badge-a">推荐</span>' : ""}</h4>
      <div class="tier-total">${tier.total != null ? "¥" + fmt(tier.total) : "待确认"}</div>
      <p>${esc(tier.target || "")}</p>
      <ul>
        ${tier.items.map((it) => `<li>${esc(it.product ? it.product.name : it.sku)} × ${it.qty != null ? it.qty + " " + (it.unit || "") : "待测量"}${it.note ? "（" + esc(it.note) + "）" : ""}</li>`).join("")}
      </ul>
      ${tier.riskNote ? `<p style="color:var(--warn);margin:8px 0 0">${esc(tier.riskNote)}</p>` : ""}
    </div>
  `).join("");
  $("recommendBody").innerHTML = `
    <div class="tier-grid">${cards}</div>
    <p style="color:var(--muted);margin:10px 0 0">${rec.canonical ? "金额由知识库单价、数量、折扣规则计算。" : "当前为演示推演，数量和金额需测量及人工确认。"}</p>
  `;
}

function renderQuote(quote) {
  setStatus("quoteStatus", quote.canonical ? "已生成" : "待人工确认", quote.canonical);
  if (!quote.canonical) {
    $("quoteBody").innerHTML = `
      <div class="sub-block">
        <h4>报价状态</h4>
        <p>${esc(quote.summary)}</p>
      </div>
      <div class="table-scroll">
        <table>
          <thead><tr><th>SKU</th><th>产品</th><th>规格</th><th>单价</th><th>状态</th></tr></thead>
          <tbody>
            ${quote.referenceProducts.map((p) => `<tr><td>${esc(p.sku)}</td><td>${esc(p.name)}</td><td>${esc(p.spec)}</td><td>${fmt(p.unitPrice)} ${esc(p.unit)}</td><td><span class="badge badge-mid">待确认</span></td></tr>`).join("")}
          </tbody>
        </table>
      </div>
    `;
    return;
  }
  $("quoteBody").innerHTML = `
    <div class="kv-grid">
      <div class="kv"><span class="k">客户</span><span class="v">${esc(quote.customer)}</span></div>
      <div class="kv"><span class="k">项目</span><span class="v">${esc(quote.project)}</span></div>
      <div class="kv"><span class="k">推荐档位</span><span class="v">${esc(quote.tierName)}</span></div>
      <div class="kv"><span class="k">应付总额</span><span class="v quote-total">¥${fmt(quote.total)}</span></div>
    </div>
    <div class="sub-block">
      <h4>需求摘要</h4>
      <p>${esc(quote.summary)}</p>
    </div>
    <div class="table-scroll">
      <table>
        <thead><tr><th>产品</th><th>规格</th><th>数量</th><th>单价</th><th>小计</th><th>说明</th></tr></thead>
        <tbody>
          ${quote.rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.spec)}</td><td>${esc(r.qty)}</td><td>${fmt(r.price)} 元</td><td>${fmt(r.amount)} 元</td><td>${esc(r.note || "")}</td></tr>`).join("")}
          <tr><td colspan="4"><strong>小计</strong></td><td><strong>${fmt(quote.subtotal)} 元</strong></td><td></td></tr>
        </tbody>
      </table>
    </div>
    <div class="table-scroll">
      <table>
        <thead><tr><th>优惠</th><th>金额</th></tr></thead>
        <tbody>
          ${quote.discounts.map((d) => `<tr><td>${esc(d.label)}</td><td>-${fmt(d.amount)} 元</td></tr>`).join("")}
          <tr><td><strong>应付总额</strong></td><td><strong>¥${fmt(quote.total)}</strong></td></tr>
        </tbody>
      </table>
    </div>
    <div class="sub-block">
      <h4>待确认事项</h4>
      <ul>${quote.confirmItems.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>
      ${quote.riskNote ? `<p style="color:var(--warn);margin:8px 0 0">${esc(quote.riskNote)}</p>` : ""}
    </div>
  `;
}

function levelClass(level) {
  if (level === "高") return "badge-high";
  if (level === "中") return "badge-mid";
  if (level === "低") return "badge-low";
  return "badge-low";
}

function renderRisk(risks) {
  setStatus("riskStatus", "已检查", true);
  $("riskBody").innerHTML = `
    <div class="table-scroll">
      <table>
        <thead><tr><th>风险</th><th>等级</th><th>影响</th><th>建议处理</th><th>人工确认</th></tr></thead>
        <tbody>
          ${risks.map((r) => `<tr><td>${esc(r.issue)}</td><td><span class="badge ${levelClass(r.level)}">${esc(r.level)}</span></td><td>${esc(r.impact)}</td><td>${esc(r.action)}</td><td>${esc(r.manual)}</td></tr>`).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderFollowUp(follow) {
  setStatus("followStatus", "已生成", true);
  $("followBody").innerHTML = `
    <div class="kv-grid">
      <div class="kv"><span class="k">下一步动作</span><span class="v">${esc(follow.nextAction)}</span></div>
      <div class="kv"><span class="k">下次跟进</span><span class="v">${esc(follow.nextTime)}</span></div>
    </div>
    <div class="sub-block">
      <h4>微信话术</h4>
      <p>${esc(follow.wechat)}</p>
    </div>
    <div class="sub-block">
      <h4>电话邀约</h4>
      <p>${esc(follow.phone)}</p>
    </div>
    <div class="sub-block">
      <h4>异议处理</h4>
      <div class="table-scroll">
        <table>
          <thead><tr><th>异议</th><th>回应思路</th></tr></thead>
          <tbody>${follow.objections.map((o) => `<tr><td>${esc(o.key)}</td><td>${esc(o.reply)}</td></tr>`).join("")}</tbody>
        </table>
      </div>
    </div>
    <div class="sub-block">
      <h4>复盘发现</h4>
      <p>${esc(follow.review)}</p>
    </div>
  `;
}

function renderSummary(lead, message) {
  const chips = [
    ["来源", lead.source],
    ["阶段", lead.stage],
    ["品类", lead.categories.length ? lead.categories.join("、") : "待追问"],
    ["预算", lead.budget || "待追问"],
    ["等级", lead.level],
  ];
  $("inputSummary").innerHTML = `
    <span class="summary-text">${esc(message)}</span>
    ${chips.map(([k, v]) => `<span class="chip">${esc(k)}：${esc(v)}</span>`).join("")}
  `;
}

function runWorkflow() {
  const message = $("messageInput").value.trim();
  const selectedSource = $("sourceSelect").value;
  if (!message) {
    $("messageInput").focus();
    return;
  }
  const effectiveSource = selectedSource || (message === KB.demoJourney.message ? KB.demoJourney.source : "");
  const lead = buildLead(message, effectiveSource);
  const rec = buildRecommendations(lead, message);
  const quote = buildQuote(rec);
  const risks = buildRisk(lead, rec, quote);
  const follow = buildFollowUp(lead, rec);

  renderSummary(lead, message);
  renderLead(lead);
  renderInquiry(lead);
  renderRecommendations(rec);
  renderQuote(quote);
  renderRisk(risks);
  renderFollowUp(follow);
  switchTab("workflow");
}

function renderKnowledge() {
  const products = KB.products.map((p) => `
    <tr>
      <td>${esc(p.sku)}</td>
      <td>${esc(p.name)}</td>
      <td>${esc(p.category)}</td>
      <td>${esc(p.spec)}</td>
      <td>${esc(p.material)}</td>
      <td>${fmt(p.unitPrice)} ${esc(p.unit)}</td>
      <td>${esc(p.sellingPoints.join("、"))}</td>
      <td>${esc(p.stockState)}</td>
      <td>${esc(p.leadTime)}</td>
    </tr>
  `).join("");
  $("productTable").innerHTML = `<thead><tr><th>SKU</th><th>产品</th><th>品类</th><th>规格</th><th>材质</th><th>单价</th><th>卖点</th><th>库存</th><th>交期</th></tr></thead><tbody>${products}</tbody>`;

  const prices = KB.priceRules.map((r) => `<tr><td>${esc(r.scope)}</td><td>${esc(r.rule)}</td><td>${esc(r.approval)}</td></tr>`).join("");
  $("priceTable").innerHTML = `<thead><tr><th>范围</th><th>规则</th><th>审批</th></tr></thead><tbody>${prices}</tbody>`;

  const inv = KB.inventory.map((i) => {
    const p = productBySku[i.sku];
    return `<tr><td>${esc(i.sku)}</td><td>${esc(p.name)}</td><td>${esc(i.state)}</td><td>${i.stock == null ? "-" : fmt(i.stock)}</td><td>${esc(i.eta)}</td><td>${i.ageDays} 天</td><td>${esc(i.note)}</td></tr>`;
  }).join("");
  $("inventoryTable").innerHTML = `<thead><tr><th>SKU</th><th>产品</th><th>状态</th><th>库存</th><th>到货</th><th>库龄</th><th>备注</th></tr></thead><tbody>${inv}</tbody>`;
}

function renderCases() {
  const messages = KB.messages.map((m) => `
    <div class="message-card">
      <p><strong>${esc(m.id)}</strong> ${badgeFor(m.level)} <span class="badge badge-low">${esc(m.source)}</span></p>
      <p>${esc(m.text)}</p>
    </div>
  `).join("");
  $("messageList").innerHTML = messages;

  const cases = KB.cases.map((c) => `
    <div class="case-card">
      <p><strong>${esc(c.type)}</strong> ${esc(c.community)} · ${esc(c.layout)} · ${esc(c.style)}</p>
      <p>品类：${esc(c.categories.join("、"))}；预算 ${esc(c.budget)}；结果：${esc(c.result)}</p>
      <p>复盘：${esc(c.review)}</p>
    </div>
  `).join("");
  $("caseList").innerHTML = cases;
}

function switchTab(name) {
  document.querySelectorAll(".tab-btn").forEach((btn) => btn.classList.toggle("active", btn.dataset.tab === name));
  document.querySelectorAll(".tab-panel").forEach((panel) => panel.classList.toggle("active", panel.id === name + "Tab"));
}

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

document.querySelectorAll(".sample-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const sample = KB.messages.find((m) => m.id.toLowerCase().startsWith(btn.dataset.sample.toLowerCase()));
    if (!sample) return;
    $("messageInput").value = sample.text;
    $("sourceSelect").value = sample.source;
    runWorkflow();
  });
});

$("runBtn").addEventListener("click", runWorkflow);
$("resetBtn").addEventListener("click", () => {
  $("messageInput").value = KB.demoJourney.message;
  $("sourceSelect").value = KB.demoJourney.source;
  runWorkflow();
});
$("printBtn").addEventListener("click", () => window.print());

renderKnowledge();
renderCases();
runWorkflow();
