"""
chatbot.py - Bộ điều phối (Orchestrator) cho Trợ lý Du lịch DanaGO Qwen-v6.

Luồng hoạt động:
  1. Đọc system_prompt & 5 tools chuẩn từ llm_train/tool_schema.json.
  2. Gửi hội thoại sang endpoint đám mây Modal (DANAGO_MODAL_LLM_URL).
  3. Nếu Qwen-v6 trả về tool_calls (tối đa 4 bước liên tiếp cho multi-step:
     get_user_profile -> search_places / search_dining / search_lodging -> plan_trip):
       - Thực thi trực tiếp trên dữ liệu thật của ai_service (DF, DINING, LODGING, EMB, DINING_EMB).
       - Đưa kết quả tool vào messages rồi gọi lại Modal để Qwen-v6 viết câu trả lời tiếng Việt tự nhiên.
  4. Gom kèm danh sách thẻ trực quan (cards) và lịch trình (plan) để Web & App hiển thị ngay trong khung chat.
"""
import json
import os
import re
import urllib.error
import urllib.request
from typing import Any, Callable, Dict, List, Optional

import pandas as pd
import trip_planner as tp

SCHEMA_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "llm_train", "tool_schema.json")

_DAYS_RE = re.compile(
    r"(\b\d+\s*(?:ngày|đêm|hôm|n\d*đ)\b"
    r"|\b(?:một|hai|ba|bốn|năm|sáu|bảy)\s*(?:ngày|đêm|hôm)\b"
    r"|\bcuối\s*tuần\b|\btrong\s*ngày\b|\bsáng\s*đi\s*chiều\s*về\b)",
    re.IGNORECASE,
)

_BUDGET_RE = re.compile(
    r"(\b\d+(?:[.,]\d+)?\s*(?:triệu|tr\b|củ\b|k\b|nghìn|ngàn|đồng|đ\b|vnd|vnđ)"
    r"|\b\d{1,2}\s*(?:triệu|tr|củ)\s*(?:rưỡi|\d+)"
    r"|\b\d{3}[.,]?\d{3,}\b"
    r"|\b(?:một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)\s*(?:triệu|củ)\b"
    r"|\b(?:không\s*giới\s*hạn|tùy\s*bạn|thoải\s*mái\s*(?:tiền|chi\s*phí|ngân\s*sách)|bao\s*nhiêu\s*cũng\s*được)\b)",
    re.IGNORECASE,
)

_PROFILE_HINT_RE = re.compile(
    r"(sở\s*thích\s*của\s*(?:mình|tôi)|như\s*mọi\s*khi|hợp\s*với\s*(?:mình|tôi)|theo\s*hồ\s*sơ)",
    re.IGNORECASE,
)


def detect_missing_plan_requirements(
    user_message: str,
    history: Optional[List[Dict[str, str]]],
    profile_used: bool,
    proposed_args: Dict[str, Any],
) -> Optional[str]:
    """
    Chốt chặn cứng: Không cho phép tự đoán số ngày hoặc ngân sách khi người dùng chưa cung cấp.
    Xét tin nhắn hiện tại, và xét thêm các lượt gần nhất nếu đang trả lời nối tiếp câu hỏi làm rõ của bot.
    """
    relevant_texts = [user_message]
    if _PROFILE_HINT_RE.search(user_message):
        profile_used = True

    if history:
        # Nếu câu trước của assistant vừa hỏi xin số ngày / ngân sách, hoặc câu trước của user đang bàn về lịch trình
        recent = history[-4:]
        assistant_asked_clarification = any(
            (h.get("role") or h.get("sender")) == "assistant"
            and any(
                kw in str(h.get("content") or h.get("message") or "").lower()
                for kw in ("ngân sách", "bao nhiêu mỗi người", "mấy ngày", "bao nhiêu ngày", "chi phí dự kiến")
            )
            for h in recent
        )
        for h in recent:
            role = h.get("role") or h.get("sender")
            txt = str(h.get("content") or h.get("message") or "")
            if role == "user":
                if assistant_asked_clarification or any(
                    kw in txt.lower() for kw in ("lịch trình", "kế hoạch", "chuyến đi", "lên lịch")
                ):
                    relevant_texts.append(txt)
                    if _PROFILE_HINT_RE.search(txt):
                        profile_used = True

    combined = " \n ".join(relevant_texts)
    has_days = bool(_DAYS_RE.search(combined))
    has_budget = profile_used or bool(_BUDGET_RE.search(combined))

    if has_days and has_budget:
        return None

    if not has_days and not has_budget:
        return (
            "Dạ, để mình lên lịch trình chuẩn nhất cho bạn, bạn dự kiến đi trong **mấy ngày** "
            "và **ngân sách khoảng bao nhiêu mỗi người** (gồm vé tham quan & nơi lưu trú) ạ? "
            "(Ví dụ: *2 ngày, ngân sách 2.5 triệu/người*)"
        )

    if not has_budget:
        days_hint = proposed_args.get("num_days")
        days_str = f" **{days_hint} ngày**" if days_hint else ""
        reg_hint = f" tại **{proposed_args['region']}**" if proposed_args.get("region") else ""
        return (
            f"Dạ, để mình cân đối điểm tham quan và nơi nghỉ phù hợp cho chuyến đi{days_str}{reg_hint}, "
            f"bạn cho mình biết **ngân sách dự kiến khoảng bao nhiêu mỗi người** nhé ạ? "
            f"(Ví dụ: *1.5 triệu*, *2.5 triệu/người*...)"
        )

    return (
        "Dạ, với mức ngân sách này, bạn dự kiến đi chơi trong **mấy ngày** "
        "để mình sắp xếp lịch trình chi tiết từng ngày cho bạn ạ?"
    )


def load_tool_schema() -> Dict[str, Any]:
    with open(SCHEMA_PATH, encoding="utf-8") as f:
        return json.load(f)


def fmt_vnd(n: Any) -> str:
    try:
        return f"{int(round(float(n))):,}đ".replace(",", ".")
    except Exception:
        return "0đ"


def compact_plan_for_llm(plan: Dict[str, Any]) -> Dict[str, Any]:
    """Rút gọn kết quả plan_trip đúng chuẩn lúc train Qwen-v6 để tiết kiệm ngữ cảnh."""
    days_short = []
    for d in plan.get("days", []):
        stops = []
        for it in d.get("items", []):
            raw_label = str(it.get("label", it["type"])).replace("(", "").replace(")", "").strip()
            stops.append(f"{it['start']}-{it['end']} {it['name']} ({raw_label})")
        days_short.append(
            {
                "day": d["day"],
                "region": d.get("region"),
                "cost_pp": d.get("cost_pp", 0),
                "night": d["night"]["name"] if d.get("night") else None,
                "stops": stops,
            }
        )
    return {
        "num_days": plan.get("num_days"),
        "budget_pp": plan.get("budget_pp"),
        "total_cost_pp": plan.get("total_cost_pp"),
        "budget_left_pp": plan.get("budget_left_pp"),
        "days": days_short,
    }


def format_plan_reply(plan: Dict[str, Any]) -> str:
    """Tạo câu trả lời lịch trình đầy đủ số ngày trực tiếp từ plan để không bị LLM cắt bớt/nhầm ngày."""
    num_days = int(plan.get("num_days") or len(plan.get("days") or []))
    total = fmt_vnd(plan.get("total_cost_pp", 0))
    budget = fmt_vnd(plan.get("budget_pp", 0))
    lines = [
        f"Dạ, mình đã lập lịch trình **{num_days} ngày** tại Đà Nẵng - Quảng Nam "
        f"(ước tính **{total}/người** trong ngân sách {budget}/người):"
    ]
    for d in plan.get("days", []):
        region = f" — {d['region']}" if d.get("region") else ""
        cost = fmt_vnd(d.get("cost_pp", 0))
        lines.append("")
        lines.append(f"**Ngày {d['day']}{region}** (~{cost}/người)")
        items = d.get("items") or []
        if not items:
            lines.append("- Chưa xếp được điểm phù hợp với ngân sách/tiêu chí ngày này.")
        for it in items:
            raw_label = str(it.get("label") or it.get("type") or "").strip("() ")
            label_part = f" ({raw_label})" if raw_label else ""
            lines.append(f"- {it.get('start', '')}–{it.get('end', '')}: **{it.get('name', '')}**{label_part}")
        if d.get("night"):
            lines.append(f"- Nghỉ đêm: **{d['night']['name']}**")
    for w in plan.get("warnings") or []:
        lines.append("")
        lines.append(f"*Lưu ý:* {w}")
    lines.append("")
    lines.append("Bạn có thể bấm **Lưu lịch trình** bên dưới để lưu và chỉnh sửa chi tiết nhé!")
    return "\n".join(lines)


def _plan_reply_is_consistent(reply: str, plan: Dict[str, Any]) -> bool:
    if not reply or not reply.strip():
        return False
    num_days = int(plan.get("num_days") or len(plan.get("days") or []))
    for d in plan.get("days") or []:
        if not re.search(rf"\bngày\s*{int(d['day'])}\b", reply, re.IGNORECASE):
            return False
    intro = reply[:250]
    m = re.search(r"\b(?:lịch\s*trình|chuyến\s*đi|kế\s*hoạch)\s*(\d+)\s*ngày\b", intro, re.IGNORECASE)
    if m and int(m.group(1)) != num_days:
        return False
    return True


def call_modal_qwen(
    modal_url: str,
    messages: List[Dict[str, Any]],
    tools: List[Dict[str, Any]],
    max_new_tokens: int = 1024,
    temperature: float = 0.0,
) -> Dict[str, Any]:
    payload: Dict[str, Any] = {
        "messages": messages,
        "tools": tools,
        "max_new_tokens": max_new_tokens,
        "temperature": temperature,
    }
    modal_key = os.environ.get("DANAGO_MODAL_API_KEY", "").strip()
    if modal_key:
        payload["api_key"] = modal_key

    data_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        modal_url.strip(),
        data=data_bytes,
        headers={"Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=180) as resp:
        return json.loads(resp.read().decode("utf-8"))


def execute_tool(
    name: str,
    args: Dict[str, Any],
    *,
    df_places: pd.DataFrame,
    df_dining: Optional[pd.DataFrame],
    df_lodging: Optional[pd.DataFrame],
    query_scores_fn: Optional[Callable[[str], Dict[int, float]]],
    dining_emb_tuple: Any,
    normalize_query_fn: Callable[[str], str],
    user_profile: Optional[Dict[str, Any]],
    collected_cards: List[Dict[str, Any]],
    state: Dict[str, Any],
) -> Any:
    """Thực thi 1 trong 5 tool chuẩn của DanaGO và gom dữ liệu hiển thị thẻ cho Frontend."""
    if name == "get_user_profile":
        if user_profile and (user_profile.get("interests") or user_profile.get("favorite_places")):
            return user_profile
        return {
            "interests": ["Biển & đảo", "Ẩm thực", "Văn hóa & lịch sử"],
            "typical_budget_pp": 2500000,
            "preferred_region": "Đà Nẵng nội thành",
            "note": "Người dùng thích trải nghiệm cân bằng giữa tham quan biển, di tích và đặc sản địa phương.",
        }

    if name == "search_places":
        q = str(args.get("query") or "").strip()
        ig = args.get("interest_group")
        max_price = args.get("max_price")
        region = args.get("region")
        top_k = max(1, min(int(args.get("top_k") or 5), 10))

        d = df_places.copy()
        if "is_food" in d.columns:
            d = d[~d["is_food"]]
        if ig:
            sub = d[d["interest_group"] == str(ig)]
            if not sub.empty:
                d = sub
        if region:
            reg_list = tp._normalize_regions(region)
            if reg_list:
                sub = d[d["region"].isin(reg_list)]
                if not sub.empty:
                    d = sub
        if max_price is not None:
            try:
                mp = float(max_price)
                sub = d[d["price_est"] <= mp]
                if not sub.empty:
                    d = sub
            except Exception:
                pass

        if q and len(d) > 0:
            sem_scores = {}
            if query_scores_fn is not None:
                try:
                    sem_scores = query_scores_fn(q)
                except Exception:
                    sem_scores = {}
            q_low = normalize_query_fn(q).lower()
            words = [w for w in re.split(r"\W+", q_low) if len(w) > 1]

            def _score_place(r):
                pid = int(r["id"])
                sem = sem_scores.get(pid, 0.0)
                name_l = str(r.get("name", "")).lower()
                emb_l = str(r.get("embedding_text", "")).lower()
                lex = 0.4 if q_low in name_l else 0.0
                if words:
                    lex += 0.08 * sum(w in emb_l for w in words)
                return sem + lex + float(r.get("avg_rating", 4.4)) * 0.03

            d = d.assign(_score=[_score_place(r) for _, r in d.iterrows()])
            d = d.sort_values(["_score", "avg_rating", "id"], ascending=[False, False, True])
        else:
            d = d.sort_values(["avg_rating", "id"], ascending=[False, True])

        d = d.head(top_k)
        out = []
        for _, r in d.iterrows():
            item = {
                "id": int(r["id"]),
                "name": str(r["name"]),
                "category": str(r["category"]),
                "district": str(r["district"]),
                "region": str(r["region"]),
                "price": str(r["price_text"]),
                "hours": f"{tp.hm(r['open_time'])} - {tp.hm(r['close_time'])}",
                "rating": float(r["avg_rating"]),
            }
            out.append(item)
            collected_cards.append({**item, "card_type": "destination"})
        return out

    if name == "search_dining":
        if df_dining is None or len(df_dining) == 0:
            return []
        q = str(args.get("query") or "").strip()
        dtype = args.get("type")
        district = args.get("district")
        region = args.get("region")
        price_max = args.get("price_max")
        top_k = max(1, min(int(args.get("top_k") or 5), 10))

        d = df_dining.copy()
        if region:
            reg_list = tp._normalize_regions(region)
            if reg_list:
                sub = d[d["region"].isin(reg_list)]
                if not sub.empty:
                    d = sub
        if district and str(district).strip():
            dist_q = str(district).strip().lower()
            if dist_q not in ("đà nẵng", "quảng nam"):
                sub = d[d["district"].astype(str).str.lower().str.contains(dist_q, na=False)]
                if not sub.empty:
                    d = sub
        if dtype and str(dtype).strip():
            sub = d[d["type"].astype(str) == str(dtype).strip()]
            if not sub.empty:
                d = sub
        if price_max is not None:
            try:
                pm = float(price_max)
                col = "price_min" if "price_min" in d.columns else "price_est"
                sub = d[d[col].fillna(0).astype(float) <= pm]
                if not sub.empty:
                    d = sub
            except Exception:
                pass

        if q and len(d) > 0:
            q_low = normalize_query_fn(q).lower()
            sem_map = {}
            if dining_emb_tuple is not None:
                try:
                    model, d_mat, id_to_idx = dining_emb_tuple
                    q_vec = model.encode([q_low], normalize_embeddings=True)[0]
                    sims = d_mat @ q_vec
                    sem_map = {did: float(sims[idx]) for did, idx in id_to_idx.items()}
                except Exception:
                    sem_map = {}
            words = [w for w in re.split(r"\W+", q_low) if len(w) > 1]

            def _score_din(r):
                did = int(r["id"])
                sem = sem_map.get(did, 0.0)
                name_l = str(r.get("name", "")).lower()
                dishes_l = str(r.get("dishes", "")).lower()
                emb_l = str(r.get("embedding_text", "")).lower()
                lex = 0.0
                if q_low in name_l:
                    lex += 0.45
                if q_low in dishes_l:
                    lex += 0.35
                if words:
                    lex += 0.07 * sum(w in emb_l for w in words)
                return sem + lex + float(r.get("avg_rating", 4.3)) * 0.03

            d = d.assign(_score=[_score_din(r) for _, r in d.iterrows()])
            d = d.sort_values(["_score", "avg_rating", "id"], ascending=[False, False, True])
        else:
            d = d.sort_values(["avg_rating", "id"], ascending=[False, True])

        d = d.head(top_k)
        out = []
        for _, r in d.iterrows():
            dishes_val = str(r.get("dishes", "")) if pd.notna(r.get("dishes")) else ""
            addr_url = str(r.get("address_url", "")) if pd.notna(r.get("address_url")) else ""
            item = {
                "id": int(r["id"]),
                "name": str(r["name"]),
                "type": str(r["type"]),
                "district": str(r["district"]),
                "address": str(r.get("address", "")),
                "dishes": dishes_val,
                "price": str(r["price_text"]),
                "hours": f"{r.get('open_hm', '06:00')} - {r.get('close_hm', '22:00')}",
                "rating": float(r["avg_rating"]),
            }
            out.append(item)
            collected_cards.append({**item, "address_url": addr_url, "card_type": "dining"})
        return out

    if name == "search_lodging":
        if df_lodging is None or len(df_lodging) == 0:
            return []
        q = str(args.get("query") or "").strip()
        region = args.get("region")
        max_pp = args.get("max_price_pp_night")
        max_guests = args.get("max_guests")
        top_k = max(1, min(int(args.get("top_k") or 5), 10))

        d = df_lodging.copy()
        if region:
            reg_list = tp._normalize_regions(region)
            if reg_list:
                sub = d[d["region"].isin(reg_list)]
                if not sub.empty:
                    d = sub
        if max_pp is not None:
            try:
                sub = d[d["price_pp_night"] <= float(max_pp)]
                if not sub.empty:
                    d = sub
            except Exception:
                pass
        if max_guests is not None:
            try:
                sub = d[d["max_guests"] >= int(max_guests)]
                if not sub.empty:
                    d = sub
            except Exception:
                pass

        if q and len(d) > 0:
            q_low = normalize_query_fn(q).lower()
            words = [w for w in re.split(r"\W+", q_low) if len(w) > 1]
            text_col = "embedding_text_v2" if "embedding_text_v2" in d.columns else "description"
            d = d.assign(
                _hit=d[text_col]
                .astype(str)
                .str.lower()
                .apply(lambda t: (3 if q_low in t else 0) + sum(w in t for w in words))
            )
            d = d.sort_values(["_hit", "avg_rating", "id"], ascending=[False, False, True])
        else:
            d = d.sort_values(["avg_rating", "id"], ascending=[False, True])

        d = d.head(top_k)
        out = []
        for _, r in d.iterrows():
            addr_url = str(r.get("address_url", "")) if pd.notna(r.get("address_url")) else ""
            item = {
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
            out.append(item)
            collected_cards.append(
                {
                    **item,
                    "price": f"{fmt_vnd(r['price_per_night'])}/đêm",
                    "address_url": addr_url,
                    "card_type": "lodging",
                }
            )
        return out

    if name == "plan_trip":
        num_days = max(1, min(int(args.get("num_days") or 3), 7))
        budget_pp = max(300000, int(args.get("budget_pp") or 3000000))
        raw_interests = args.get("interests") or []
        valid_interests = [i for i in raw_interests if i in tp.INTERESTS]
        region = args.get("region")
        selected_ids = [int(x) for x in (args.get("selected_ids") or []) if str(x).isdigit()]
        lodging_ids = [int(x) for x in (args.get("lodging_ids") or []) if str(x).isdigit()]

        # Lọc chỉ giữ các ID thật sự tồn tại trong DF / LODGING để chống lỗi tuyệt đối
        valid_dest_set = set(int(x) for x in df_places["id"].tolist())
        selected_ids = [x for x in selected_ids if x in valid_dest_set]
        if df_lodging is not None and len(df_lodging) > 0:
            valid_lodg_set = set(int(x) for x in df_lodging["id"].tolist())
            lodging_ids = [x for x in lodging_ids if x in valid_lodg_set]
        else:
            lodging_ids = []

        full_plan = tp.make_plan(
            df_places,
            num_days=num_days,
            budget_pp=budget_pp,
            interests=valid_interests,
            region=region,
            selected_ids=selected_ids,
            lodging_df=df_lodging,
            lodging_ids=lodging_ids,
            include_meals=True,
            include_lodging=True,
            dining_df=df_dining,
        )
        state["plan"] = full_plan
        return compact_plan_for_llm(full_plan)

    return {"error": f"Unknown tool: {name}"}


def run_chat_turn(
    user_message: str,
    *,
    history: Optional[List[Dict[str, str]]] = None,
    user_profile: Optional[Dict[str, Any]] = None,
    df_places: pd.DataFrame,
    df_dining: Optional[pd.DataFrame],
    df_lodging: Optional[pd.DataFrame],
    query_scores_fn: Optional[Callable[[str], Dict[int, float]]] = None,
    dining_emb_tuple: Any = None,
    normalize_query_fn: Callable[[str], str] = lambda s: s,
    max_steps: int = 4,
) -> Dict[str, Any]:
    modal_url = os.environ.get("DANAGO_MODAL_LLM_URL", "").strip()
    if not modal_url:
        return {
            "reply": (
                "Chưa cấu hình biến môi trường `DANAGO_MODAL_LLM_URL` trỏ tới endpoint Modal Qwen-v6.\n\n"
                "Hãy chạy lệnh deploy trong thư mục `ai_service`:\n"
                "1. `.\\venv\\Scripts\\modal.exe setup`\n"
                "2. `.\\venv\\Scripts\\modal.exe deploy modal_qwen_server.py`\n"
                "3. Đặt `DANAGO_MODAL_LLM_URL=https://...modal.run` rồi khởi động lại `ai_service`."
            ),
            "tool_traces": [],
            "cards": [],
            "plan": None,
            "configured": False,
        }

    schema = load_tool_schema()
    tools = schema["tools"]
    messages: List[Dict[str, Any]] = [{"role": "system", "content": schema["system_prompt"]}]

    # Giữ tối đa 8 lượt hội thoại gần nhất để tiết kiệm token và giữ mạch ngữ cảnh
    if history:
        for h in history[-8:]:
            role = h.get("role") or h.get("sender")
            content = str(h.get("content") or h.get("message") or "").strip()
            if role in ("user", "assistant") and content:
                messages.append({"role": role, "content": content})

    messages.append({"role": "user", "content": user_message.strip()})

    tool_traces: List[Dict[str, Any]] = []
    collected_cards: List[Dict[str, Any]] = []
    state: Dict[str, Any] = {"plan": None, "profile_used": False}
    final_reply = ""

    for _ in range(max_steps):
        try:
            llm_out = call_modal_qwen(modal_url, messages, tools, max_new_tokens=1536, temperature=0.0)
        except urllib.error.HTTPError as e:
            err_body = e.read().decode("utf-8", errors="ignore")
            raise RuntimeError(f"Modal HTTP {e.code}: {err_body[:300]}")
        except Exception as e:
            raise RuntimeError(f"Không thể kết nối tới Modal endpoint ({modal_url}): {e}")

        if llm_out.get("error"):
            raise RuntimeError(f"Modal trả về lỗi: {llm_out['error']}")

        content = str(llm_out.get("content") or "").strip()
        tcalls = llm_out.get("tool_calls") or []

        if not tcalls:
            final_reply = content
            break

        # Kiểm tra chốt chặn trước khi chạy plan_trip: nếu user chưa cho số ngày hoặc ngân sách -> hỏi lại ngay!
        clarification_needed: Optional[str] = None
        for tc in tcalls:
            fn = tc.get("function") or {}
            tname = str(fn.get("name") or "")
            targs = fn.get("arguments") or {}
            if isinstance(targs, str):
                try:
                    targs = json.loads(targs)
                except Exception:
                    targs = {}
            if tname == "get_user_profile":
                state["profile_used"] = True
            if tname == "plan_trip":
                clarification_needed = detect_missing_plan_requirements(
                    user_message,
                    history,
                    bool(state.get("profile_used")),
                    targs if isinstance(targs, dict) else {},
                )
                if clarification_needed:
                    break

        if clarification_needed:
            final_reply = clarification_needed
            break

        messages.append(
            {
                "role": "assistant",
                "content": content,
                "tool_calls": tcalls,
            }
        )

        for tc in tcalls:
            fn = tc.get("function") or {}
            tname = str(fn.get("name") or "")
            targs = fn.get("arguments") or {}
            if isinstance(targs, str):
                try:
                    targs = json.loads(targs)
                except Exception:
                    targs = {}

            tool_res = execute_tool(
                tname,
                targs,
                df_places=df_places,
                df_dining=df_dining,
                df_lodging=df_lodging,
                query_scores_fn=query_scores_fn,
                dining_emb_tuple=dining_emb_tuple,
                normalize_query_fn=normalize_query_fn,
                user_profile=user_profile,
                collected_cards=collected_cards,
                state=state,
            )
            tool_traces.append({"name": tname, "arguments": targs})
            messages.append(
                {
                    "role": "tool",
                    "name": tname,
                    "content": json.dumps(tool_res, ensure_ascii=False),
                }
            )

    if state.get("plan") and not _plan_reply_is_consistent(final_reply, state["plan"]):
        final_reply = format_plan_reply(state["plan"])

    if not final_reply:
        # Phòng hờ nếu đạt max_steps mà model chưa kịp viết câu chốt
        if collected_cards:
            top_names = ", ".join(c["name"] for c in collected_cards[:4])
            final_reply = f"Dạ, mình tìm thấy các gợi ý phù hợp cho bạn: {top_names}. Mời bạn xem chi tiết ở các thẻ bên dưới nhé!"
        else:
            final_reply = "Dạ, mình chưa tìm thấy thông tin phù hợp, bạn thử mô tả cụ thể hơn giúp mình nhé!"

    # Khử trùng thẻ theo (card_type, id)
    unique_cards = []
    seen_keys = set()
    for c in collected_cards:
        k = (c.get("card_type"), c.get("id"))
        if k not in seen_keys:
            seen_keys.add(k)
            unique_cards.append(c)

    return {
        "reply": final_reply,
        "tool_traces": tool_traces,
        "cards": unique_cards[:8],
        "plan": state.get("plan"),
        "configured": True,
    }
