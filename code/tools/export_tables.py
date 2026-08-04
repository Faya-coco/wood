import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
DEMO = ROOT / "demo"
KB = json.loads((DATA / "knowledge_base.json").read_text(encoding="utf-8"))


def write_csv(name, headers, rows):
    path = DATA / name
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(headers)
        writer.writerows(rows)
    print("wrote", path.name)


def product_row(p):
    return [
        p["category"],
        p["sku"],
        p["name"],
        p["spec"],
        p["color"],
        p["material"],
        p["priceBand"],
        p["unitPrice"],
        p["unit"],
        "/".join(p["sellingPoints"]),
        "/".join(p["spaces"]),
        p["stockState"],
        p["leadTime"],
        "/".join(p["cases"]),
    ]


write_csv(
    "01_产品知识库.csv",
    ["品类", "型号", "产品名称", "规格", "颜色", "材质", "价格带", "单价", "单位", "卖点", "适用空间", "库存状态", "交期", "案例"],
    [product_row(p) for p in KB["products"]],
)

price_rows = []
for p in KB["products"]:
    rule = next((r for r in KB["priceRules"] if r["scope"] == p["category"]), None)
    price_rows.append(
        [
            p["sku"],
            p["name"],
            p["unitPrice"],
            p["unit"],
            rule["rule"] if rule else "",
            rule["approval"] if rule else "",
            "",
        ]
    )
for r in KB["priceRules"]:
    if r["scope"] in ("整单", "配送"):
        price_rows.append([r["scope"], r["rule"], "", "", r["rule"], r["approval"], "整单级规则"])
write_csv(
    "02_价格表.csv",
    ["SKU", "产品名称", "基础单价", "单位", "折扣规则", "审批规则", "说明"],
    price_rows,
)

write_csv(
    "03_库存表.csv",
    ["SKU", "产品名称", "库存状态", "当前库存", "预计到货", "库龄(天)", "备注"],
    [
        [
            i["sku"],
            next(p["name"] for p in KB["products"] if p["sku"] == i["sku"]),
            i["state"],
            i["stock"] if i["stock"] is not None else "-",
            i["eta"],
            i["ageDays"],
            i["note"],
        ]
        for i in KB["inventory"]
    ],
)

write_csv(
    "04_毛利底线表.csv",
    ["品类", "最低毛利率(%)", "需审批优惠幅度", "说明"],
    [[m["category"], m["minGrossMargin"], m["approvalRule"], m["note"]] for m in KB["margins"]],
)

write_csv(
    "05_客户留言样例.csv",
    ["编号", "意向等级", "来源渠道", "留言内容", "演示用途"],
    [
        [m["id"], m["level"], m["source"], m["text"], "完整客户旅程主样例" if m["id"] == "A1" else "线索识别补充样例"]
        for m in KB["messages"]
    ],
)

write_csv(
    "06_成交丢单案例.csv",
    ["编号", "类型", "小区", "户型", "风格", "品类", "产品组合", "预算", "结果", "复盘"],
    [
        [
            c["id"],
            c["type"],
            c["community"],
            c["layout"],
            c["style"],
            "/".join(c["categories"]),
            c["products"],
            c["budget"],
            c["result"],
            c["review"],
        ]
        for c in KB["cases"]
    ],
)

DEMO.mkdir(exist_ok=True)
(DEMO / "knowledge_base.json").write_text(json.dumps(KB, ensure_ascii=False, indent=2), encoding="utf-8")
(DEMO / "data.js").write_text(
    "window.KNOWLEDGE_BASE = " + json.dumps(KB, ensure_ascii=False, indent=2) + ";\n",
    encoding="utf-8",
)
print("wrote demo/knowledge_base.json and demo/data.js")
