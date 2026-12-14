# Đánh giá RAG

50 truy vấn gồm 45 câu hỏi đã gán nguồn và 5 câu thiếu dữ liệu, có chữ Việt có dấu và theo chủ đề hẹp. Recall@5 và MRR@5 đều 1,0 trên bộ demo. Thêm fixture kiểm tra mục private không thể xuất hiện. Các câu hỏi có ý gợi đúng chủ đề của nguồn, vì vậy phép thử chủ yếu xác minh truy xuất có kiểm soát và citation IDs, không đại diện cho câu hỏi mở.

Lexical retrieval là mặc định. Phạm vi này chưa chạy hybrid vector hoặc benchmark groundedness có đánh giá con người độc lập. [Kết quả máy](evidence/intent-runtime.json)
