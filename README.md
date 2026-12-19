# DanaGO — Nền tảng Du lịch Thông minh (PBL6)

**DanaGO** (`danago-monorepo`) là hệ thống hỗ trợ khám phá địa điểm, ăn uống, lưu trú, sự kiện, chia sẻ cộng đồng và lập lịch trình du lịch thông minh bằng AI (khu vực Đà Nẵng – Quảng Nam).

---

## 1. Tính năng chính

### Dành cho Du khách (`web/` & `DanaGo/`)
- **Tài khoản & Cá nhân hóa**: Đăng ký, đăng nhập (JWT / Google), quên mật khẩu, cập nhật hồ sơ/avatar và chọn danh mục sở thích du lịch.
- **Khám phá & Tìm kiếm**: Xem địa điểm tham quan, quán ăn, nơi lưu trú, sự kiện; lọc theo danh mục/khu vực/giá; xem gợi ý nổi bật, gợi ý theo sở thích và tìm địa điểm lân cận theo tọa độ GPS.
- **Lập lịch trình AI & Checklist**: Tự động tạo lịch trình theo số ngày, ngân sách, sở thích và khu vực; lưu/chỉnh sửa lịch trình cá nhân và quản lý checklist chuẩn bị theo từng hoạt động.
- **Chatbot Trợ lý Du lịch**: Hỏi đáp tiếng Việt, tìm kiếm ngữ nghĩa địa điểm/quán ăn/nơi nghỉ và tạo lịch trình ngay trong khung chat.
- **Cộng đồng & Tương tác**: Đăng bài chia sẻ, đề xuất địa điểm mới, thích/bình luận, theo dõi người dùng, đánh giá địa điểm (kèm ảnh), lưu yêu thích và nhận thông báo.

### Dành cho Quản trị & Nhân viên (`WebAdmin/`)
- **Kiểm duyệt nội dung**: Duyệt hoặc từ chối bài viết cộng đồng, địa điểm đề xuất mới và bài đánh giá (`review`).
- **Quản lý tài nguyên du lịch**: Thêm/sửa/xóa, duyệt trạng thái và quản lý hình ảnh cho địa điểm (bao gồm đặt nổi bật trang chủ), danh mục, quán ăn, nơi lưu trú và sự kiện.
- **Quản lý người dùng & Thống kê**: Quản lý danh sách tài khoản, khóa/mở khóa, phân quyền (`USER` / `STAFF` / `ADMIN`) và theo dõi thống kê xu hướng.

---

## 2. Tổng quan Kiến trúc Hệ thống

Hệ thống được thiết kế theo mô hình **Client–Server đa tầng (Multi-tier)** kết hợp **Modular Monolith** cho Core Backend và **AI Service tách riêng**:

```text
+-----------------------------------------------------------------------------------+
|                        1. TẦNG PRESENTATION (CLIENTS)                             |
|   [web/ Next.js :3000]      [WebAdmin/ Next.js :3001]      [DanaGo/ Flutter App]  |
+--------------+----------------------------+---------------------------+-----------+
               | HTTP / REST                | HTTP / REST               | HTTP / REST
               v                            v                           v
+-----------------------------------------------------------------------------------+
|                      2. TẦNG APPLICATION / BUSINESS                               |
|                                                                                   |
|  +-------------------------------------------+   +-----------------------------+  |
|  | api/ — Core Backend (NestJS :5000)        |   | ai_service/ (FastAPI :8000) |  |
|  | [Modular Monolith — 12 Modules]           |<->| - Vector Search (FAISS)     |  |
|  |   Controller + DTO + Guards (JWT / RBAC)  |   | - Trip Planner (Heuristic)  |  |
|  |     -> Service (Business & Cross-module)  |   | - Chatbot Orchestrator      |  |
|  |     -> Repository + Mapper (Prisma ORM)   |   |   (X-API-Key)               |  |
|  +---------------------+---------------------+   +--------------+--------------+  |
+------------------------|----------------------------------------|-----------------+
                         |                                        |
                         v                                        v
+-----------------------------------------------------------------------------------+
|                       3. TẦNG DATA & CLOUD INFRA                                  |
|  [PostgreSQL / Supabase]   [Supabase Storage (Ảnh)]   [Modal GPU (Qwen2.5 + LoRA)]|
+-----------------------------------------------------------------------------------+
```

---

## 3. Cấu trúc Monorepo

```text
PBL6_DanaGo/
├── api/                    # Core Backend — NestJS 11 + Prisma 6 + PostgreSQL (port 5000)
├── web/                    # Web Du khách — Next.js 16 + React 19 + Tailwind CSS 4 (port 3000)
├── WebAdmin/               # Web Quản trị — Next.js (port 3001)
├── DanaGo/                 # Ứng dụng di động — Flutter / Dart
├── ai_service/             # Service AI — FastAPI + SentenceTransformer + FAISS + Qwen (port 8000)
├── data/                   # Dữ liệu mẫu & dữ liệu đồng bộ cho AI
├── schema_postgresql.sql   # Schema PostgreSQL tham chiếu
├── docker-compose.yml      # Cấu hình Docker cho api, web, admin
└── package.json            # pnpm workspace scripts
```

---

## 4. Kiến trúc Chi tiết Từng Thành phần

### 4.1. Core Backend (`api/` — Modular Monolith)
`api/` đóng gói thành một ứng dụng NestJS duy nhất nhưng tách ranh giới chặt chẽ thành **12 module nghiệp vụ** trong `api/src/modules/`:

| Nhóm | Module | Chức năng chính |
|---|---|---|
| Định danh & Hệ thống | `identity`, `notification`, `statistics` | Đăng ký/đăng nhập (JWT, Google), hồ sơ, quên mật khẩu, thông báo, thống kê |
| Tài nguyên Du lịch | `destination`, `dining`, `lodging`, `event` | Quản lý & duyệt địa điểm, quán ăn, nơi lưu trú, sự kiện, danh mục |
| Cộng đồng & Cá nhân | `community`, `feed`, `favorite` | Đánh giá (review), bài viết cộng đồng, thích/bình luận, danh sách yêu thích |
| Lập lịch & AI | `itinerary`, `ai` | Lưu/quản lý lịch trình, checklist, lưu lịch sử chat & gọi `ai_service` |

**Phân lớp bên trong mỗi module:**
- **Presentation (`controllers/`, `dto/`)**: Nhận HTTP request, validate đầu vào (`class-validator`), kiểm tra xác thực (`JwtAuthGuard`, `OptionalJwtAuthGuard`) và phân quyền theo vai trò (`RolesGuard` + `@Roles(...)`).
- **Business (`services/`)**: Xử lý nghiệp vụ, kiểm tra quyền sở hữu tài nguyên và gọi sang `*Service` của module khác khi cần dữ liệu (không chọc chéo bảng trong DB để sẵn sàng tách Microservices về sau).
- **Data Access (`repositories/`, `mappers/`, `entities/`)**: Truy vấn DB qua `PrismaService` và chuyển đổi dữ liệu sang `ResponseDto`.
- **Dùng chung (`shared/`)**: `PrismaService`, `SupabaseStorageService`, Guards, Decorators, Utils.

### 4.2. AI Service (`ai_service/` — FastAPI)
`ai_service` hoạt động độc lập theo kiến trúc lai **LLM Tool-Calling + Vector Semantic Search + Heuristic Planner**:
- **Tìm kiếm ngữ nghĩa (`api.py`)**: Dùng `SentenceTransformer` (`thaitoan1908/dana_travel_model`) mã hóa dữ liệu địa điểm/quán ăn thành vector chuẩn hóa L2 và lập chỉ mục bằng `faiss.IndexFlatIP`.
- **Thuật toán lập lịch trình (`trip_planner.py`)**: Thuật toán heuristic theo ràng buộc — lọc sở thích/khu vực, cân đối ngân sách theo phân khúc lưu trú (`low`/`mid`/`high`), tính thời gian di chuyển bằng khoảng cách **Haversine**, sắp xếp theo giờ mở/đóng cửa và chọn quán ăn phù hợp khung giờ bữa.
- **Chatbot điều phối (`chatbot.py` & `modal_qwen_server.py`)**: Chạy vòng lặp multi-step tool calling (tối đa 4 bước) gọi `Qwen/Qwen2.5-3B-Instruct` gắn adapter LoRA (`thaitoan1908/danago-qwen2.5-3b-lora-v6`) triển khai serverless trên GPU T4 của Modal.
- **Bảo mật nội bộ**: Xác thực giữa `api/` và `ai_service/` bằng header `X-API-Key` (`DANAGO_API_KEY`).

---

## 5. Hướng dẫn Cài đặt & Triển khai

### Yêu cầu môi trường
- **Node.js** + **pnpm** (`pnpm-workspace.yaml`)
- **Python 3.11+** (cho `ai_service`)
- **PostgreSQL / Supabase** và **Supabase Storage**
- **Docker & Docker Compose** (nếu chạy qua container)

### Bước 1: Cấu hình biến môi trường
Tạo file `.env` / `.env.local` từ các file mẫu (không commit file `.env` lên Git):
- **Backend (`api/.env`)** — tham khảo `api/.env.example`:
  - `PORT=5000`
  - `DATABASE_URL` (chuỗi kết nối PostgreSQL/Supabase)
  - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
  - `JWT_SECRET`, `AI_SERVICE_URL`, `DANAGO_API_KEY` (tùy môi trường)
- **Web (`web/.env.local`)**:
  - `NEXT_PUBLIC_API_URL=http://localhost:5000`
  - `NEXT_PUBLIC_AI_API_URL=http://localhost:8000`
- **AI Service (`ai_service/.env`)** — tham khảo `ai_service/.env.example`:
  - `DANAGO_MODAL_LLM_URL` (URL endpoint Modal sau khi deploy)
  - `DANAGO_BACKEND_URL=http://localhost:5000`

### Bước 2: Khởi tạo Database (Prisma)
```bash
cd api
pnpm install
npx prisma generate
npx prisma db push
```

### Bước 3: Chạy hệ thống

#### Cách A: Chạy nhanh `api`, `web`, `admin` bằng Docker
```bash
pnpm docker:up
# Dừng container:
pnpm docker:down
```
Các dịch vụ sẽ chạy tại:
- `api`: `http://localhost:5000`
- `web`: `http://localhost:3000`
- `admin`: `http://localhost:3001`

#### Cách B: Chạy phát triển (Local)
Mở các terminal riêng từ thư mục gốc:
```bash
# 1. Backend API (:5000)
pnpm dev:api

# 2. Web Du khách (:3000)
pnpm dev:web

# 3. Web Quản trị (:3001)
pnpm dev:admin
```

#### Chạy AI Service (`:8000`)
```powershell
cd ai_service
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn api:app --port 8000 --reload
```
*(Nếu cần deploy lại model LLM lên Modal GPU)*:
```powershell
.\venv\Scripts\modal.exe setup
.\venv\Scripts\modal.exe deploy modal_qwen_server.py
```

---

## 6. Kiểm thử

- **Backend (`api/`)**:
  ```bash
  pnpm --filter api test       # Unit tests (Jest)
  pnpm --filter api test:e2e   # End-to-End tests
  pnpm --filter api lint       # ESLint
  ```
- **AI Service (`ai_service/`)**:
  ```bash
  cd ai_service
  python test_api.py
  ```
