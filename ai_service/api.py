"""
api.py - AI service cho DanaGO: gợi ý địa điểm và lên lịch trình.

Chạy local:   uvicorn api:app --port 8000
.\venv\Scripts\Activate.ps1
uvicorn api:app --port 8000 --reload
Biến môi trường (tuỳ chọn):
  DANAGO_DATA     đường dẫn destination_AI.csv (mặc định data/destination_AI.csv)
  DANAGO_API_KEY  nếu đặt, mọi request phải gửi header X-API-Key trùng khớp
"""
import os
from typing import Any, Dict, List, Optional

from contextlib import asynccontextmanager

import numpy as np
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv()

import trip_planner as tp
import db_sync
import chatbot

DATA_PATH = os.environ.get("DANAGO_DATA", "data/destination_AI.csv")
API_KEY = os.environ.get("DANAGO_API_KEY")

LODGING_PATH = os.environ.get("DANAGO_LODGING", "data/lodging_AI.csv")
DINING_PATH = os.environ.get("DANAGO_DINING", "data/dining_AI.csv")
DF = tp.load_places(DATA_PATH)
LODGING = tp.load_lodging(LODGING_PATH) if os.path.exists(LODGING_PATH) else None
DINING = tp.load_dining(DINING_PATH) if os.path.exists(DINING_PATH) else None
EMB_MODEL = os.environ.get("DANAGO_EMB_MODEL", "thaitoan1908/dana_travel_model")
_MODEL = None       # giữ instance SentenceTransformer trong RAM để reload nhanh
EMB = None          # (model, ma trận vector, id -> hàng) cho DF
DINING_EMB = None   # (model, ma trận vector, id -> hàng) cho DINING
EMB_ERROR = None


def _rebuild_embeddings():
    """Mã hoá lại ma trận vector embedding từ DF & DINING hiện tại và tự động cập nhật luôn FAISS vector_db/."""
    global _MODEL, EMB, DINING_EMB, EMB_ERROR
    try:
        if _MODEL is None:
            from sentence_transformers import SentenceTransformer
            _MODEL = SentenceTransformer(EMB_MODEL)
        texts = DF["embedding_text"].astype(str).tolist()
        mat = np.asarray(_MODEL.encode(texts, normalize_embeddings=True, batch_size=32), dtype="float32")
        EMB = (_MODEL, mat, {int(i): k for k, i in enumerate(DF["id"])})
        if DINING is not None and len(DINING) > 0 and "embedding_text" in DINING.columns:
            d_texts = DINING["embedding_text"].fillna("").astype(str).tolist()
            d_mat = np.asarray(_MODEL.encode(d_texts, normalize_embeddings=True, batch_size=32), dtype="float32")
            DINING_EMB = (_MODEL, d_mat, {int(i): k for k, i in enumerate(DINING["id"])})
        else:
            DINING_EMB = None
        EMB_ERROR = None
        try:
            import json
            import faiss
            os.makedirs("vector_db", exist_ok=True)
            index = faiss.IndexFlatIP(mat.shape[1])
            index.add(mat)
            faiss.write_index(index, os.path.join("vector_db", "places.index"))
            meta = json.loads(DF.to_json(orient="records", force_ascii=False))
            with open(os.path.join("vector_db", "metadata.json"), "w", encoding="utf-8") as f:
                json.dump(meta, f, ensure_ascii=False, indent=1)
        except Exception:
            pass
    except Exception as e:
        EMB_ERROR = str(e)


def sync_and_reload_data():
    """Đồng bộ từ Backend API (nếu đang chạy) vào CSV rồi nạp lại DF, LODGING, DINING và vector embedding."""
    global DF, LODGING, DINING
    dest_synced, _ = db_sync.sync_destinations_from_backend(DATA_PATH)
    lodg_synced, _ = db_sync.sync_lodgings_from_backend(LODGING_PATH)
    din_synced, _ = db_sync.sync_dinings_from_backend(DINING_PATH)
    DF = tp.load_places(DATA_PATH)
    LODGING = tp.load_lodging(LODGING_PATH) if os.path.exists(LODGING_PATH) else None
    DINING = tp.load_dining(DINING_PATH) if os.path.exists(DINING_PATH) else None
    if _MODEL is not None:
        _rebuild_embeddings()
    return {
        "status": "reloaded",
        "places": int(len(DF)),
        "dinings": int(len(DINING)) if DINING is not None else 0,
        "lodgings": int(len(LODGING)) if LODGING is not None else 0,
        "synced_destinations_from_db": dest_synced,
        "synced_dinings_from_db": din_synced,
        "synced_lodgings_from_db": lodg_synced,
    }


@asynccontextmanager
async def lifespan(app):
    """Đồng bộ dữ liệu mới nhất từ Backend, nạp model embedding và tính vector khi khởi động."""
    try:
        db_sync.sync_destinations_from_backend(DATA_PATH)
        db_sync.sync_lodgings_from_backend(LODGING_PATH)
        db_sync.sync_dinings_from_backend(DINING_PATH)
        global DF, LODGING, DINING
        DF = tp.load_places(DATA_PATH)
        LODGING = tp.load_lodging(LODGING_PATH) if os.path.exists(LODGING_PATH) else None
        DINING = tp.load_dining(DINING_PATH) if os.path.exists(DINING_PATH) else None
    except Exception:
        pass
    _rebuild_embeddings()
    yield


import re

def normalize_query(query: str) -> str:
    """Chuẩn hoá câu query tìm kiếm tiếng Việt và mở rộng các từ viết tắt phổ biến."""
    if not query:
        return ""
    q = query.strip()
    patterns = [
        (r'\bcf\b', 'cà phê'),
        (r'\bcafe\b', 'cà phê'),
        (r'\bks\b', 'khách sạn'),
        (r'\bđn\b', 'Đà Nẵng'),
        (r'\bha\b', 'Hội An'),
        (r'\bqn\b', 'Quảng Nam'),
        (r'\bq\.?ăn\b', 'quán ăn'),
    ]
    for pattern, repl in patterns:
        q = re.sub(pattern, repl, q, flags=re.IGNORECASE)
    return q


def query_scores(query):
    model, mat, _ = EMB
    expanded = normalize_query(query)
    q = model.encode([expanded], normalize_embeddings=True)[0]
    sims = mat @ q
    return {int(i): float(sims[k]) for k, i in enumerate(DF["id"])}


app = FastAPI(title="DanaGO AI Service", version="1.1", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def require_key(x_api_key: Optional[str] = Header(default=None)):
    if API_KEY and x_api_key != API_KEY:
        raise HTTPException(status_code=401, detail="API key không hợp lệ")


class CandidatesIn(BaseModel):
    query: Optional[str] = Field(default=None, max_length=300, description="Mô tả tự do, tiếng Việt")
    interests: List[str] = Field(default_factory=list, description="Nhóm sở thích, rỗng = tất cả")
    budget_pp: Optional[int] = Field(default=None, gt=0, description="Ngân sách mỗi người (VND), không bắt buộc")
    region: Optional[str] = None
    regions: List[str] = Field(default_factory=list, description="Danh sách khu vực trọng tâm người dùng chọn")
    per_group: int = Field(default=6, ge=1, le=30)
    top_k: int = Field(default=10, ge=1, le=100)
    include_food: bool = Field(default=True, description="Bao gồm quán ăn, quán cà phê trong kết quả")


class PlanIn(BaseModel):
    num_days: int = Field(ge=1, le=7)
    budget_pp: int = Field(gt=0, description="Ngân sách mỗi người cho cả chuyến (VND)")
    interests: List[str] = Field(default_factory=list)
    region: Optional[str] = None
    regions: List[str] = Field(default_factory=list, description="Danh sách khu vực trọng tâm người dùng chọn (rỗng = tất cả khu vực)")
    selected_ids: List[int] = Field(default_factory=list, description="Điểm tham quan người dùng đã chọn")
    lodging_ids: List[int] = Field(default_factory=list, description="Nơi nghỉ người dùng đã chọn, theo thứ tự từng đêm")
    include_meals: bool = Field(default=True, description="Có gợi ý quán ăn/quán cà phê cho bữa sáng, trưa, tối hay không (chi phí ăn uống tùy theo món, không tính vào ngân sách)")
    include_lodging: bool = Field(default=True, description="Có tính chi phí và xếp nơi lưu trú hay không")
    guests_per_room: int = Field(default=2, ge=1, le=10, description="Số người ở chung mỗi phòng (1 = đi 1 người / phòng riêng)")
    lodging_price_tier: Optional[str] = Field(default="auto", description="Phân khúc giá nơi lưu trú: auto, low (<=500k/đêm), mid (450k-1.3tr/đêm), high (>1.2tr/đêm)")
    places_per_day: int = Field(default=3, ge=2, le=3, description="Số địa điểm tham quan mỗi ngày: 2 hoặc 3")
    randomize: bool = Field(default=True, description="Đa dạng hoá kết quả để mỗi lần tạo lịch trình ra phương án mới")


@app.get("/health")
def health():
    return {
        "status": "ok",
        "places": int(len(DF)),
        "dinings": int(len(DINING)) if DINING is not None else 0,
        "lodgings": int(len(LODGING)) if LODGING is not None else 0,
        "embedding_loaded": EMB is not None,
        "embedding_error": EMB_ERROR,
        "modal_llm_configured": bool(os.environ.get("DANAGO_MODAL_LLM_URL", "").strip()),
    }


@app.post("/reload", dependencies=[Depends(require_key)])
@app.get("/reload", dependencies=[Depends(require_key)])
def reload_ai_data():
    """Đồng bộ ngay dữ liệu Destination & Lodging từ Backend DB vào CSV và nạp lại bộ nhớ AI."""
    return sync_and_reload_data()


@app.post("/lodging", dependencies=[Depends(require_key)])
def lodging(
    budget_pp: Optional[int] = None,
    region: Optional[str] = None,
    type: Optional[str] = None,
    price_tier: Optional[str] = None,
    top_k: Optional[int] = None,
):
    """Danh sách nơi nghỉ để người dùng chọn, xếp theo đánh giá, lọc theo ngân sách, phân khúc giá và loại nơi nghỉ."""
    if LODGING is None:
        raise HTTPException(status_code=503, detail="Chưa có dữ liệu nơi nghỉ")
    d = LODGING
    reg_list = tp._normalize_regions(region)
    if reg_list:
        d = d[d["region"].isin(reg_list)]
    if type:
        d = d[d["type"] == type]
    if budget_pp is not None:
        d = d[d["price_pp_night"] <= budget_pp]
    if price_tier and price_tier in tp.LODGING_TIERS:
        tier_cfg = tp.LODGING_TIERS[price_tier]
        sub = d[(d["price_per_night"] >= tier_cfg["min"]) & (d["price_per_night"] <= tier_cfg["max"])]
        if not sub.empty:
            d = sub
    d = d.sort_values(["avg_rating", "id"], ascending=[False, True])
    if top_k is not None and top_k > 0:
        d = d.head(top_k)
    cols = ["id", "name", "type", "region", "district", "latitude", "longitude", "price_per_night",
            "price_pp_night", "max_guests", "checkin", "checkout", "avg_rating", "address_url"]
    return {"count": len(d), "items": d[cols].to_dict("records")}


class DiningSearchIn(BaseModel):
    query: Optional[str] = Field(default=None, max_length=300, description="Tên quán, món ăn đặc sản hoặc mô tả quán")
    type: Optional[str] = Field(default=None, description="quan_an | nha_hang | ca_phe")
    district: Optional[str] = Field(default=None, description="Quận / Huyện cụ thể")
    region: Optional[str] = Field(default=None, description="Khu vực địa lý")
    price_max: Optional[int] = Field(default=None, gt=0, description="Mức giá tối đa mỗi người (VND)")
    top_k: int = Field(default=5, ge=1, le=100)


@app.post("/dining", dependencies=[Depends(require_key)])
def search_dining(body: DiningSearchIn = DiningSearchIn()):
    """Tìm kiếm quán ăn địa phương, nhà hàng, cà phê (khớp tool search_dining của Qwen v6)."""
    if DINING is None or len(DINING) == 0:
        raise HTTPException(status_code=503, detail="Chưa có dữ liệu ẩm thực")
    d = DINING.copy()

    reg_list = tp._normalize_regions(body.region)
    if reg_list:
        d = d[d["region"].isin(reg_list)]

    if body.district and body.district.strip():
        dist_q = body.district.strip().lower()
        sub = d[d["district"].astype(str).str.lower().str.contains(dist_q, na=False)]
        if not sub.empty:
            d = sub

    if body.type and body.type.strip():
        t_q = body.type.strip()
        if "type" in d.columns:
            sub = d[d["type"].astype(str) == t_q]
            if not sub.empty:
                d = sub

    if body.price_max is not None and body.price_max > 0:
        price_col = "price_min" if "price_min" in d.columns else "price_est"
        sub = d[d[price_col].fillna(0).astype(float) <= float(body.price_max)]
        if not sub.empty:
            d = sub

    q = (body.query or "").strip()
    if q and len(d) > 0:
        expanded_q = normalize_query(q).lower()
        sem_map = {}
        if DINING_EMB is not None:
            model, d_mat, id_to_idx = DINING_EMB
            q_vec = model.encode([expanded_q], normalize_embeddings=True)[0]
            sims = d_mat @ q_vec
            sem_map = {did: float(sims[idx]) for did, idx in id_to_idx.items()}

        def _score_row(r):
            did = int(r["id"])
            sem = sem_map.get(did, 0.0)
            name_l = str(r.get("name", "")).lower()
            dishes_l = str(r.get("dishes", "")).lower()
            desc_l = str(r.get("description", "")).lower()
            lex = 0.0
            if expanded_q in name_l:
                lex += 0.45
            if expanded_q in dishes_l:
                lex += 0.35
            elif expanded_q in desc_l:
                lex += 0.15
            return sem + lex + float(r.get("avg_rating", 4.3)) * 0.05

        d = d.assign(_score=[_score_row(r) for _, r in d.iterrows()])
        d = d.sort_values(["_score", "avg_rating", "id"], ascending=[False, False, True])
    else:
        d = d.sort_values(["avg_rating", "id"], ascending=[False, True])

    if body.top_k and body.top_k > 0:
        d = d.head(body.top_k)

    desired_cols = [
        "id", "name", "type", "category", "region", "district", "address",
        "dishes", "latitude", "longitude", "open_hm", "close_hm",
        "price_min", "price_max", "price_est", "price_text", "avg_rating", "address_url"
    ]
    avail_cols = [c for c in desired_cols if c in d.columns]
    clean_df = d[avail_cols].where(d[avail_cols].notna(), None)
    return {"count": len(clean_df), "items": clean_df.to_dict("records")}


@app.post("/candidates", dependencies=[Depends(require_key)])
def candidates(body: CandidatesIn):
    q = (body.query or "").strip()
    interests = body.interests or []
    if not q and body.budget_pp is None and not interests:
        interests = tp.INTERESTS
    scores = None
    if q:
        if EMB is None:
            raise HTTPException(status_code=503, detail=f"Chưa nạp được model embedding: {EMB_ERROR}")
        scores = query_scores(q)
    effective_regions = body.regions if body.regions else body.region
    try:
        res = tp.get_candidates(DF, interests, body.budget_pp, effective_regions,
                                body.per_group, scores, body.top_k,
                                include_food=body.include_food)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {"query": q or None, "budget_pp": body.budget_pp,
            "ranked_by": "embedding" if scores else "rating",
            "top": res["top"], "groups": res["groups"]}


@app.post("/plan", dependencies=[Depends(require_key)])
def plan(body: PlanIn):
    try:
        if body.interests:
            bad = [i for i in body.interests if i not in tp.INTERESTS]
            if bad:
                raise ValueError(f"Nhóm sở thích không hợp lệ: {bad}")
        effective_regions = body.regions if body.regions else body.region
        return tp.make_plan(
            DF, body.num_days, body.budget_pp, body.interests, effective_regions,
            body.selected_ids,
            lodging_df=LODGING if body.include_lodging else None,
            lodging_ids=body.lodging_ids,
            include_meals=body.include_meals,
            include_lodging=body.include_lodging,
            guests_per_room=body.guests_per_room,
            lodging_price_tier=body.lodging_price_tier or "auto",
            places_per_day=body.places_per_day,
            randomize=body.randomize,
            dining_df=DINING,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


class ChatHistoryItem(BaseModel):
    role: str = Field(description="user | assistant")
    content: str


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=2000, description="Tin nhắn của người dùng")
    history: List[ChatHistoryItem] = Field(default_factory=list, description="Lịch sử hội thoại trước đó")
    user_profile: Optional[Dict[str, Any]] = Field(default=None, description="Sở thích & ngân sách của người dùng")


@app.post("/chat", dependencies=[Depends(require_key)])
def chat_assistant(body: ChatIn):
    """Trợ lý AI DanaGO (gọi Qwen2.5-3B-LoRA-v6 trên Modal + thực thi 5 công cụ thật)."""
    try:
        return chatbot.run_chat_turn(
            body.message,
            history=[h.model_dump() for h in body.history],
            user_profile=body.user_profile,
            df_places=DF,
            df_dining=DINING,
            df_lodging=LODGING,
            query_scores_fn=query_scores if EMB is not None else None,
            dining_emb_tuple=DINING_EMB,
            normalize_query_fn=normalize_query,
        )
    except RuntimeError as e:
        raise HTTPException(status_code=502, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi xử lý chat AI: {e}")