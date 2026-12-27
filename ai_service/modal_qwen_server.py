r"""
modal_qwen_server.py - Triển khai model Qwen2.5-3B + LoRA v6 của DanaGO lên đám mây Modal (Serverless GPU).

Máy cá nhân KHÔNG cần cài Docker hay tải model nặng.
Cách triển khai (chỉ làm 1 lần):
  1. Đăng nhập Modal:
       .\venv\Scripts\modal.exe setup
  2. Deploy lên đám mây Modal lấy link API cố định:
       .\venv\Scripts\modal.exe deploy modal_qwen_server.py
  3. Copy đường link HTTPS mà Modal in ra (dạng https://<username>--danago-qwen-v6-qwenservice-chat.modal.run)
     rồi gán vào biến môi trường DANAGO_MODAL_LLM_URL của ai_service (hoặc trong file .env).
"""
import json
import os
import re
from typing import Any, Dict, List, Optional

import modal

APP_NAME = "danago-qwen-v6"
BASE_MODEL = "Qwen/Qwen2.5-3B-Instruct"
LORA_REPO = "thaitoan1908/danago-qwen2.5-3b-lora-v6"

TOOL_CALL_RE = re.compile(r"<tool_call>\s*(\{.*?\})\s*</tool_call>", re.DOTALL)

# Lưu cache model vào Volume trên đám mây Modal để lần bật sau chỉ mất vài giây
hf_volume = modal.Volume.from_name("danago-hf-cache", create_if_missing=True)

image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install(
        "torch>=2.4.0",
        "transformers>=4.46.0",
        "peft>=0.13.0",
        "bitsandbytes>=0.44.0",
        "accelerate>=0.34.0",
        "huggingface_hub>=0.26.0",
        "fastapi[standard]",
    )
    .env({"HF_HOME": "/cache/huggingface"})
)

app = modal.App(APP_NAME)


def extract_tool_calls_and_text(raw_text: str):
    """Tách các thẻ <tool_call>{...}</tool_call> của Qwen2.5 thành danh sách tool_calls chuẩn."""
    tool_calls = []
    for match in TOOL_CALL_RE.finditer(raw_text):
        try:
            parsed = json.loads(match.group(1))
            if isinstance(parsed, dict) and parsed.get("name"):
                args = parsed.get("arguments", {})
                if isinstance(args, str):
                    try:
                        args = json.loads(args)
                    except Exception:
                        args = {}
                tool_calls.append(
                    {
                        "type": "function",
                        "function": {
                            "name": str(parsed["name"]),
                            "arguments": args if isinstance(args, dict) else {},
                        },
                    }
                )
        except Exception:
            continue

    clean_text = TOOL_CALL_RE.sub("", raw_text).strip()
    return clean_text, tool_calls


@app.cls(
    image=image,
    gpu="T4",
    volumes={"/cache": hf_volume},
    scaledown_window=300,  # Giữ ấm GPU 5 phút sau lượt gọi cuối, sau đó tự tắt về 0$
    timeout=180,
)
class QwenService:
    @modal.enter()
    def load_model(self):
        import torch
        from peft import PeftModel
        from transformers import AutoModelForCausalLM, AutoTokenizer

        print(f"[Modal] Đang nạp tokenizer & base model FP16: {BASE_MODEL}")
        self.tok = AutoTokenizer.from_pretrained(BASE_MODEL)
        self.tok.pad_token = self.tok.pad_token or "<|endoftext|>"

        # T4 có 16GB VRAM trong khi Qwen2.5-3B FP16 chỉ tốn ~6.2GB VRAM.
        # Nạp thẳng FP16 + merge_and_unload() giúp gộp LoRA vào trọng số gốc,
        # chạy nhanh gấp 5-6 lần (và rẻ hơn 5 lần) so với giải nén 4-bit từng token!
        base = AutoModelForCausalLM.from_pretrained(
            BASE_MODEL,
            device_map={"": 0},
            torch_dtype=torch.float16,
            attn_implementation="sdpa",
        )

        print(f"[Modal] Đang gắn & gộp LoRA adapter: {LORA_REPO}")
        peft_model = PeftModel.from_pretrained(base, LORA_REPO)
        self.model = peft_model.merge_and_unload()
        self.model.eval()
        self.model.config.use_cache = True
        hf_volume.commit()
        print("[Modal] Sẵn sàng phục vụ DanaGO Qwen-v6 (FP16 Merged)!")

    @modal.fastapi_endpoint(method="POST")
    def chat(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        import torch

        expected_key = os.environ.get("DANAGO_MODAL_API_KEY", "").strip()
        if expected_key and payload.get("api_key") != expected_key:
            return {"error": "Invalid API key", "content": "", "tool_calls": []}

        messages: List[Dict[str, Any]] = payload.get("messages") or []
        tools: Optional[List[Dict[str, Any]]] = payload.get("tools") or None
        max_new_tokens = int(payload.get("max_new_tokens") or 384)
        temperature = float(payload.get("temperature") or 0.0)

        if not messages:
            return {"error": "messages is empty", "content": "", "tool_calls": []}

        prompt = self.tok.apply_chat_template(
            messages,
            tools=tools,
            tokenize=False,
            add_generation_prompt=True,
        )
        inp = self.tok(prompt, return_tensors="pt", add_special_tokens=False).to(self.model.device)

        eos_ids = list(
            {
                tid
                for tid in [
                    self.tok.eos_token_id,
                    self.tok.convert_tokens_to_ids("<|im_end|>"),
                    self.tok.convert_tokens_to_ids("<|endoftext|>"),
                ]
                if isinstance(tid, int) and tid >= 0
            }
        )
        gen_kwargs: Dict[str, Any] = {
            "max_new_tokens": min(max(32, max_new_tokens), 1536),
            "pad_token_id": self.tok.pad_token_id,
            "eos_token_id": eos_ids,
        }
        if temperature > 0.01:
            gen_kwargs.update({"do_sample": True, "temperature": temperature, "top_p": 0.9})
        else:
            gen_kwargs.update({"do_sample": False})

        with torch.no_grad():
            out = self.model.generate(**inp, **gen_kwargs)

        raw_text = self.tok.decode(
            out[0][inp["input_ids"].shape[1] :],
            skip_special_tokens=True,
        )
        clean_text, tool_calls = extract_tool_calls_and_text(raw_text)
        return {
            "content": clean_text,
            "tool_calls": tool_calls,
            "raw": raw_text,
            "model": LORA_REPO,
        }
