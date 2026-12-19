"""
test_chat.py - Kiểm thử tự động luồng Chatbot & Tool Calling (POST /chat).

Cách chạy (mặc định gọi local http://127.0.0.1:8000):
    python test_chat.py

Hoặc test trực tiếp AI Service đã deploy trên Modal:
    python test_chat.py --url https://ttoannp--danago-ai-service-fastapi-app.us-east.modal.run
"""
import argparse
import json
import sys
import urllib.error
import urllib.request


def post_chat(base_url: str, message: str) -> dict:
    url = f"{base_url.rstrip('/')}/chat"
    body = json.dumps({"message": message, "history": []}).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.URLError as e:
        print(f"❌ Không kết nối được tới {url}: {e}")
        sys.exit(1)


CASES = [
    {
        "id": "TC_CHAT_01",
        "desc": "Gợi ý địa điểm (kỳ vọng gọi search_places)",
        "msg": "Gợi ý giúp mình vài bãi biển đẹp ở Đà Nẵng",
        "check": lambda r: "search_places" in [t["name"] for t in r.get("tool_traces", [])] and len(r.get("cards", [])) > 0,
    },
    {
        "id": "TC_CHAT_02",
        "desc": "Gợi ý ẩm thực (kỳ vọng gọi search_dining)",
        "msg": "Muốn ăn mì Quảng ngon ở Đà Nẵng thì đi quán nào?",
        "check": lambda r: "search_dining" in [t["name"] for t in r.get("tool_traces", [])] and len(r.get("cards", [])) > 0,
    },
    {
        "id": "TC_CHAT_03",
        "desc": "Lập lịch thiếu ngày/ngân sách (kỳ vọng Guardrail hỏi làm rõ)",
        "msg": "Lên giúp mình lịch trình du lịch Đà Nẵng",
        "check": lambda r: r.get("plan") is None and any(k in r.get("reply", "").lower() for k in ("mấy ngày", "ngân sách")),
    },
    {
        "id": "TC_CHAT_04",
        "desc": "Lập lịch đủ thông tin (kỳ vọng gọi plan_trip & trả về plan)",
        "msg": "Lên lịch trình đi Đà Nẵng 2 ngày, ngân sách 3 triệu mỗi người, thích biển và ẩm thực",
        "check": lambda r: "plan_trip" in [t["name"] for t in r.get("tool_traces", [])] and r.get("plan") is not None,
    },
]


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8000", help="URL của AI Service")
    args = ap.parse_args()

    print(f"🚀 KIỂM THỬ CHATBOT TOOL CALLING ({args.url}/chat)\n")
    passed = 0
    for c in CASES:
        res = post_chat(args.url, c["msg"])
        tools = [t["name"] for t in res.get("tool_traces", [])]
        ok = c["check"](res)
        passed += int(ok)
        print(f"[{c['id']}] {c['desc']} -> {'✅ ĐẠT' if ok else '❌ CHƯA ĐẠT'}")
        print(f"  • Câu hỏi    : {c['msg']}")
        print(f"  • Tools gọi  : {tools or '(không gọi tool)'}")
        print(f"  • Số cards   : {len(res.get('cards', []))} | Có plan: {'Có' if res.get('plan') else 'Không'}")
        print(f"  • Trả lời    : {res.get('reply', '')[:120]}...\n")

    print(f"Tổng kết: {passed}/{len(CASES)} kịch bản ĐẠT.")
