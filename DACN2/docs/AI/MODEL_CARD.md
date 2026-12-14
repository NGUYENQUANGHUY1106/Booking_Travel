# Booking Travel Intent Model

Logistic regression đa lớp huấn luyện trên CPU bằng TF-IDF char 2–5. Chuẩn hóa NFKC, hạ chữ, bỏ dấu tiếng Việt và tính n-gram theo Unicode. Vocabulary, IDF, hệ số và intercept xuất JSON. TypeScript tính tương đương và hỏi rõ khi xác suất thấp. Mô hình phân loại intent độc lập với Qwen3 chạy cục bộ để xếp hạng nguồn.

Các tác vụ booking vẫn cần phiên, phân quyền, báo giá có chữ ký, kiểm tra transaction và xác nhận. Trọng số BTIM không có PII hoặc giá/phòng thật.
