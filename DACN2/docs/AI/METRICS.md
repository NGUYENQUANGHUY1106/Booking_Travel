# Kết quả BTIM

| Chỉ số | Kết quả |
| --- | --- |
| Nhãn | 18 |
| Train / validation / test | 1.524 / 216 / 216 |
| Accuracy test | 63,43% |
| Macro F1 test | 0,606, tăng từ 0,370 ở lượt đầu |
| OUT_OF_SCOPE | Precision 0,667, recall 1,000, support 12 |
| Challenge classifier | 4/12 |
| Parity Python/TypeScript | 216/216, sai số tối đa 1,98e-11 |
| Ngưỡng | Chọn bằng validation. Các câu confidence thấp được hỏi rõ. |

Mục tiêu macro F1 0,80 và precision OUT_OF_SCOPE 0,85 chưa đạt. Không dùng kết quả synthetic để suy ra độ chính xác trên người dùng thật. Xem [metrics theo nhãn, confusion matrix và checksum](evidence/intent-metrics.json), [benchmark và parity](evidence/intent-runtime.json).
