# Công cụ và phụ thuộc

- Python 3.13.3 có sẵn, scikit-learn 1.7.2, NumPy 2.2.6 và SciPy 1.16.2. Các phiên bản train được ghi ở `scripts/booking-ai/requirements.txt`. Backend inference chỉ cần Node.
- NestJS, Prisma, Expo, Jest và http client hiện hữu. Không thêm package npm vào ứng dụng.
- Docker Desktop hiện có. Dùng container Ollama chính thức chạy CPU và model `qwen3:1.7b`, tag đã tải 1,4 GB, model ID `8f68893c685c`. [Ollama Docker](https://docs.ollama.com/docker) · [Qwen3](https://ollama.com/library/qwen3).
- Dùng Chrome và Playwright Core trên máy để chạy smoke giao diện. Các dependency này không cần cho sản phẩm.
