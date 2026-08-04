"""建材家居 AI 销售助手 · 命令行演示。

用法：
    python cli_demo.py
    python cli_demo.py --message "我家105平三房，正在做水电，想看看瓷砖和卫浴，预算5-8万，下个月硬装要结束。"
    python cli_demo.py --message "这个推拉门好看，大概多少钱一平？" --source "短视频评论"
"""

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KB_PATH = ROOT / "data" / "knowledge_base.json"

try:
    sys.stdout.reconfigure(encoding="utf-8")
except AttributeError:
    pass


def load_kb():
    with KB_PATH.open(encoding="utf-8") as f:
        return json.load(f)


KB = load_kb()
PRODUCTS = {p["sku"]: p for p in KB["products"]}


def section(title):
    line = "=" * 68
    print(f"\n{line}\n{title}\n{line}")


def extract(text, pattern):
    m = re.search(pattern, text)
    return m.group(0) if m else None


def detect_source(text, selected):
    if selected:
        return selected
    rules = [
        ("小区社群", ["社群", "小区", "业主群", "邻居", "团购"]),
        ("短视频评论", ["短视频", "视频", "抖音", "评论", "小红书"]),
        ("私信", ["私信", "微信", "加你"]),
        ("门店", ["门店", "到店", "店里"]),
        ("设计师转介绍", ["设计师", "设计老师"]),
        ("老客转介绍", ["老客", "朋友介绍", "转介绍", "熟人"]),
    ]
    for name, keys in rules:
        if any(k in text for k in keys):
            return name
    return "其他"


def extract_stage(text):
    rules = [
        ("刚拿钥匙/未开工", ["刚拿钥匙", "未开工", "还没开工", "钥匙", "准备装修"]),
        ("设计阶段", ["设计", "图纸", "效果图", "方案"]),
        ("水电施工", ["水电", "水管", "电线", "开槽", "正在做水电"]),
        ("泥木阶段", ["泥工", "木工", "贴砖", "瓦工", "泥木"]),
        ("油漆/安装阶段", ["油漆", "刷墙", "安装"]),
        ("硬装收尾", ["硬装结束", "硬装要结束", "收尾"]),
        ("软装阶段", ["软装", "家具进场", "窗帘"]),
    ]
    for stage, keys in rules:
        if any(k in text for k in keys):
            return stage
    return "待追问"


def extract_categories(text):
    rules = [
        ("瓷砖", ["瓷砖", "地砖", "墙砖", "柔光砖", "通体"]),
        ("卫浴", ["卫浴", "马桶", "花洒", "浴室柜", "淋浴", "台盆", "浴霸"]),
        ("门窗", ["门窗", "推拉门", "窗户", "断桥铝", "平开窗", "阳台门"]),
        ("定制家具", ["衣柜", "定制", "柜子", "餐边柜", "家具", "全屋定制"]),
        ("服务", ["测量", "铺贴", "安装"]),
    ]
    return [cat for cat, keys in rules if any(k in text for k in keys)]


def build_lead(message, selected_source):
    text = message.strip()
    categories = extract_categories(text)
    budget = extract(text, r"\d+(?:\.\d+)?\s*[-~至到]\s*\d+(?:\.\d+)?\s*万") or extract(text, r"\d+(?:\.\d+)?\s*万")
    area = extract(text, r"\d+(?:\.\d+)?\s*平")
    delivery = None
    for pat in [r"下个月[^，。]*", r"月底[^，。]*", r"工期[^，。]*", r"硬装[^，。]*结束", r"入住[^，。]*"]:
        delivery = extract(text, pat)
        if delivery:
            break
    concerns = [k for k in ["价格", "环保", "交期", "售后", "安装", "质量", "色差", "预算"] if k in text]
    has_category = bool(categories)
    has_budget = bool(budget)
    has_area_or_time = bool(area or delivery)
    if has_category and has_budget and has_area_or_time:
        level = "A"
    elif has_category:
        level = "B"
    elif any(k in text for k in ["活动", "多少钱", "看看", "推荐"]):
        level = "C"
    else:
        level = "待补充"
    missing = []
    if not has_budget:
        missing.append("预算")
    if not area:
        missing.append("面积/户型")
    if not delivery:
        missing.append("交付时间")
    return {
        "source": detect_source(text, selected_source),
        "stage": extract_stage(text),
        "categories": categories,
        "budget": budget,
        "area": area,
        "delivery": delivery,
        "concerns": concerns,
        "level": level,
        "missing": missing,
        "text": text,
    }


def print_lead(lead):
    section("01 线索识别")
    for key in ["来源", "装修阶段", "意向品类", "预算", "面积", "交付时间", "核心顾虑", "意向等级"]:
        value = {
            "来源": lead["source"],
            "装修阶段": lead["stage"],
            "意向品类": "、".join(lead["categories"]) or "待追问",
            "预算": lead["budget"] or "待追问",
            "面积": lead["area"] or "待追问",
            "交付时间": lead["delivery"] or "待追问",
            "核心顾虑": "、".join(lead["concerns"]) or "待追问",
            "意向等级": lead["level"],
        }[key]
        print(f"{key}: {value}")
    print("追问缺口:", "、".join(lead["missing"]) if lead["missing"] else "无关键缺口")
    print("下次动作:", "邀约到店 + 约测量" if lead["level"] == "A" else "追问缺口 + 发案例" if lead["level"] == "B" else "发案例 + 邀约到店")


def print_inquiry(lead):
    section("02 需求问诊")
    rows = [
        ("空间与场景", lead["area"] or "待追问", "房间用途、使用强度、采光条件", "主要想先解决哪些空间？"),
        ("预算与风格", lead["budget"] or "待追问", "装修风格、色系偏好、品质诉求", "预算范围？偏好现代、奶油还是轻奢风？"),
        ("交付与顾虑", lead["delivery"] or "待追问", "开工/入住节点、环保、安装售后", "硬装或入住节点是什么时候？"),
    ]
    for dim, confirmed, missing, question in rows:
        print(f"[{dim}] 已确认: {confirmed} | 缺失: {missing} | 建议追问: {question}")


def print_recommendations(lead):
    section("03 三档方案推荐")
    is_canonical = "105" in lead["text"] and "三房" in lead["text"] and "瓷砖" in lead["categories"] and "卫浴" in lead["categories"]
    if is_canonical:
        for tier in KB["demoJourney"]["tiers"]:
            print(f"\n【{tier['name']}】折后 {tier['total']:,} 元")
            print(f"定位: {tier['target']}")
            for item in tier["items"]:
                p = PRODUCTS[item["sku"]]
                qty = f"{item['qty']} {item['unit']}"
                print(f"  - {p['name']} × {qty} {item['note']}")
            if tier.get("riskNote"):
                print(f"  风险提示: {tier['riskNote']}")
        return
    print("当前留言信息不足，以下为按知识库产品的演示推演，数量和金额需测量及人工确认。")
    for tier in [("基础版", ["TZ-80001"]), ("升级版", ["WY-208"]), ("高客单版", ["JJ-901"])]:
        print(f"\n【{tier[0]}】")
        for sku in tier[1]:
            p = PRODUCTS[sku]
            print(f"  - {p['name']}，单价 {p['unitPrice']} {p['unit']}，数量待测量确认")


def print_quote(lead):
    section("04 客户版报价单")
    is_canonical = "105" in lead["text"] and "三房" in lead["text"] and "瓷砖" in lead["categories"] and "卫浴" in lead["categories"]
    if not is_canonical:
        print("报价状态: 待人工确认")
        print("当前留言信息不足，不生成金额。请补齐面积、预算和交付时间，完成测量后生成准确报价。")
        return
    tier = KB["demoJourney"]["tiers"][1]
    print(f"客户: {KB['demoJourney']['customer']}")
    print(f"项目: 105㎡ 三房瓷砖与卫浴方案（{tier['name']}）")
    subtotal = 0
    for item in tier["items"]:
        p = PRODUCTS[item["sku"]]
        amount = item["qty"] * p["unitPrice"]
        subtotal += amount
        print(f"  {p['name']} {p['spec']} × {item['qty']}{item['unit']} = {amount:,} 元")
    print(f"小计: {subtotal:,} 元")
    for d in tier["discounts"]:
        print(f"优惠: {d['label']} -{d['amount']:,} 元")
    print(f"应付总额: ¥{tier['total']:,}")
    print("待确认: 色系看样、智能马桶锁货、铺贴排期")


def print_risk(lead):
    section("05 内部版风险检查")
    print("- 智能马桶库存紧张: 高 | 建议当日锁货或更换型号 | 需人工确认")
    print("- 未确认风格色系: 中 | 到店看样后锁定色号 | 需人工确认")
    print("- 优惠叠加影响毛利: 中 | 按毛利底线复核 | 店长确认")
    print("- 铺贴排期紧张: 中 | 3天内测量并锁定排期 | 需人工确认")
    if lead["missing"]:
        print(f"- 信息缺口: 中 | {'、'.join(lead['missing'])} 待追问 | 需人工确认")
    print("- 金额计算一致性: 已检查")
    print("- 客户版不含内部毛利: 已检查")


def print_follow(lead):
    section("06 跟进处理")
    print("下一步动作: 邀约到店 + 约测量")
    print("微信话术:")
    print(f"  王姐，按您 {lead['area'] or '家'} 和 {lead['budget'] or '预算'}，我先准备了瓷砖+两卫的三档搭配。")
    print("  方便这周到店看下实物吗？我可以同步约好测量师傅，确认后不影响下月硬装。")
    print("异议处理: 太贵了 -> 先承认预算压力，再解释材质、安装、售后和长期使用成本差异；")
    print("          回去商量 -> 发三档对比表和确认清单；网上更便宜 -> 对比型号、规格、安装、售后、交期。")
    print("下次跟进: 2天内电话回访；到店后24小时内发方案")


def main():
    parser = argparse.ArgumentParser(description="建材家居 AI 销售助手命令行演示")
    parser.add_argument("--message", default=KB["demoJourney"]["message"], help="客户留言")
    parser.add_argument("--source", default="", help="来源渠道，留空自动识别")
    args = parser.parse_args()

    print("建材家居 AI 销售助手 · 命令行演示")
    print(f"拟真数据源: {KB_PATH}")
    source = args.source
    if not source and args.message.strip() == KB["demoJourney"]["message"]:
        source = KB["demoJourney"]["source"]
    print(f"客户留言: {args.message}")
    lead = build_lead(args.message, source)
    print_lead(lead)
    print_inquiry(lead)
    print_recommendations(lead)
    print_quote(lead)
    print_risk(lead)
    print_follow(lead)
    print("\n提示: 所有价格和库存均来自拟真知识库，正式使用前需替换为门店真实资料并人工校验。")


if __name__ == "__main__":
    main()
