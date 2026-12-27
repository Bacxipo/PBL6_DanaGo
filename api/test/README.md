# Hệ thống kiểm thử Backend (`api/`) — Mô hình Kim tự tháp

Hệ thống test của `api/` được tổ chức theo 3 tầng (Kim tự tháp kiểm thử), tách biệt hoàn toàn với Supabase bằng database PostgreSQL test chạy trên Docker.

| Tầng | Vị trí | Mock | Mục đích |
|---|---|---|---|
| **Unit (~70%)** | `src/**/*.spec.ts` | Mock repository, storage, fetch | Kiểm tra logic hàm tiện ích, guard, mapper, DTO và service |
| **Integration (~20%)** | `test/integration/*.int-spec.ts` | Chỉ mock dịch vụ ngoài (Supabase Storage, AI) | Kiểm tra query Prisma với PostgreSQL thật và Controller + Guard + ValidationPipe qua HTTP |
| **E2E (~10%)** | `test/e2e/*.e2e-spec.ts` | Chỉ mock dịch vụ ngoài | Kiểm tra trọn vẹn các luồng nghiệp vụ người dùng / admin |

---

## Lệnh chạy nhanh

Chạy từ thư mục gốc `PBL6_DanaGo` (hoặc chạy trong `api/` và bỏ `--filter api`):

### 1. Unit Test (không cần Docker)
```powershell
pnpm --filter api test
pnpm --filter api test:cov
```

### 2. Integration & E2E Test (cần bật Docker Desktop)
```powershell
# 1. Bật Postgres test (cổng 5433, lưu trong RAM)
pnpm --filter api db:test:up

# 2. Đẩy schema Prisma vào DB test (lần đầu hoặc khi sửa schema.prisma)
pnpm --filter api db:test:push

# 3. Chạy Integration & E2E
pnpm --filter api test:int
pnpm --filter api test:e2e

# 4. Tắt DB test khi xong
pnpm --filter api db:test:down
```

### 3. Chạy lẻ 1 file
```powershell
pnpm --filter api test auth.service.spec.ts
pnpm --filter api test:int review.repository.int-spec.ts
pnpm --filter api test:e2e auth-flow.e2e-spec.ts
```

> **An toàn dữ liệu:** `test:int` và `test:e2e` luôn nạp `.env.test` (`localhost:5433`) và `resetDb()` sẽ từ chối chạy nếu `DATABASE_URL` không trỏ vào `localhost:5433`, nên không bao giờ chạm tới Supabase.

---

## Danh sách file & thành phần test

### Hạ tầng & Helper (`test/`)
- `setup-env.ts`: nạp `.env.test` và hỗ trợ serialize `BigInt`.
- `jest-int.json`, `jest-e2e.json`: cấu hình Jest cho integration & e2e (`maxWorkers: 1`).
- `utils/prisma-test.helper.ts`: `resetDb()` làm sạch toàn bộ bảng trước mỗi test case.
- `utils/app.helper.ts`: `createTestApp()` khởi tạo `AppModule` kèm `ValidationPipe` giống `main.ts` và mock `SupabaseStorageService`.
- `utils/auth.helper.ts`: `signTestToken()` tạo JWT cho `USER` / `ADMIN`.
- `utils/factories.ts`: tạo nhanh dữ liệu mẫu (`createUser`, `createCategory`, `createDestination`, `createReview`).

### 1. Unit Tests (`src/**/*.spec.ts` — 34 files) 
- **Shared & Utils:** `time.utils.spec.ts`, `map.utils.spec.ts`, `prisma.service.spec.ts`, `supabase-storage.service.spec.ts`, `current-user.decorator.spec.ts`
- **Guards:** `jwt-auth.guard.spec.ts`, `optional-jwt-auth.guard.spec.ts`, `roles.guard.spec.ts`
- **DTO Validation:** `register.dto.spec.ts`, `create-review.dto.spec.ts`, `chat-ai.dto.spec.ts`
- **Mappers (8):** `user`, `review`, `destination`, `dining`, `favorite`, `itinerary`, `lodging`, `notification`
- **Services (14):** `auth`, `password-reset`, `user`, `feed`, `itinerary`, `review`, `destination`, `ai`, `dining`, `lodging`, `event`, `favorite`, `notification`, `statistics` (+ `app.controller.spec.ts`)

### 2. Integration Tests (`test/integration/` — 10 files)
- **Repository + PostgreSQL thật:**
  - `user.repository.int-spec.ts`: tìm theo email/username, preferences, follow, đổi mật khẩu.
  - `destination.repository.int-spec.ts`: lọc địa điểm, địa điểm nổi bật, danh mục, ảnh.
  - `review.repository.int-spec.ts`: chỉ trả review `APPROVED` theo địa điểm, kèm user & images.
  - `feed.repository.int-spec.ts`: đăng bài, gắn ảnh, duyệt bài, thích, bình luận, xóa bài.
  - `itinerary.repository.int-spec.ts`: lưu lịch trình nhiều ngày và CRUD checklist.
  - `catalog.repository.int-spec.ts`: `DiningRepository`, `LodgingRepository` (kèm amenities), `EventRepository` (kèm favorite).
  - `engagement.repository.int-spec.ts`: `FavoriteRepository`, `NotificationRepository`, `AiRepository`, `StatisticsRepository`, `DatabaseService`.
- **HTTP Controller + Guard + Pipe:**
  - `identity.http.int-spec.ts`: validation 400, token 401, phân quyền ADMIN 403/200.
  - `content.http.int-spec.ts`: destination 404/200, category ADMIN, dining/lodging/event/statistics.
  - `user-flows.http.int-spec.ts`: favorites, notifications, itineraries, AI sessions.

### 3. E2E Tests (`test/e2e/` — 7 files)
- `auth-flow.e2e-spec.ts`: đăng ký → `/me` → đổi mật khẩu → đăng nhập lại.
- `review-moderation.e2e-spec.ts`: user gửi review (`PENDING`) → admin duyệt → hiển thị công khai.
- `feed-flow.e2e-spec.ts`: đăng bài → admin duyệt → bình luận → xóa bài.
- `itinerary-flow.e2e-spec.ts`: lưu lịch trình → thêm checklist → đánh dấu hoàn thành.
- `favorite-notification.e2e-spec.ts`: lưu yêu thích, follow user → nhận & đọc thông báo.
- `admin-content.e2e-spec.ts`: admin tạo category/destination → duyệt → đặt nổi bật → xem thống kê.
- `ai-chat.e2e-spec.ts`: chat AI (mock `ai_service`) → lưu session → xem lịch sử chat.

---
#
## Kiểm thử hiệu năng (Artillery) & Giao diện trình duyệt (Selenium)

### Artillery (Load Test API)
```powershell
# Chạy với API local (http://localhost:5000)
npx artillery run api/test/load/artillery.yml

# Hoặc chạy với API đã deploy (Render) và xuất báo cáo HTML
npx artillery run --target https://your-api.onrender.com api/test/load/artillery.yml --output report.json
npx artillery report report.json
```

### Selenium (UI E2E trên Chrome)
Cài `selenium-webdriver` (nếu chưa có): `pnpm add -D -w selenium-webdriver`
```powershell
# Chạy với Web local (http://localhost:3000)
node web/test/selenium/smoke.mjs

# Hoặc chạy với Web đã deploy (Vercel)
$env:WEB_URL="https://dana-go.vercel.app"; node web/test/selenium/smoke.mjs
```
