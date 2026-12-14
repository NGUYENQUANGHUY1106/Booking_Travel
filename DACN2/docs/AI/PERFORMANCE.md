# Hiệu năng

- Phân loại test set 216 ví dụ trên CPU, p95 dưới 2 ms trong các lượt đo tại máy này. Giá trị từng lượt được ghi trong [kết quả benchmark](evidence/intent-runtime.json).
- Qwen3 1.7B chạy Docker CPU. Smoke khởi động nguội trực tiếp khoảng 39,3 s. Lượt xác minh cuối có thời gian khởi động model 2.9 s. Hai câu qua backend sau khi model ấm lần lượt 4.6 s và 1.9 s. Backend giới hạn 12 s, nên lúc khởi động nguội có thể dùng kết quả truy xuất.
- Không suy ra tải production từ các mẫu này. Có độ trễ từng kịch bản trong [API smoke](evidence/api-smoke.json) và [Ollama smoke](evidence/local-llm.json).
