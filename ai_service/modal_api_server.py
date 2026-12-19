r"""
modal_api_server.py - Triển khai toàn bộ DanaGO AI Service (api.py) lên đám mây Modal (CPU, miễn phí trong hạn mức Free Tier).

Cách triển khai (chạy trong thư mục ai_service/):
  1. Tạo Secret trên Modal (hoặc qua CLI) chứa biến môi trường:
       .\venv\Scripts\modal.exe secret create danago-ai-env `
         DANAGO_BACKEND_URL="https://pbl6-danago.onrender.com" `
         DANAGO_MODAL_LLM_URL="<LINK_MODAL_QWEN_CUA_BAN>"
  2. Deploy lên Modal lấy link HTTPS cố định:
       .\venv\Scripts\modal.exe deploy modal_api_server.py
  3. Copy link HTTPS mà Modal in ra rồi gán vào biến môi trường AI_SERVICE_URL trên Render Backend.
"""
import os
import sys

import modal

APP_NAME = "danago-ai-service"

hf_volume = modal.Volume.from_name("danago-hf-cache", create_if_missing=True)

image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install("torch", index_url="https://download.pytorch.org/whl/cpu")
    .pip_install(
        "fastapi>=0.115.0",
        "uvicorn[standard]>=0.30.0",
        "pydantic>=2.0.0",
        "python-dotenv>=1.0.0",
        "numpy>=1.26.0",
        "pandas>=2.2.0",
        "sentence-transformers>=3.0.0",
        "faiss-cpu>=1.8.0",
    )
    .env({"HF_HOME": "/cache/huggingface", "PYTHONUNBUFFERED": "1"})
    .add_local_dir(
        ".",
        remote_path="/app",
        ignore=["venv", "__pycache__", "*.pyc", ".env", "vector_db"],
    )
)

app = modal.App(APP_NAME)


@app.function(
    image=image,
    cpu=2.0,
    memory=2048,
    volumes={"/cache": hf_volume},
    secrets=[modal.Secret.from_name("danago-ai-env")],
    scaledown_window=300,
    timeout=180,
)
@modal.asgi_app()
def fastapi_app():
    os.chdir("/app")
    if "/app" not in sys.path:
        sys.path.insert(0, "/app")
    import api

    return api.app
