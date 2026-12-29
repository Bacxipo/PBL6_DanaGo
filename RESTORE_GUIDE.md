# Hướng dẫn khôi phục & chạy lại PBL6_DanaGo

> Tài liệu này dùng cho cả người dùng và AI đọc để dựng lại toàn bộ hệ thống (Database, Storage, AI trên Modal, Backend, Web) từ bản sao lưu sau khi đóng đồ án.

---

## 1. Trạng thái hiện tại khi đóng đồ án (2026-12-29)

- **Dữ liệu Supabase** đã được backup vào file `supabase_backup_2026-12-29.zip` tại thư mục gốc, gồm:
  - `database/schema_postgresql.sql`: Cấu trúc bảng PostgreSQL.
  - `database/public_data.sql`: Dữ liệu `INSERT` cho toàn bộ 30 bảng `public` (tắt kiểm tra khóa ngoại tạm thời bằng `session_replication_role = replica`).
  - `database/json/` & `database/csv/`: Dữ liệu xuất từng bảng (gồm `public` và các bảng có dữ liệu của `auth`, `storage`).
  - `storage/`: Toàn bộ **1.109 file** từ 7 bucket:
    - `destination_image`
    - `review_image`
    - `event_image`
    - `avater_image` *(giữ nguyên tên bucket có chữ `avater`)*
    - `lodgings_image`
    - `feeds_image`
    - `dinings_image`
  - `manifest.json`: Thống kê số dòng từng bảng và số file đã tải.
- **AI trên Modal** đã được dừng (`stopped`):
  - `danago-qwen-v6` (`ai_service/modal_qwen_server.py`) — LLM Qwen2.5-3B + LoRA v6.
  - `danago-ai-service` (`ai_service/modal_api_server.py`) — FastAPI AI service (Vector search, Trip Planner, Chatbot).

---

## 2. Khôi phục Database & Storage (Supabase mới hoặc PostgreSQL local)

### Bước 2.1. Tạo project & cấu hình `.env`
1. Tạo project Supabase mới (hoặc dùng PostgreSQL local).
2. Dựa vào `api/.env.example`, tạo file `api/.env` với:
   - `PORT=5000`
   - `DATABASE_URL="postgresql://..."`
   - `SUPABASE_URL="https://<REF>.supabase.co"`
   - `SUPABASE_SERVICE_ROLE_KEY="..."`
3. Giải nén `supabase_backup_2026-12-29.zip` vào một thư mục tạm (ví dụ `./restore_tmp/`).

### Bước 2.2. Nạp Schema & Dữ liệu PostgreSQL
Chạy lần lượt 2 file SQL vào database đích (qua `psql "$DATABASE_URL"` hoặc SQL Editor trên Supabase):
1. `restore_tmp/database/schema_postgresql.sql`
2. `restore_tmp/database/public_data.sql`

> **Lưu ý:** Nếu dùng `auth.users` của Supabase, tạo lại user hoặc đối chiếu `database/json/auth/users.json` trước khi cần đăng nhập bằng Supabase Auth cũ.

### Bước 2.3. Upload lại Supabase Storage
1. Tạo đủ **7 bucket** (public nếu app đọc URL trực tiếp):
   `destination_image`, `review_image`, `event_image`, `avater_image`, `lodgings_image`, `feeds_image`, `dinings_image`.
2. Upload toàn bộ file trong `restore_tmp/storage/<bucket_name>/` lên đúng bucket và giữ nguyên đường dẫn con.
3. Nếu đổi sang Supabase project mới (đổi domain `https://<OLD_REF>.supabase.co`), cần cập nhật lại các cột URL ảnh trong database sang `<NEW_REF>` bằng câu lệnh `UPDATE ... REPLACE(...)` trên các bảng ảnh (`destination_image`, `dining_image`, `lodging_image`, `event_image`, `review_image`, `feed_post_image`, `user`, v.v.).

---

## 3. Bật lại AI Service (Modal hoặc Local)

### Cách A: Chạy trên đám mây Modal (khuyên dùng, không cần GPU máy cá nhân)
Chạy trong thư mục `ai_service/`:

1. Cài/kích hoạt venv và đăng nhập Modal (nếu là máy mới):
   ```powershell
   .\venv\Scripts\Activate.ps1
   .\venv\Scripts\modal.exe setup
   ```
2. Deploy LLM Qwen2.5-3B + LoRA v6:
   ```powershell
   .\venv\Scripts\modal.exe deploy modal_qwen_server.py
   ```
   Copy URL HTTPS Modal in ra (dạng `https://<user>--danago-qwen-v6-qwenservice-chat.modal.run`).
3. Tạo/cập nhật Secret `danago-ai-env` trên Modal (nếu URL Backend hoặc LLM thay đổi):
   ```powershell
   .\venv\Scripts\modal.exe secret create danago-ai-env `
     DANAGO_BACKEND_URL="http://localhost:5000" `
     DANAGO_MODAL_LLM_URL="<LINK_MODAL_QWEN_CUA_BAN>"
   ```
   *(Nếu secret `danago-ai-env` đã tồn tại, dùng `--force` hoặc cập nhật trên Modal dashboard).*
4. Deploy AI API Service:
   ```powershell
   .\venv\Scripts\modal.exe deploy modal_api_server.py
   ```
   Lấy URL HTTPS của `danago-ai-service` để cấu hình cho Backend/Web (`AI_SERVICE_URL` / `NEXT_PUBLIC_AI_API_URL`).

### Cách B: Chạy AI Service ở Local (port 8000)
1. Tạo `ai_service/.env` từ `ai_service/.env.example`, điền `DANAGO_MODAL_LLM_URL` và `DANAGO_BACKEND_URL=http://localhost:5000`.
2. Chạy:
   ```powershell
   cd ai_service
   .\venv\Scripts\Activate.ps1
   uvicorn api:app --port 8000 --reload
   ```

---

## 4. Chạy lại Backend, Web & Mobile

- **Cài dependencies:** `pnpm install` ở thư mục gốc.
- **Chạy bằng pnpm (dev):**
  - API (`:5000`): `pnpm dev:api`
  - Web du khách (`:3000`): `pnpm dev:web`
  - Web quản trị (`:3001`): `pnpm dev:admin`
- **Hoặc chạy bằng Docker:**
  - Chuẩn bị `api/.env`, `web/.env.local` và `WebAdmin/.env` (xem `WebAdmin/.env.example` nếu cần)
  - Chạy `pnpm docker:up` (xem `docker-compose.yml`).
- **Mobile (`DanaGo/`):** Flutter app trong `DanaGo/lib/`.

---

## 5. Prompt mẫu để nhờ AI làm giúp khi tải project về lại

> *"Hãy đọc file `RESTORE_GUIDE.md` và `AGENTS.md`. Tôi đã có sẵn file backup `supabase_backup_2026-12-29.zip` (hoặc đã giải nén) và file `.env` cho Supabase mới. Hãy giúp tôi: (1) khôi phục database và upload 7 bucket storage từ bản backup lên Supabase mới, (2) deploy lại 2 app AI lên Modal (`modal_qwen_server.py` và `modal_api_server.py`), và (3) khởi chạy lại API + Web để kiểm tra hoạt động."*
