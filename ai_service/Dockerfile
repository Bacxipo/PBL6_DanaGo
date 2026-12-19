FROM python:3.11-slim

WORKDIR /app

# Cài PyTorch bản CPU trước để giảm dung lượng image khi deploy Hugging Face Spaces
RUN pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Hugging Face Spaces chạy container với user UID 1000; cấp quyền ghi cho data/, vector_db/ và cache Hugging Face
RUN mkdir -p /app/data /app/vector_db /tmp/huggingface && \
    chmod -R 777 /app/data /app/vector_db /tmp/huggingface

ENV HF_HOME=/tmp/huggingface \
    PYTHONUNBUFFERED=1

EXPOSE 7860

CMD ["uvicorn", "api:app", "--host", "0.0.0.0", "--port", "7860"]
