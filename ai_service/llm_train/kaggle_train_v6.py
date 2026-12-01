#!/usr/bin/env python3
"""
kaggle_train_v6.py - QLoRA fine-tune Qwen2.5-3B-Instruct cho DanaGO v6 (5 tools:
search_places, search_dining, search_lodging, plan_trip, get_user_profile) trên Kaggle GPU T4/P100.

Điểm nâng cấp so với bản v5:
  - Hỗ trợ 5 tools từ tool_schema.json (đã tách riêng search_dining và thêm search_lodging).
  - Tăng MAX_LEN = 3072 để KHÔNG làm rơi các hội thoại đa bước (search_* -> plan_trip).
  - Bổ sung hàm evaluate_human() chấm trực tiếp trên eval_human.csv (đúng tool, đủ must_have,
    không vi phạm must_not_have) bên cạnh eval tập val.
  - Sửa lỗi import trùng, đặt OUT_DIR và HF_REPO mới (v6) để không ghi đè bản v5.
"""
import json
import os
import random
import re

os.environ["CUDA_VISIBLE_DEVICES"] = "0"   # Khóa chạy trên 1 GPU (tránh lỗi DataParallel của 4-bit trên T4 x2)
os.environ["PYTORCH_CUDA_ALLOC_CONF"] = "expandable_segments:True"

import pandas as pd
import torch
from peft import LoraConfig, get_peft_model
from torch.utils.data import Dataset
from transformers import (
    AutoModelForCausalLM,
    AutoTokenizer,
    BitsAndBytesConfig,
    Trainer,
    TrainingArguments,
)

BASE = "Qwen/Qwen2.5-3B-Instruct"
TOOL_CALL_RE = re.compile(r"<tool_call>\s*(\{.*?\})\s*</tool_call>", re.S)

# =====================================================================
# CẤU HÌNH PHIÊN BẢN v6 (CHỈNH TẠI ĐÂY)
# =====================================================================
OUT_DIR = "/kaggle/working/qwen_lora_v6"
HF_REPO = "thaitoan1908/dana_qwen_travel_v6"   # Repo mới cho v6, không ghi đè v5
MAX_LEN = 2560                                 # Đủ chứa 5 tools + hội thoại multi-step, giảm tốn thời gian pad
EPOCHS = 2                                     # 2 epoch là tối ưu (20 bước loss đã giảm xuống 0.21)
MAX_STEPS = -1                                 # Đặt 20 để test nhanh, -1 để train đầy đủ
EVAL_BASE_BEFORE_TRAIN = True                  # Chấm điểm Qwen gốc trước khi fine-tune để có bảng so sánh với v6
EVAL_VAL_N = 60
PUSH_TO_HUB = True


def find(name, required=True):
    for root, _, files in os.walk("/kaggle/input"):
        if name in files:
            return os.path.join(root, name)
    if required:
        raise FileNotFoundError(f"Không thấy {name} trong /kaggle/input. Kiểm tra đã Add dataset chưa.")
    return None


def get_hf_token():
    from kaggle_secrets import UserSecretsClient
    return UserSecretsClient().get_secret("HF_TOKEN")


def encode(example, tok, max_len):
    """Chỉ tính loss trên phần assistant (tool_calls và câu trả lời), các phần khác gán -100."""
    msgs, tools = example["messages"], example["tools"]
    full = tok.apply_chat_template(msgs, tools=tools, tokenize=False)
    spans = []
    for i, m in enumerate(msgs):
        if m["role"] != "assistant":
            continue
        before = tok.apply_chat_template(msgs[:i], tools=tools, tokenize=False, add_generation_prompt=True)
        upto = tok.apply_chat_template(msgs[: i + 1], tools=tools, tokenize=False)
        if not (full.startswith(upto) and upto.startswith(before)):
            return None
        spans.append((len(before), len(upto)))

    enc = tok(full, return_offsets_mapping=True, add_special_tokens=False)
    if len(enc["input_ids"]) > max_len:
        return None

    labels = []
    for tid, (s, e) in zip(enc["input_ids"], enc["offset_mapping"]):
        inside = any(s >= a and e <= b for a, b in spans)
        labels.append(tid if inside else -100)
    return {"input_ids": enc["input_ids"], "attention_mask": enc["attention_mask"], "labels": labels}


class ToolDataset(Dataset):
    def __init__(self, examples):
        self.items = examples

    def __len__(self):
        return len(self.items)

    def __getitem__(self, i):
        return self.items[i]


def collate(batch, pad_id):
    n = max(len(b["input_ids"]) for b in batch)
    ids, att, lab = [], [], []
    for b in batch:
        k = n - len(b["input_ids"])
        ids.append(b["input_ids"] + [pad_id] * k)
        att.append(b["attention_mask"] + [0] * k)
        lab.append(b["labels"] + [-100] * k)
    return {
        "input_ids": torch.tensor(ids),
        "attention_mask": torch.tensor(att),
        "labels": torch.tensor(lab),
    }


def parse_kv_list(s):
    if pd.isna(s) or not str(s).strip():
        return {}
    out = {}
    for part in str(s).split(";"):
        part = part.strip()
        if not part:
            continue
        if "=" in part:
            k, v = part.split("=", 1)
            out[k.strip()] = v.strip()
        else:
            out[part] = None
    return out


def evaluate_human(model, tok, eval_csv_path, schema_path, label="v6"):
    """Bước 6: Đánh giá chuẩn trên bộ test người thật (eval_human.csv)."""
    with open(schema_path, encoding="utf-8") as f:
        schema = json.load(f)
    tools = schema["tools"]
    sys_prompt = schema["system_prompt"]
    df = pd.read_csv(eval_csv_path, encoding="utf-8-sig")

    was_training = model.training
    model.eval()
    model.config.use_cache = True
    tool_ok = must_have_ok = must_not_ok = 0
    tool_cases = 0
    mistakes = []

    for _, row in df.iterrows():
        query = str(row["query"])
        exp_tool = str(row["expected_tool"]).strip()
        must_have = parse_kv_list(row.get("must_have", ""))
        must_not = set(parse_kv_list(row.get("must_not_have", "")).keys())

        msgs = [
            {"role": "system", "content": sys_prompt},
            {"role": "user", "content": query},
        ]
        prompt = tok.apply_chat_template(msgs, tools=tools, tokenize=False, add_generation_prompt=True)
        inp = tok(prompt, return_tensors="pt", add_special_tokens=False).to(model.device)
        with torch.no_grad():
            out = model.generate(**inp, max_new_tokens=220, do_sample=False)
        text = tok.decode(out[0][inp["input_ids"].shape[1]:], skip_special_tokens=True)

        m = TOOL_CALL_RE.search(text)
        pred = None
        if m:
            try:
                pred = json.loads(m.group(1))
            except Exception:
                pred = None

        pred_tool = pred.get("name") if isinstance(pred, dict) else "NONE"
        pred_args = pred.get("arguments", {}) if isinstance(pred, dict) else {}

        is_tool_right = (pred_tool == exp_tool)
        tool_ok += int(is_tool_right)

        if exp_tool != "NONE":
            tool_cases += 1
            mh_ok = is_tool_right and all(
                (k in pred_args) and (v is None or str(pred_args.get(k)).lower() == str(v).lower())
                for k, v in must_have.items()
            )
            mn_ok = is_tool_right and all(k not in pred_args for k in must_not)
            must_have_ok += int(mh_ok)
            must_not_ok += int(mn_ok)
            if not (is_tool_right and mh_ok and mn_ok):
                mistakes.append((query, exp_tool, must_have, pred_tool, pred_args))
        else:
            if not is_tool_right:
                mistakes.append((query, "NONE", {}, pred_tool, pred_args))

    total = len(df)
    print(f"\n================ [{label}] ĐÁNH GIÁ TRÊN EVAL_HUMAN ({total} câu) ================")
    print(f"  1. Đúng tool (gồm cả NONE)     : {tool_ok}/{total} ({tool_ok/max(1,total)*100:.1f}%)")
    if tool_cases:
        print(f"  2. Đủ tham số bắt buộc (must)  : {must_have_ok}/{tool_cases} ({must_have_ok/tool_cases*100:.1f}%)")
        print(f"  3. Không tham số cấm (must_not): {must_not_ok}/{tool_cases} ({must_not_ok/tool_cases*100:.1f}%)")
    print(f"\n  Chi tiết tối đa 10 câu sai ({label}):")
    for q, et, mh, pt, pa in mistakes[:10]:
        print(f"   - '{q}' | kỳ vọng={et} {mh} | thực tế={pt} {pa}")

    model.config.use_cache = False
    if was_training:
        model.train()


def evaluate_multistep_id_grounding(model, tok, val_path):
    """Kiểm tra tiêu chí 4: Khi gọi plan_trip ở bước sau search_*, model có bịa selected_ids/lodging_ids không."""
    val_raw = json.load(open(val_path, encoding="utf-8"))
    multi_samples = [x for x in val_raw if x.get("meta", {}).get("type") == "multi_step_search_plan"]
    if not multi_samples:
        return
    model.eval()
    model.config.use_cache = True
    total_checks = grounded_ok = 0

    for ex in multi_samples[:30]:
        msgs, tools = ex["messages"], ex["tools"]
        seen_places, seen_lodgings = set(), set()
        for i, m in enumerate(msgs):
            if m["role"] == "tool":
                data = json.loads(m["content"])
                if m["name"] == "search_places" and isinstance(data, list):
                    seen_places.update(int(x["id"]) for x in data if "id" in x)
                elif m["name"] == "search_lodging" and isinstance(data, list):
                    seen_lodgings.update(int(x["id"]) for x in data if "id" in x)
            elif m["role"] == "assistant" and m.get("tool_calls"):
                fn = m["tool_calls"][0]["function"]["name"]
                if fn == "plan_trip":
                    total_checks += 1
                    prompt = tok.apply_chat_template(msgs[:i], tools=tools, tokenize=False, add_generation_prompt=True)
                    inp = tok(prompt, return_tensors="pt", add_special_tokens=False).to(model.device)
                    with torch.no_grad():
                        out = model.generate(**inp, max_new_tokens=220, do_sample=False)
                    text = tok.decode(out[0][inp["input_ids"].shape[1]:], skip_special_tokens=True)
                    mt = TOOL_CALL_RE.search(text)
                    pred = json.loads(mt.group(1)) if mt else {}
                    p_args = pred.get("arguments", {}) if isinstance(pred, dict) else {}
                    s_ids = p_args.get("selected_ids", [])
                    l_ids = p_args.get("lodging_ids", [])
                    no_fake = (
                        pred.get("name") == "plan_trip"
                        and all(int(x) in seen_places for x in s_ids)
                        and all(int(x) in seen_lodgings for x in l_ids)
                    )
                    grounded_ok += int(no_fake)

    if total_checks:
        print(f"  4. Không bịa ID (multi-step)   : {grounded_ok}/{total_checks} ({grounded_ok/total_checks*100:.1f}%)")
    model.config.use_cache = False


def run():
    TRAIN_PATH = find("llm_train_v6_balanced.json", required=False) or find("llm_train_v6.json")
    VAL_PATH = find("llm_val_v6.json")
    EVAL_HUMAN_PATH = find("eval_human.csv", required=False)
    SCHEMA_PATH = find("tool_schema.json", required=False)
    print("Train:", TRAIN_PATH)
    print("Val  :", VAL_PATH)

    tok = AutoTokenizer.from_pretrained(BASE)
    tok.pad_token = tok.pad_token or "<|endoftext|>"

    train_raw = json.load(open(TRAIN_PATH, encoding="utf-8"))
    encoded = [encode(e, tok, MAX_LEN) for e in train_raw]
    skipped = sum(x is None for x in encoded)
    encoded = [x for x in encoded if x is not None]
    print(f"Train: {len(encoded)} mẫu hợp lệ (bỏ {skipped} mẫu lỗi template hoặc > {MAX_LEN} token)")

    bnb = BitsAndBytesConfig(
        load_in_4bit=True,
        bnb_4bit_quant_type="nf4",
        bnb_4bit_compute_dtype=torch.float16,
        bnb_4bit_use_double_quant=True,
    )
    model = AutoModelForCausalLM.from_pretrained(
        BASE,
        quantization_config=bnb,
        device_map={"": 0},
        torch_dtype=torch.float16,
        attn_implementation="sdpa",
    )

    if EVAL_BASE_BEFORE_TRAIN and EVAL_HUMAN_PATH and SCHEMA_PATH and MAX_STEPS == -1:
        evaluate_human(model, tok, EVAL_HUMAN_PATH, SCHEMA_PATH, label="Qwen-2.5-3B GỐC (Chưa fine-tune)")

    model.config.use_cache = False
    model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False})
    model.enable_input_require_grads()

    lora = LoraConfig(
        r=16,
        lora_alpha=32,
        lora_dropout=0.05,
        task_type="CAUSAL_LM",
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    )
    model = get_peft_model(model, lora)
    model.print_trainable_parameters()

    targs = TrainingArguments(
        output_dir="/kaggle/working/checkpoints_v6",
        per_device_train_batch_size=1,
        gradient_accumulation_steps=16,
        learning_rate=2e-4,
        num_train_epochs=EPOCHS,
        max_steps=MAX_STEPS,
        lr_scheduler_type="cosine",
        warmup_steps=20,
        fp16=True,
        logging_steps=10,
        save_strategy="no",
        optim="paged_adamw_8bit",
        gradient_checkpointing=True,
        remove_unused_columns=False,
        report_to="none",
    )
    trainer = Trainer(
        model=model,
        args=targs,
        train_dataset=ToolDataset(encoded),
        data_collator=lambda b: collate(b, tok.pad_token_id),
    )
    trainer.train()

    model.save_pretrained(OUT_DIR)
    tok.save_pretrained(OUT_DIR)
    print(f"\nĐã lưu adapter v6 tại: {OUT_DIR}")

    if EVAL_HUMAN_PATH and SCHEMA_PATH:
        evaluate_human(model, tok, EVAL_HUMAN_PATH, SCHEMA_PATH, label="DanaGO Qwen-v6 (Sau fine-tune)")
        evaluate_multistep_id_grounding(model, tok, VAL_PATH)

    if PUSH_TO_HUB:
        from huggingface_hub import HfApi
        token = get_hf_token()
        api = HfApi(token=token)
        api.create_repo(repo_id=HF_REPO, exist_ok=True, repo_type="model")
        api.upload_folder(folder_path=OUT_DIR, repo_id=HF_REPO, repo_type="model")
        print(f"\nĐã đẩy adapter v6 lên: https://huggingface.co/{HF_REPO}")


if __name__ == "__main__":
    run()
