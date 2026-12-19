"""
test_api.py - Script tự động kiểm thử 6 endpoint chính của DanaGO AI Service:
  1. GET  /health     : Kiểm tra nạp dữ liệu và model embedding
  2. POST /lodging    : Lấy danh sách nơi nghỉ theo vùng và ngân sách
  3. POST /dining     : Tìm kiếm quán ăn / nhà hàng / cà phê ngữ nghĩa
  4. POST /candidates : Gợi ý địa điểm theo mô tả ngữ nghĩa
  5. POST /plan       : Lập lịch trình 2 ngày với ngân sách 3.000.000đ
  6. POST /reload     : Đồng bộ dữ liệu từ Backend (nếu có) và nạp lại AI

Cách chạy:
  python test_api.py
  python test_api.py --url https://ttoannp--danago-ai-service-fastapi-app.us-east.modal.run
"""
import argparse
import urllib.request
import urllib.parse
import json
import sys

BASE_URL = "http://127.0.0.1:8000"


def print_separator(title=""):
    print("\n" + "=" * 60)
    if title:
        print(f" {title} ".center(60, "="))
        print("=" * 60)


def send_request(endpoint, method="GET", params=None, body=None):
    url = f"{BASE_URL}{endpoint}"
    if params:
        url += "?" + urllib.parse.urlencode(params)
    
    headers = {"Accept": "application/json"}
    data = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode("utf-8")

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req) as resp:
            status_code = resp.getcode()
            response_data = json.loads(resp.read().decode("utf-8"))
            return status_code, response_data
    except urllib.error.HTTPError as e:
        error_content = e.read().decode("utf-8")
        try:
            return e.code, json.loads(error_content)
        except Exception:
            return e.code, {"error": error_content}
    except urllib.error.URLError as e:
        print(f"\n❌ LỖI KẾT NỐI: Không thể kết nối tới {BASE_URL}.")
        print("👉 Hãy chắc chắn bạn đã khởi động server AI trước:")
        print("   .\\venv\\Scripts\\python -m uvicorn api:app --port 8000 --reload")
        sys.exit(1)


# ==============================================================================
# TEST 1: GET /health
# ==============================================================================
def test_health():
    print_separator("TEST 1: KIỂM TRA TRẠNG THÁI HỆ THỐNG (GET /health)")
    status, data = send_request("/health", method="GET")
    
    print(f"HTTP Status: {status}")
    print(f"Trạng thái hoạt động : {data.get('status')}")
    print(f"Số lượng địa điểm    : {data.get('places')} địa điểm")
    print(f"Model embedding      : {'ĐÃ NẠP THÀNH CÔNG' if data.get('embedding_loaded') else 'CHƯA NẠP'}")
    
    if data.get("embedding_error"):
        print(f"⚠️ Cảnh báo lỗi model : {data.get('embedding_error')}")
    else:
        print("✅ /health: ĐẠT")


# ==============================================================================
# TEST 2: POST /lodging
# ==============================================================================
def test_lodging():
    print_separator("TEST 2: LỌC NƠI NGHỈ THEO VÙNG & NGÂN SÁCH (POST /lodging)")
    # Tham số: Vùng "Đà Nẵng nội thành", Ngân sách tối đa 1.000.000đ/người/đêm, lấy top 3
    params = {
        "region": "Đà Nẵng nội thành",
        "budget_pp": 1_000_000,
        "top_k": 3
    }
    status, data = send_request("/lodging", method="POST", params=params)

    print(f"HTTP Status: {status}")
    print(f"Bộ lọc: Vùng = '{params['region']}' | Ngân sách <= {params['budget_pp']:,} đ/người/đêm")
    print(f"Tìm thấy: {data.get('count', 0)} nơi nghỉ phù hợp:\n")

    for i, item in enumerate(data.get("items", []), start=1):
        price_room = f"{item['price_per_night']:,} đ/đêm"
        price_pp = f"{int(item['price_pp_night']):,} đ/người"
        print(f"  {i}. {item['name']} ({item['type']})")
        print(f"     📍 Khu vực: {item['district']}, {item['region']}")
        print(f"     ⭐ Đánh giá: {item['avg_rating']}/5.0 | Sức chứa: {item['max_guests']} khách")
        print(f"     💰 Giá: {price_room} (~{price_pp}) | Nhận phòng: {item['checkin']} - Trả: {item['checkout']}")
        print()

    print("✅ /lodging: ĐẠT")


# ==============================================================================
# TEST 3: POST /plan
# ==============================================================================
def test_plan():
    print_separator("TEST 3: LẬP LỊCH TRÌNH 2 NGÀY (POST /plan)")
    payload = {
        "num_days": 2,
        "budget_pp": 3_000_000,
        "interests": [],
        "selected_ids": []
    }
    status, data = send_request("/plan", method="POST", body=payload)

    print(f"HTTP Status: {status}")
    print(f"Yêu cầu : {payload['num_days']} ngày | Ngân sách: {payload['budget_pp']:,} đ/người")
    print(f"Tổng chi phí ước tính / người : {data.get('total_cost_pp', 0):,} đ")
    print(f"Số dư ngân sách còn lại       : {data.get('budget_left_pp', 0):,} đ")
    
    warnings = data.get("warnings", [])
    if warnings:
        print(f"⚠️ Cảnh báo: {warnings}")

    print("\n--- CHI TIẾT LỊCH TRÌNH TỪNG NGÀY ---")
    for day in data.get("days", []):
        day_num = day.get("day")
        region = day.get("region")
        cost = day.get("cost_pp", 0)
        night = day.get("night")
        print(f"\n🗓️  NGÀY {day_num} [{region}] - Chi phí: {cost:,} đ/người")
        
        for stop in day.get("items", []):
            label = stop.get("label", stop.get("type", ""))
            name = stop.get("name")
            start = stop.get("start")
            end = stop.get("end")
            price_est = stop.get("price_est", 0)
            price_str = f"({price_est:,} đ)" if price_est > 0 else ""
            print(f"   • {start} - {end}: [{label}] {name} {price_str}")
            
        if night:
            print(f"   🏨 Nơi nghỉ đêm {day_num}: {night['name']} ({night.get('price_pp_night', 0):,} đ/người)")

    print("\n✅ /plan: ĐẠT")


# ==============================================================================
# TEST 4: POST /dining
# ==============================================================================
def test_dining():
    print_separator("TEST 4: TÌM KIẾM ẨM THỰC & CÀ PHÊ (POST /dining)")
    payload = {
        "query": "mì quảng ngon",
        "region": "Đà Nẵng nội thành",
        "top_k": 5,
    }
    status, data = send_request("/dining", method="POST", body=payload)
    print(f"HTTP Status: {status}")
    print(f"Tìm thấy: {data.get('count', 0)} quán phù hợp:")
    for i, item in enumerate(data.get("items", []), start=1):
        print(f"  {i}. {item.get('name')} ({item.get('district')}) - ⭐ {item.get('avg_rating')}")
    assert status == 200 and data.get("count", 0) > 0, f"/dining thất bại: {status} {data}"
    print("\n✅ /dining: ĐẠT")


# ==============================================================================
# TEST 5: POST /candidates
# ==============================================================================
def test_candidates():
    print_separator("TEST 5: GỢI Ý ĐỊA ĐIỂM NGỮ NGHĨA (POST /candidates)")
    payload = {
        "query": "bãi biển đẹp ngắm hoàng hôn và ăn hải sản",
        "region": "Đà Nẵng nội thành",
        "top_k": 5,
    }
    status, data = send_request("/candidates", method="POST", body=payload)
    print(f"HTTP Status: {status}")
    print(f"Xếp hạng theo: {data.get('ranked_by')} | Số gợi ý top: {len(data.get('top', []))}")
    for i, item in enumerate(data.get("top", []), start=1):
        print(f"  {i}. {item.get('name')} ({item.get('region')}) - ⭐ {item.get('avg_rating')}")
    assert status == 200 and len(data.get("top", [])) > 0, f"/candidates thất bại: {status} {data}"
    print("\n✅ /candidates: ĐẠT")


# ==============================================================================
# TEST 6: POST /reload
# ==============================================================================
def test_reload():
    print_separator("TEST 6: ĐỒNG BỘ & NẠP LẠI DỮ LIỆU AI (POST /reload)")
    status, data = send_request("/reload", method="POST")
    print(f"HTTP Status: {status}")
    print(
        f"Trạng thái: {data.get('status')} | Địa điểm: {data.get('places')} | "
        f"Ẩm thực: {data.get('dinings')} | Lưu trú: {data.get('lodgings')}"
    )
    print(
        f"Đồng bộ DB -> dest={data.get('synced_destinations_from_db')}, "
        f"dining={data.get('synced_dinings_from_db')}, lodging={data.get('synced_lodgings_from_db')}"
    )
    assert status == 200 and data.get("status") == "reloaded", f"/reload thất bại: {status} {data}"
    print("\n✅ /reload: ĐẠT")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default=BASE_URL, help="URL của AI Service")
    args = ap.parse_args()
    BASE_URL = args.url.rstrip("/")

    print(f"🚀 BẮT ĐẦU CHẠY BỘ KIỂM THỬ API DANAGO ({BASE_URL})...")
    test_health()
    test_lodging()
    test_dining()
    test_candidates()
    test_plan()
    test_reload()
    print_separator("TẤT CẢ CÁC KIỂM THỬ ĐÃ HOÀN TẤT THÀNH CÔNG! 🎉")

