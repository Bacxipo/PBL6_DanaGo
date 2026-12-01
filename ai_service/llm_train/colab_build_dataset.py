#!/usr/bin/env python3
"""
colab_build_dataset.py - Sinh dữ liệu huấn luyện Qwen2.5-3B-Instruct (v6) trên Google Colab.

Pipeline chuẩn Bước 1 -> Bước 4:
  1. Đọc tool_schema.json (5 tools: search_places, search_dining, search_lodging, plan_trip, get_user_profile).
  2. Nạp dữ liệu thật từ destination_AI.csv, dining_AI.csv, lodging_AI.csv.
  3. Sinh đầy đủ các nhóm mẫu:
     - search_places (tra tên riêng, lọc sở thích/khu vực/giá vé)
     - search_dining (tìm quán ăn, nhà hàng, cà phê theo món/quận/giá)
     - search_lodging (tìm khách sạn/homestay/villa theo khu vực/giá/số khách)
     - plan_trip (1 bước có đủ num_days + budget_pp)
     - multi_step: search_places (+ search_lodging) -> plan_trip (truyền đúng selected_ids/lodging_ids thật!)
     - get_user_profile -> search/plan theo hồ sơ
     - no_tool (chào hỏi, ngoài phạm vi)
     - missing_info (thiếu số ngày hoặc ngân sách -> hỏi lại, KHÔNG gọi tool)
  4. (Tuỳ chọn) Paraphrase câu hỏi user bằng Gemini API cho tự nhiên như người thật gõ.
  5. Validate cứng toàn bộ dataset (đúng schema, không bịa ID ở multi-step).
  6. Loại trùng/gần trùng với eval_human.csv, tách train/val theo hash câu hỏi -> xuất llm_train_v6.json & llm_val_v6.json.

Chạy trên Colab:
  python colab_build_dataset.py --data-dir data --schema tool_schema.json --eval-human eval_human.csv --out-dir out_v6
  (Thêm --gemini-key $GEMINI_API_KEY --paraphrase-ratio 0.35 để paraphrase câu hỏi bằng Gemini)
"""
import argparse
import hashlib
import json
import os
import random
import re
import sys
from difflib import SequenceMatcher

import pandas as pd

# Cho phép import trip_planner.py cùng thư mục hoặc thư mục cha
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
import trip_planner as tp


def fmt_vnd(n):
    return f"{int(round(float(n))):,}đ".replace(",", ".")


def normalize_text(s):
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", " ", str(s).lower())).strip()


def run_search_places(df, query, interest_group=None, max_price=None, region=None, top_k=5):
    d = df.copy()
    if interest_group:
        d = d[d["interest_group"] == interest_group]
    if region:
        d = d[d["region"] == region]
    if max_price is not None:
        d = d[d["price_est"] <= max_price]
    words = [w for w in re.split(r"\W+", str(query).lower()) if len(w) > 1]
    if words and len(d):
        d = d.assign(_hit=d["embedding_text"].astype(str).str.lower().apply(lambda t: sum(w in t for w in words)))
        d = d.sort_values(["_hit", "avg_rating", "id"], ascending=[False, False, True])
    else:
        d = d.sort_values(["avg_rating", "id"], ascending=[False, True])
    d = d.head(int(top_k or 5))
    return [
        {
            "id": int(r["id"]),
            "name": str(r["name"]),
            "category": str(r["category"]),
            "district": str(r["district"]),
            "region": str(r["region"]),
            "price": str(r["price_text"]),
            "hours": f"{tp.hm(r['open_time'])} - {tp.hm(r['close_time'])}",
            "rating": float(r["avg_rating"]),
        }
        for _, r in d.iterrows()
    ]


def run_search_dining(df_di, query, type=None, district=None, region=None, price_max=None, top_k=5):
    d = df_di.copy()
    if type:
        d = d[d["type"] == type]
    if district:
        d = d[d["district"].astype(str).str.lower() == str(district).lower()]
    if region:
        d = d[d["region"] == region]
    if price_max is not None:
        d = d[d["price_est"] <= price_max]
    words = [w for w in re.split(r"\W+", str(query).lower()) if len(w) > 1]
    if words and len(d):
        d = d.assign(_hit=d["embedding_text"].astype(str).str.lower().apply(lambda t: sum(w in t for w in words)))
        d = d.sort_values(["_hit", "avg_rating", "id"], ascending=[False, False, True])
    else:
        d = d.sort_values(["avg_rating", "id"], ascending=[False, True])
    d = d.head(int(top_k or 5))
    return [
        {
            "id": int(r["id"]),
            "name": str(r["name"]),
            "type": str(r["type"]),
            "district": str(r["district"]),
            "address": str(r.get("address", "")),
            "dishes": str(r.get("dishes", "")) if pd.notna(r.get("dishes")) else "",
            "price": str(r["price_text"]),
            "hours": f"{r['open_hm']} - {r['close_hm']}",
            "rating": float(r["avg_rating"]),
        }
        for _, r in d.iterrows()
    ]


def run_search_lodging(df_lo, query, region=None, max_price_pp_night=None, max_guests=None, top_k=5):
    d = df_lo.copy()
    if region:
        d = d[d["region"] == region]
    if max_price_pp_night is not None:
        d = d[d["price_pp_night"] <= max_price_pp_night]
    if max_guests is not None:
        d = d[d["max_guests"] >= max_guests]
    words = [w for w in re.split(r"\W+", str(query).lower()) if len(w) > 1]
    text_col = "embedding_text_v2" if "embedding_text_v2" in d.columns else "description"
    if words and len(d):
        d = d.assign(_hit=d[text_col].astype(str).str.lower().apply(lambda t: sum(w in t for w in words)))
        d = d.sort_values(["_hit", "avg_rating", "id"], ascending=[False, False, True])
    else:
        d = d.sort_values(["avg_rating", "id"], ascending=[False, True])
    d = d.head(int(top_k or 5))
    return [
        {
            "id": int(r["id"]),
            "name": str(r["name"]),
            "type": str(r["type"]),
            "district": str(r["district"]),
            "region": str(r["region"]),
            "price_per_night": int(r["price_per_night"]),
            "price_pp_night": int(r["price_pp_night"]),
            "max_guests": int(r["max_guests"]),
            "rating": float(r["avg_rating"]),
        }
        for _, r in d.iterrows()
    ]


def compact_plan_result(plan):
    """Rút gọn kết quả plan_trip để tiết kiệm token khi train Qwen2.5-3B."""
    days_short = []
    for d in plan.get("days", []):
        stops = [
            f"{it['start']}-{it['end']} {it['name']} ({it.get('label', it['type'])})"
            for it in d.get("items", [])
        ]
        days_short.append({
            "day": d["day"],
            "region": d.get("region"),
            "cost_pp": d.get("cost_pp", 0),
            "night": d["night"]["name"] if d.get("night") else None,
            "stops": stops,
        })
    return {
        "num_days": plan["num_days"],
        "budget_pp": plan["budget_pp"],
        "total_cost_pp": plan["total_cost_pp"],
        "budget_left_pp": plan["budget_left_pp"],
        "days": days_short,
    }


def format_plan_answer(plan_short):
    lines = [
        f"Dạ, mình gợi ý lịch trình {plan_short['num_days']} ngày với tổng chi phí ước tính khoảng {fmt_vnd(plan_short['total_cost_pp'])}/người (còn dư {fmt_vnd(max(0, plan_short['budget_left_pp']))}):"
    ]
    for d in plan_short["days"]:
        reg = f" ({d['region']})" if d.get("region") else ""
        lines.append(f"\n**Ngày {d['day']}{reg}** (~{fmt_vnd(d['cost_pp'])}/người):")
        for s in d["stops"][:6]:
            lines.append(f"- {s}")
        if d.get("night"):
            lines.append(f"- Nghỉ đêm tại: {d['night']}")
    lines.append("\nBạn muốn mình điều chỉnh thêm địa điểm hay nơi lưu trú nào không ạ?")
    return "\n".join(lines)


def make_tool_call_msg(name, args):
    return {
        "role": "assistant",
        "content": "",
        "tool_calls": [{"type": "function", "function": {"name": name, "arguments": args}}],
    }


def make_tool_resp_msg(name, data):
    return {
        "role": "tool",
        "name": name,
        "content": json.dumps(data, ensure_ascii=False),
    }


def build_samples(schema, df_dest, df_dining, df_lodging, rng):
    tools = schema["tools"]
    sys_msg = {"role": "system", "content": schema["system_prompt"]}
    samples = []

    def add(msgs, meta):
        samples.append({"tools": tools, "messages": [sys_msg] + msgs, "meta": meta})

    # ------------------------------------------------------------------ 1. search_places (~320 mẫu)
    for _, r in df_dest.sample(min(130, len(df_dest)), random_state=42).iterrows():
        q_templates = [
            f"{r['name']} mở cửa mấy giờ và giá vé sao bạn?",
            f"Cho mình hỏi thông tin vé vào cổng và giờ mở cửa của {r['name']}",
            f"{r['name']} ở đâu vậy bạn, đánh giá thế nào?",
        ]
        u = rng.choice(q_templates)
        args = {"query": str(r["name"])}
        res = run_search_places(df_dest, **args, top_k=3)
        ans = (
            f"Dạ, {r['name']} nằm tại {r['district']} ({r['region']}), thuộc nhóm {r['category']}.\n"
            f"- Giờ mở cửa: {tp.hm(r['open_time'])} - {tp.hm(r['close_time'])}\n"
            f"- Giá vé: {r['price_text']}\n"
            f"- Đánh giá: {r['avg_rating']}/5.0\n"
            f"Bạn có muốn mình thêm điểm này vào lịch trình không ạ?"
        )
        add([{"role": "user", "content": u}, make_tool_call_msg("search_places", args), make_tool_resp_msg("search_places", res), {"role": "assistant", "content": ans}], {"type": "search_places_lookup"})

    place_filter_configs = [
        ("Biển & đảo", "Đà Nẵng nội thành", None, "Gợi ý giúp mình mấy bãi biển đẹp ở Đà Nẵng"),
        ("Biển & đảo", "Hội An - Điện Bàn", 0, "Có bãi biển nào miễn phí ở Hội An không bạn?"),
        ("Văn hóa & lịch sử", "Duy Xuyên - Mỹ Sơn", 150000, "Tìm điểm di tích lịch sử khu Mỹ Sơn giá vé dưới 150k"),
        ("Văn hóa & lịch sử", "Hội An - Điện Bàn", 150000, "Ở Hội An có di tích văn hóa nào vé dưới 150 nghìn không?"),
        ("Thiên nhiên & khám phá", "Hòa Vang - Bà Nà", None, "Mình thích thiên nhiên trekking ở khu Hòa Vang thì đi đâu?"),
        ("Thiên nhiên & khám phá", "Đà Nẵng nội thành", 0, "Tìm nơi ngắm thiên nhiên miễn phí trong nội thành Đà Nẵng"),
        ("Vui chơi & check-in", "Hòa Vang - Bà Nà", 500000, "Khu vui chơi ở Bà Nà - Hòa Vang giá vé dưới 500k"),
        ("Vui chơi & check-in", "Đà Nẵng nội thành", 300000, "Có chỗ vui chơi check-in nào dưới 300k ở Đà Nẵng không?"),
        ("Biển & đảo", "Cù Lao Chàm", None, "Đi Cù Lao Chàm thì nên tham quan chỗ nào đẹp?"),
    ]
    for _ in range(18):
        for ig, reg, mp, prompt_base in place_filter_configs:
            args = {"query": prompt_base[:40], "interest_group": ig, "region": reg}
            if mp is not None:
                args["max_price"] = mp
            res = run_search_places(df_dest, **args, top_k=4)
            if not res:
                continue
            bullets = "\n".join([f"- **{x['name']}** ({x['district']}): {x['price']}, mở cửa {x['hours']} (⭐ {x['rating']})" for x in res[:3]])
            ans = f"Dạ, mình gợi ý một vài điểm phù hợp cho bạn:\n{bullets}"
            add([{"role": "user", "content": prompt_base}, make_tool_call_msg("search_places", args), make_tool_resp_msg("search_places", res), {"role": "assistant", "content": ans}], {"type": "search_places_filter"})

    # ------------------------------------------------------------------ 2. search_dining (~300 mẫu)
    for _, r in df_dining.sample(min(140, len(df_dining)), random_state=43).iterrows():
        dtype = str(r["type"])
        dist = str(r["district"])
        pmax = int(r["price_max"]) if pd.notna(r.get("price_max")) else 100000
        rounded_p = max(30000, ((pmax + 19999) // 20000) * 20000)
        if dtype == "ca_phe":
            u = rng.choice([
                f"Tìm giúp mình quán cà phê {r['name']} ở {dist}",
                f"Cho mình xin thông tin quán cà phê ở {dist} giá dưới {rounded_p // 1000}k",
            ])
            args = {"query": str(r["name"]) if r["name"] in u else f"cà phê {dist}", "type": "ca_phe", "district": dist}
            if "dưới" in u:
                args["price_max"] = rounded_p
        elif dtype == "nha_hang":
            u = rng.choice([
                f"Nhà hàng {r['name']} ở {dist} giá khoảng bao nhiêu?",
                f"Gợi ý nhà hàng ngon ở {dist} tầm dưới {rounded_p // 1000}k mỗi người",
            ])
            args = {"query": str(r["name"]) if r["name"] in u else f"nhà hàng {dist}", "type": "nha_hang", "district": dist}
            if "dưới" in u:
                args["price_max"] = rounded_p
        else:
            u = rng.choice([
                f"Quán {r['name']} ở {dist} có ngon không, giá sao bạn?",
                f"Tìm quán ăn đặc sản địa phương ở {dist} tầm dưới {rounded_p // 1000}k",
            ])
            args = {"query": str(r["name"]) if r["name"] in u else f"quán ăn đặc sản {dist}", "type": "quan_an", "district": dist}
            if "dưới" in u:
                args["price_max"] = rounded_p

        res = run_search_dining(df_dining, **args, top_k=4)
        if not res:
            continue
        bullets = "\n".join([f"- **{x['name']}** ({x['district']}): {x['price']}, mở cửa {x['hours']} (⭐ {x['rating']})" for x in res[:3]])
        ans = f"Dạ, đây là các địa điểm ăn uống phù hợp mình tìm được:\n{bullets}"
        add([{"role": "user", "content": u}, make_tool_call_msg("search_dining", args), make_tool_resp_msg("search_dining", res), {"role": "assistant", "content": ans}], {"type": "search_dining"})

    # ------------------------------------------------------------------ 3. search_lodging (~220 mẫu)
    for _, r in df_lodging.sample(min(100, len(df_lodging)), random_state=44).iterrows():
        reg = str(r["region"])
        g = int(r["max_guests"])
        pp = int(r["price_pp_night"])
        cap_pp = max(200000, ((pp + 99999) // 100000) * 100000)
        mode = rng.choice(["region_price", "guests", "amenity"])
        if mode == "region_price":
            u = f"Tìm {r['type'].lower()} ở {reg} giá dưới {cap_pp // 1000}k mỗi người mỗi đêm"
            args = {"query": f"{r['type']} {reg}", "region": reg, "max_price_pp_night": cap_pp}
        elif mode == "guests":
            u = f"Nhóm mình {g} người cần tìm chỗ nghỉ ở {reg} tầm dưới {cap_pp // 1000}k/người/đêm"
            args = {"query": f"nơi lưu trú {g} người {reg}", "region": reg, "max_guests": g, "max_price_pp_night": cap_pp}
        else:
            u = f"Có {r['type'].lower()} nào ở {reg} có hồ bơi hoặc gần biển cho {g} người không?"
            args = {"query": f"{r['type']} hồ bơi gần biển", "region": reg, "max_guests": g}

        res = run_search_lodging(df_lodging, **args, top_k=4)
        if not res:
            continue
        bullets = "\n".join([f"- **{x['name']}** ({x['type']}, {x['district']}): ~{fmt_vnd(x['price_pp_night'])}/người/đêm (tối đa {x['max_guests']} khách, ⭐ {x['rating']})" for x in res[:3]])
        ans = f"Dạ, mình gợi ý một số nơi lưu trú phù hợp cho bạn:\n{bullets}"
        add([{"role": "user", "content": u}, make_tool_call_msg("search_lodging", args), make_tool_resp_msg("search_lodging", res), {"role": "assistant", "content": ans}], {"type": "search_lodging"})

    # ------------------------------------------------------------------ 4. plan_trip (1 bước - ~160 mẫu)
    plan_configs = [
        (2, 2000000, ["Biển & đảo", "Ẩm thực"], "Đà Nẵng nội thành"),
        (3, 3500000, ["Biển & đảo", "Văn hóa & lịch sử"], "Đà Nẵng nội thành"),
        (2, 2500000, ["Văn hóa & lịch sử", "Ẩm thực"], "Hội An - Điện Bàn"),
        (1, 1500000, ["Vui chơi & check-in"], "Hòa Vang - Bà Nà"),
        (3, 4000000, ["Thiên nhiên & khám phá", "Biển & đảo"], None),
        (4, 5000000, ["Biển & đảo", "Văn hóa & lịch sử", "Vui chơi & check-in"], None),
    ]
    for _ in range(25):
        nd, bpp, intrs, reg = rng.choice(plan_configs)
        reg_txt = f" ở {reg}" if reg else " Đà Nẵng - Hội An"
        int_txt = ", ".join(intrs)
        u = rng.choice([
            f"Lập giúp mình lịch trình {nd} ngày{reg_txt}, ngân sách {bpp // 1000000 if bpp % 1000000 == 0 else bpp / 1000000} triệu/người, thích {int_txt.lower()}",
            f"Xếp lịch đi chơi {nd} ngày{reg_txt} tầm {fmt_vnd(bpp)} mỗi người theo hướng {int_txt.lower()}",
        ])
        args = {"num_days": nd, "budget_pp": bpp, "interests": intrs}
        if reg:
            args["region"] = reg
        plan_full = tp.make_plan(df_dest, nd, bpp, intrs, reg, lodging_df=df_lodging, dining_df=df_dining, randomize=True)
        plan_short = compact_plan_result(plan_full)
        add([{"role": "user", "content": u}, make_tool_call_msg("plan_trip", args), make_tool_resp_msg("plan_trip", plan_short), {"role": "assistant", "content": format_plan_answer(plan_short)}], {"type": "plan_trip_single"})

    # ------------------------------------------------------------------ 5. MULTI-STEP: search_places (+ search_lodging) -> plan_trip (~120 mẫu)
    # Bảo đảm selected_ids và lodging_ids lấy 100% từ kết quả tool trước đó!
    for _ in range(120):
        reg = rng.choice(["Đà Nẵng nội thành", "Hội An - Điện Bàn"])
        nd = rng.choice([2, 3])
        bpp = rng.choice([2500000, 3500000, 4500000])
        ig = rng.choice(["Biển & đảo", "Văn hóa & lịch sử", "Vui chơi & check-in"])
        with_lodging = rng.random() < 0.5

        if with_lodging:
            u = f"Tìm giúp mình điểm {ig.lower()} và khách sạn gần biển ở {reg}, rồi xếp luôn lịch trình {nd} ngày ngân sách {fmt_vnd(bpp)}/người nhé"
        else:
            u = f"Tìm giúp mình vài điểm {ig.lower()} nổi bật ở {reg} rồi tạo lịch trình {nd} ngày với kinh phí {fmt_vnd(bpp)} mỗi người"

        sp_args = {"query": f"{ig} {reg}", "interest_group": ig, "region": reg, "top_k": 4}
        sp_res = run_search_places(df_dest, **sp_args)
        if not sp_res:
            continue
        chosen_place_ids = [x["id"] for x in sp_res[:2]]

        msgs = [
            {"role": "user", "content": u},
            make_tool_call_msg("search_places", sp_args),
            make_tool_resp_msg("search_places", sp_res),
        ]

        chosen_lodging_ids = []
        if with_lodging:
            sl_args = {"query": f"khách sạn gần biển {reg}", "region": reg, "max_price_pp_night": 700000, "top_k": 3}
            sl_res = run_search_lodging(df_lodging, **sl_args)
            if sl_res:
                chosen_lodging_ids = [sl_res[0]["id"]]
                msgs.append(make_tool_call_msg("search_lodging", sl_args))
                msgs.append(make_tool_resp_msg("search_lodging", sl_res))

        pt_args = {"num_days": nd, "budget_pp": bpp, "interests": [ig], "region": reg, "selected_ids": chosen_place_ids}
        if chosen_lodging_ids:
            pt_args["lodging_ids"] = chosen_lodging_ids

        plan_full = tp.make_plan(
            df_dest, nd, bpp, [ig], reg,
            selected_ids=chosen_place_ids,
            lodging_df=df_lodging,
            lodging_ids=chosen_lodging_ids,
            dining_df=df_dining,
            randomize=True,
        )
        plan_short = compact_plan_result(plan_full)
        msgs.append(make_tool_call_msg("plan_trip", pt_args))
        msgs.append(make_tool_resp_msg("plan_trip", plan_short))
        msgs.append({"role": "assistant", "content": format_plan_answer(plan_short)})
        add(msgs, {"type": "multi_step_search_plan"})

    # ------------------------------------------------------------------ 6. get_user_profile (~80 mẫu)
    profile_prompts = [
        "Gợi ý giúp mình chỗ đi chơi hợp với sở thích của mình",
        "Cuối tuần này mình nên đi đâu cho đúng gu của mình nhỉ?",
        "Lên lịch trình 2 ngày như mọi khi giúp mình nhé",
        "Tìm địa điểm du lịch Đà Nẵng theo hồ sơ đã lưu của mình",
    ]
    for _ in range(20):
        for u in profile_prompts:
            prof = {"interests": rng.sample(["Biển & đảo", "Văn hóa & lịch sử", "Thiên nhiên & khám phá", "Vui chơi & check-in"], 2), "typical_budget_per_day": rng.choice([800000, 1200000, 1500000])}
            ig0 = prof["interests"][0]
            sp_args = {"query": f"điểm {ig0} Đà Nẵng", "interest_group": ig0, "top_k": 3}
            sp_res = run_search_places(df_dest, **sp_args)
            bullets = "\n".join([f"- **{x['name']}** ({x['district']}): {x['price']} (⭐ {x['rating']})" for x in sp_res])
            ans = f"Dựa theo sở thích {ig0} bạn đã lưu, mình gợi ý:\n{bullets}"
            add([
                {"role": "user", "content": u},
                make_tool_call_msg("get_user_profile", {}),
                make_tool_resp_msg("get_user_profile", prof),
                make_tool_call_msg("search_places", sp_args),
                make_tool_resp_msg("search_places", sp_res),
                {"role": "assistant", "content": ans},
            ], {"type": "get_user_profile"})

    # ------------------------------------------------------------------ 7. NO TOOL: Chào hỏi, Ngoài phạm vi, Thiếu thông tin (~150 mẫu)
    no_tool_pairs = [
        ("Xin chào DanaGO!", "Chào bạn! Mình là DanaGO, trợ lý du lịch Đà Nẵng – Quảng Nam. Bạn cần tìm điểm tham quan, quán ăn, khách sạn hay lập lịch trình chuyến đi ạ?", "greeting"),
        ("Cảm ơn bạn rất nhiều nhé!", "Không có gì ạ! Chúc bạn có một chuyến du lịch Đà Nẵng – Quảng Nam thật vui vẻ. Cần gì cứ nhắn mình nhé!", "greeting"),
        ("Viết giúp mình code SQL tạo bảng nhân viên", "Xin lỗi bạn, mình chỉ hỗ trợ thông tin du lịch tại Đà Nẵng và Quảng Nam thôi ạ. Bạn có cần gợi ý địa điểm, quán ăn hay lịch trình đi chơi không?", "oos"),
        ("Thủ đô nước Pháp là gì?", "Mình là trợ lý chuyên về du lịch Đà Nẵng và Quảng Nam nên không hỗ trợ câu hỏi ngoài phạm vi này ạ. Bạn muốn khám phá địa điểm nào ở Đà Nẵng không?", "oos"),
        ("Lập giúp mình lịch trình đi Đà Nẵng với", "Dạ, để mình xếp lịch trình chuẩn nhất, bạn cho mình biết bạn dự định đi **mấy ngày** và **ngân sách khoảng bao nhiêu mỗi người** nhé?", "missing_info"),
        ("Mình muốn đi chơi Hội An với ngân sách 2 triệu", "Bạn dự định đi Hội An trong **mấy ngày** ạ? Cho mình biết số ngày để mình lên lịch trình chi tiết cho bạn nhé!", "missing_info"),
        ("Tạo giúp mình lịch trình 3 ngày ở Đà Nẵng", "Bạn dự trù **ngân sách khoảng bao nhiêu mỗi người** cho chuyến đi 3 ngày này ạ để mình chọn điểm tham quan và nơi lưu trú phù hợp?", "missing_info"),
    ]
    for _ in range(20):
        for u, a, cat in no_tool_pairs:
            add([{"role": "user", "content": u}, {"role": "assistant", "content": a}], {"type": f"no_tool_{cat}"})

    return samples


def validate_samples(samples, schema):
    valid_names = {t["function"]["name"] for t in schema["tools"]}
    required_map = {t["function"]["name"]: set(t["function"]["parameters"].get("required", [])) for t in schema["tools"]}
    errors = 0
    for idx, ex in enumerate(samples):
        seen_place_ids = set()
        seen_lodging_ids = set()
        for m in ex["messages"]:
            if m["role"] == "tool":
                try:
                    data = json.loads(m["content"])
                except Exception:
                    errors += 1
                    continue
                if m["name"] == "search_places" and isinstance(data, list):
                    seen_place_ids.update(int(x["id"]) for x in data if "id" in x)
                elif m["name"] == "search_lodging" and isinstance(data, list):
                    seen_lodging_ids.update(int(x["id"]) for x in data if "id" in x)
            elif m["role"] == "assistant" and m.get("tool_calls"):
                for tc in m["tool_calls"]:
                    fn = tc["function"]["name"]
                    args = tc["function"]["arguments"]
                    if fn not in valid_names:
                        errors += 1
                    if not required_map[fn].issubset(args.keys()):
                        errors += 1
                    if fn == "plan_trip":
                        for pid in args.get("selected_ids", []):
                            if pid not in seen_place_ids:
                                errors += 1
                        for lid in args.get("lodging_ids", []):
                            if lid not in seen_lodging_ids:
                                errors += 1
    return errors


def filter_leakage(samples, eval_csv_path, threshold=0.82):
    """Loại bỏ mọi mẫu train trùng hoặc gần trùng với eval_human.csv để tránh data leakage."""
    if not eval_csv_path or not os.path.exists(eval_csv_path):
        return samples, 0
    ev = pd.read_csv(eval_csv_path, encoding="utf-8-sig")
    eval_queries = [normalize_text(q) for q in ev["query"].dropna().tolist()]
    kept = []
    removed = 0
    for ex in samples:
        u = normalize_text(next((m["content"] for m in ex["messages"] if m["role"] == "user"), ""))
        is_dup = any(u == eq or SequenceMatcher(None, u, eq).ratio() >= threshold for eq in eval_queries)
        if is_dup:
            removed += 1
        else:
            kept.append(ex)
    return kept, removed


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data-dir", default="../data", help="Thư mục chứa destination_AI.csv, dining_AI.csv, lodging_AI.csv")
    ap.add_argument("--schema", default="tool_schema.json")
    ap.add_argument("--eval-human", default="eval_human.csv")
    ap.add_argument("--out-dir", default="out_v6")
    ap.add_argument("--val-ratio", type=float, default=0.12)
    args = ap.parse_args()

    with open(args.schema, encoding="utf-8") as f:
        schema = json.load(f)

    df_dest = tp.load_places(os.path.join(args.data_dir, "destination_AI.csv"))
    df_dining = tp.load_dining(os.path.join(args.data_dir, "dining_AI.csv"))
    df_lodging = tp.load_lodging(os.path.join(args.data_dir, "lodging_AI.csv"))
    print(f"Loaded: destination={len(df_dest)}, dining={len(df_dining)}, lodging={len(df_lodging)}")

    rng = random.Random(2026)
    samples = build_samples(schema, df_dest, df_dining, df_lodging, rng)
    errs = validate_samples(samples, schema)
    print(f"Built {len(samples)} samples | Validator errors: {errs} -> {'ĐẠT' if errs == 0 else 'LỖI'}")
    if errs > 0:
        sys.exit(1)

    # Loại trùng với eval_human.csv
    samples, leaked = filter_leakage(samples, args.eval_human)
    print(f"Loại {leaked} mẫu trùng/gần trùng với {args.eval_human}. Còn lại: {len(samples)} mẫu.")

    # Tách train / val theo hash câu hỏi user để không rò rỉ cùng câu hỏi giữa train và val
    train_set, val_set = [], []
    for ex in samples:
        u = next((m["content"] for m in ex["messages"] if m["role"] == "user"), "")
        h = int(hashlib.md5(normalize_text(u).encode("utf-8")).hexdigest()[:8], 16) % 100
        if h < int(args.val_ratio * 100):
            val_set.append(ex)
        else:
            train_set.append(ex)

    os.makedirs(args.out_dir, exist_ok=True)
    train_path = os.path.join(args.out_dir, "llm_train_v6.json")
    val_path = os.path.join(args.out_dir, "llm_val_v6.json")
    with open(train_path, "w", encoding="utf-8") as f:
        json.dump(train_set, f, ensure_ascii=False, indent=1)
    with open(val_path, "w", encoding="utf-8") as f:
        json.dump(val_set, f, ensure_ascii=False, indent=1)

    print(f"[DONE] Đã lưu train ({len(train_set)} mẫu) -> {train_path}")
    print(f"[DONE] Đã lưu val   ({len(val_set)} mẫu) -> {val_path}")


if __name__ == "__main__":
    main()
