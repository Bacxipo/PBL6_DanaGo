#!/usr/bin/env python3
"""
colab_paraphrase_and_balance.py - Chạy trên Google Colab:
  1. Đọc llm_train_v6.json (sinh từ template), tool_schema.json và eval_human.csv.
  2. Dùng Gemini API (gemini-2.5-flash) để paraphrase câu hỏi user tự nhiên như người Việt chat,
     đồng thời sinh thêm biến thể cho các nhóm đang ít mẫu (plan_trip_single, no_tool_missing_info, get_user_profile...).
  3. Balance (cân bằng) lại số lượng từng nhóm theo TARGET_PER_GROUP (~1.460 mẫu cân đối).
  4. Khử trùng lặp nội bộ và loại bỏ mọi câu trùng/gần trùng với eval_human.csv (chống data leakage).
  5. Chạy Validator kiểm tra cứng 100% schema & chống bịa ID -> xuất file cuối: llm_train_v6_balanced.json.

Cách chạy trên Google Colab:
  !pip install -q google-genai pandas
  !python colab_paraphrase_and_balance.py \
      --input llm_train_v6.json \
      --schema tool_schema.json \
      --eval-human eval_human.csv \
      --out llm_train_v6_balanced.json
  (Đặt biến môi trường GEMINI_API_KEY hoặc truyền --gemini-key)
"""
import argparse
import copy
import json
import os
import random
import re
import time
from collections import Counter, defaultdict
from difflib import SequenceMatcher

import pandas as pd

# Mục tiêu số lượng mẫu cân bằng sau khi paraphrase + balance (Tổng ~1.460 mẫu)
TARGET_PER_GROUP = {
    "search_places_lookup": 140,
    "search_places_filter": 140,
    "search_dining": 220,
    "search_lodging": 220,
    "plan_trip_single": 180,
    "multi_step_search_plan": 160,
    "get_user_profile": 140,
    "no_tool_greeting": 70,
    "no_tool_oos": 80,
    "no_tool_missing_info": 110,
}

# Các nhóm yêu cầu giữ nguyên số tiền/số ngày/số khách khi paraphrase
STRICT_NUMBER_GROUPS = {
    "search_places_filter",
    "search_dining",
    "search_lodging",
    "plan_trip_single",
    "multi_step_search_plan",
}


def normalize_text(s: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", " ", str(s).lower())).strip()


def extract_numbers(s: str):
    # Bóc các chữ số quan trọng (bỏ dấu chấm/phẩy phân cách nghìn)
    cleaned = re.sub(r"(\d)[.,](\d{3})", r"\1\2", str(s))
    return re.findall(r"\d+", cleaned)


def is_valid_paraphrase(orig: str, cand: str, group: str) -> bool:
    if not cand or len(cand.strip()) < 6:
        return False
    if normalize_text(orig) == normalize_text(cand):
        return False
    # Kiểm tra bảo toàn con số (số ngày, số tiền, số khách) với các nhóm có tham số số
    if group in STRICT_NUMBER_GROUPS:
        orig_nums = set(extract_numbers(orig))
        cand_nums = set(extract_numbers(cand))
        # Chỉ cần giữ ít nhất 1 chữ số khớp gốc nếu câu gốc có số (vd: 3 triệu -> 3tr vẫn có '3')
        for n in orig_nums:
            if len(n) <= 2 and n not in cand_nums:
                # Cho phép trường hợp 3000000 <-> 3tr, nhưng nếu số nhỏ như số ngày '3' hoặc '4 người' bị mất thì loại
                return False
    return True


def call_gemini_paraphrase(client, model_name: str, items_batch, variants_per_item: int, group: str):
    """Gọi Gemini API viết lại 1 batch câu hỏi thành nhiều biến thể tự nhiên."""
    orig_qs = [ex["messages"][1]["content"] for ex in items_batch]
    extra_rule = ""
    if group == "no_tool_missing_info":
        extra_rule = (
            "QUAN TRỌNG: Đây là các câu hỏi CỐ TÌNH THIẾU số ngày HOẶC thiếu ngân sách. "
            "TUYỆT ĐỐI KHÔNG ĐƯỢC tự thêm số ngày hay số tiền mới vào câu!"
        )
    elif group == "no_tool_oos":
        extra_rule = "Đây là các câu ngoài phạm vi du lịch Đà Nẵng - Quảng Nam, giữ nguyên tính chất ngoài phạm vi."
    else:
        extra_rule = (
            "QUAN TRỌNG: GIỮ NGUYÊN 100% tên địa danh, tên quán, quận/huyện, số ngày, số tiền (có thể đổi cách viết: "
            "'2 triệu' <-> '2tr', '500k' <-> '500 nghìn'), và số người."
        )

    prompt = (
        f"Bạn là trợ lý tạo dữ liệu huấn luyện chatbot du lịch Đà Nẵng - Quảng Nam.\n"
        f"Hãy viết lại MỖI câu hỏi dưới đây thành đúng {variants_per_item} cách hỏi khác nhau bằng tiếng Việt "
        f"thật tự nhiên như người dùng hay nhắn tin (đa dạng phong cách: lịch sự, ngắn gọn, thân mật, "
        f"dùng từ viết tắt tự nhiên như 'đn', 'ha', 'ko', 'k', 'tr', 'ks', 'cf', 'đc', 'giúp m'...).\n"
        f"{extra_rule}\n"
        f"Trả về DUY NHẤT một JSON array gồm đúng {len(orig_qs)} phần tử, mỗi phần tử là một list chứa "
        f"{variants_per_item} chuỗi đã viết lại. Không giải thích gì thêm.\n\n"
        f"Danh sách câu gốc:\n{json.dumps(orig_qs, ensure_ascii=False)}"
    )

    resp = client.models.generate_content(model=model_name, contents=prompt)
    txt = (resp.text or "").strip()
    if txt.startswith("```"):
        txt = re.sub(r"^```(?:json)?\s*", "", txt)
        txt = re.sub(r"\s*```$", "", txt)
    parsed = json.loads(txt)
    if not isinstance(parsed, list) or len(parsed) != len(orig_qs):
        return None
    return parsed


def validate_samples(samples, schema):
    valid_names = {t["function"]["name"] for t in schema["tools"]}
    required_map = {t["function"]["name"]: set(t["function"]["parameters"].get("required", [])) for t in schema["tools"]}
    enum_map = {}
    for t in schema["tools"]:
        fn = t["function"]["name"]
        props = t["function"]["parameters"].get("properties", {})
        enum_map[fn] = {k: set(v["enum"]) for k, v in props.items() if "enum" in v}

    errors = []
    for idx, ex in enumerate(samples):
        seen_place_ids = set()
        seen_lodging_ids = set()
        for m in ex["messages"]:
            if m["role"] == "tool":
                try:
                    data = json.loads(m["content"])
                except Exception:
                    errors.append((idx, "JSON tool response lỗi"))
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
                        errors.append((idx, f"Tool không hợp lệ: {fn}"))
                        continue
                    if not required_map[fn].issubset(args.keys()):
                        errors.append((idx, f"Thiếu required cho {fn}: {required_map[fn] - set(args.keys())}"))
                    for k, allowed in enum_map[fn].items():
                        if k in args and args[k] not in allowed:
                            errors.append((idx, f"Sai enum {fn}.{k}={args[k]}"))
                    if fn == "plan_trip":
                        for pid in args.get("selected_ids", []):
                            if pid not in seen_place_ids:
                                errors.append((idx, f"Bịa selected_id={pid}"))
                        for lid in args.get("lodging_ids", []):
                            if lid not in seen_lodging_ids:
                                errors.append((idx, f"Bịa lodging_id={lid}"))
    return errors


def is_leaked(query: str, eval_queries, threshold=0.82) -> bool:
    nq = normalize_text(query)
    return any(nq == eq or SequenceMatcher(None, nq, eq).ratio() >= threshold for eq in eval_queries)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", default="llm_train_v6.json")
    ap.add_argument("--schema", default="tool_schema.json")
    ap.add_argument("--eval-human", default="eval_human.csv")
    ap.add_argument("--out", default="llm_train_v6_balanced.json")
    ap.add_argument("--checkpoint", default="paraphrase_checkpoint.json")
    ap.add_argument("--gemini-key", default=os.environ.get("GEMINI_API_KEY", ""))
    ap.add_argument("--model", default="gemini-3.5-flash-lite")
    ap.add_argument("--fallback-models", default="gemini-3.7-flash,gemini-3.6-flash,gemini-3.5-flash,gemini-3.1-flash-lite,gemma-4-31b-it")
    ap.add_argument("--batch-size", type=int, default=15)
    ap.add_argument("--sleep", type=float, default=2.0, help="Nghỉ giữa các batch tránh vượt RPM free tier")
    ap.add_argument("--skip-paraphrase", action="store_true", help="Chỉ chạy balance + dedup + validate (không gọi Gemini)")
    args = ap.parse_args()

    with open(args.input, encoding="utf-8") as f:
        raw_data = json.load(f)
    with open(args.schema, encoding="utf-8") as f:
        schema = json.load(f)

    eval_queries = []
    if args.eval_human and os.path.exists(args.eval_human):
        ev = pd.read_csv(args.eval_human, encoding="utf-8-sig")
        eval_queries = [normalize_text(q) for q in ev["query"].dropna().tolist()]
        print(f"Đã nạp {len(eval_queries)} câu từ {args.eval_human} để chống rò rỉ dữ liệu.")

    by_group = defaultdict(list)
    for ex in raw_data:
        g = ex.get("meta", {}).get("type", "unknown")
        by_group[g].append(ex)

    print("\n=== PHÂN BỐ TRƯỚC KHI PARAPHRASE & BALANCE ===")
    for g, items in sorted(by_group.items()):
        print(f"  {g:25s}: {len(items):4d}  -> mục tiêu: {TARGET_PER_GROUP.get(g, len(items))}")

    # Nạp checkpoint nếu đã chạy dở trước đó
    augmented_by_group = defaultdict(list)
    if os.path.exists(args.checkpoint):
        ckpt = json.load(open(args.checkpoint, encoding="utf-8"))
        for g, items in ckpt.items():
            augmented_by_group[g] = items
        print(f"\n[RESUME] Đã nạp lại checkpoint từ {args.checkpoint}: { {k: len(v) for k, v in augmented_by_group.items()} }")

    # 1. PARAPHRASE BẰNG GEMINI
    if not args.skip_paraphrase:
        if not args.gemini_key:
            raise SystemExit("Thiếu GEMINI_API_KEY! Truyền --gemini-key hoặc set biến môi trường GEMINI_API_KEY.")
        from google import genai
        client = genai.Client(api_key=args.gemini_key)

        for g, target in TARGET_PER_GROUP.items():
            src_items = by_group.get(g, [])
            if not src_items:
                continue
            if len(augmented_by_group[g]) >= target:
                print(f"[SKIP] Nhóm {g} đã đủ {len(augmented_by_group[g])}/{target} mẫu trong checkpoint.")
                continue

            # Giữ lại tối đa 30% mẫu gốc (không lặp quá nhiều template cứng) + sinh mới bằng Gemini
            rng = random.Random(2026)
            pool = list(augmented_by_group[g])
            seen_norm = {normalize_text(x["messages"][1]["content"]) for x in pool}

            # Thêm một phần mẫu gốc trước (lọc trùng câu)
            for ex in src_items:
                nq = normalize_text(ex["messages"][1]["content"])
                if nq not in seen_norm and not is_leaked(nq, eval_queries):
                    pool.append(ex)
                    seen_norm.add(nq)
                    if len(pool) >= int(target * 0.35):
                        break

            need = max(0, target - len(pool))
            # Tính số biến thể cần sinh mỗi câu gốc
            variants = max(1, min(6, (need // max(1, len(src_items))) + 2))
            print(f"\n[GEMINI] Nhóm '{g}': có {len(src_items)} gốc, cần thêm ~{need} mẫu -> sinh {variants} biến thể/câu...")

            shuffled_src = src_items[:]
            rng.shuffle(shuffled_src)

            model_candidates = [args.model] + [
                m.strip() for m in str(args.fallback_models).split(",") if m.strip() and m.strip() != args.model
            ]
            for i in range(0, len(shuffled_src), args.batch_size):
                if len(pool) >= int(target * 1.15):  # dư nhẹ 15% để bước balance chọn lọc đẹp
                    break
                batch = shuffled_src[i : i + args.batch_size]
                res = None
                for m_name in model_candidates:
                    for attempt in range(3):
                        try:
                            res = call_gemini_paraphrase(client, m_name, batch, variants, g)
                            break
                        except Exception as e:
                            msg = str(e)
                            if ("429" in msg or "503" in msg or "UNAVAILABLE" in msg or "RESOURCE_EXHAUSTED" in msg) and attempt < 2:
                                wait_s = 10 * (attempt + 1)
                                print(f"  [{m_name}] Bận/giới hạn (503/429), nghỉ {wait_s}s rồi thử lại batch {i//args.batch_size + 1}...")
                                time.sleep(wait_s)
                            else:
                                print(f"  [WARN] {m_name} lỗi batch {i//args.batch_size + 1}: {msg[:140]}")
                                break
                    if res is not None:
                        break
                if res:
                    added_b = 0
                    for ex, cands in zip(batch, res):
                        orig_q = ex["messages"][1]["content"]
                        if not isinstance(cands, list):
                            continue
                        for c in cands:
                            c_str = str(c).strip()
                            nc = normalize_text(c_str)
                            if (
                                nc not in seen_norm
                                and is_valid_paraphrase(orig_q, c_str, g)
                                and not is_leaked(c_str, eval_queries)
                            ):
                                new_ex = copy.deepcopy(ex)
                                new_ex["messages"][1]["content"] = c_str
                                new_ex.setdefault("meta", {})["paraphrased"] = True
                                pool.append(new_ex)
                                seen_norm.add(nc)
                                added_b += 1
                    print(f"  Batch {i//args.batch_size + 1}: +{added_b} mẫu sạch (tổng nhóm: {len(pool)}/{target})")
                    # Lưu checkpoint ngay sau MỖI batch để ngắt Colab giữa chừng cũng không mất dữ liệu
                    augmented_by_group[g] = pool
                    ckpt_dir = os.path.dirname(os.path.abspath(args.checkpoint))
                    if ckpt_dir:
                        os.makedirs(ckpt_dir, exist_ok=True)
                    with open(args.checkpoint, "w", encoding="utf-8") as f:
                        json.dump(augmented_by_group, f, ensure_ascii=False)
                time.sleep(args.sleep)

            augmented_by_group[g] = pool
            ckpt_dir = os.path.dirname(os.path.abspath(args.checkpoint))
            if ckpt_dir:
                os.makedirs(ckpt_dir, exist_ok=True)
            with open(args.checkpoint, "w", encoding="utf-8") as f:
                json.dump(augmented_by_group, f, ensure_ascii=False)
    else:
        for g, items in by_group.items():
            augmented_by_group[g] = items

    # 2. BALANCE (CÂN BẰNG TỪNG NHÓM) + SHUFFLE
    rng = random.Random(2026)
    final_data = []
    print("\n=== KẾT QUẢ SAU KHI BALANCE & KHỬ TRÙNG ===")
    for g, target in TARGET_PER_GROUP.items():
        items = [
            ex for ex in augmented_by_group.get(g, [])
            if not is_leaked(ex["messages"][1]["content"], eval_queries)
        ]
        # Ưu tiên giữ các mẫu đã paraphrase (tự nhiên hơn) trước mẫu template gốc
        para_items = [x for x in items if x.get("meta", {}).get("paraphrased")]
        orig_items = [x for x in items if not x.get("meta", {}).get("paraphrased")]
        rng.shuffle(para_items)
        rng.shuffle(orig_items)
        ordered = para_items + orig_items

        if len(ordered) >= target:
            chosen = ordered[:target]
        elif len(ordered) > 0:
            # Nếu vẫn thiếu nhẹ so với target, oversample có kiểm soát tối đa 2x
            chosen = list(ordered)
            while len(chosen) < target and len(chosen) < len(ordered) * 2:
                chosen.append(rng.choice(ordered))
        else:
            chosen = []

        final_data.extend(chosen)
        print(f"  {g:25s}: {len(chosen):4d} mẫu (paraphrase: {sum(1 for x in chosen if x.get('meta',{}).get('paraphrased'))})")

    rng.shuffle(final_data)

    # 3. VALIDATE CỨNG CUỐI CÙNG
    errs = validate_samples(final_data, schema)
    print(f"\n=== VALIDATOR CUỐI CÙNG ===")
    print(f"  Tổng số mẫu train cân bằng : {len(final_data)}")
    print(f"  Số lỗi schema / bịa ID     : {len(errs)} -> {'ĐẠT' if len(errs) == 0 else 'KHÔNG ĐẠT'}")
    if errs:
        for e in errs[:10]:
            print("   Lỗi:", e)
        raise SystemExit(1)

    out_dir = os.path.dirname(os.path.abspath(args.out))
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(final_data, f, ensure_ascii=False, indent=1)
    print(f"\n[DONE] Đã lưu tập train cuối cùng tại: {args.out}")


if __name__ == "__main__":
    main()
