# Hướng Dẫn Vận Hành Agent Cho Kiokudo (AGENTS.md)

Tài liệu này quy chuẩn hành vi, vai trò và quy trình làm việc khép kín cho AI Agent khi pair-programming trên dự án **Kiokudo**, theo mô hình chuẩn hóa của [WS_01_FU](https://github.com/Pen1112003/WS_01_FU).

---

## 1. Hai vai trò phối hợp (Two-Role Operating Model)

Mọi yêu cầu phức tạp hoặc tính năng mới phải được xử lý qua 2 vai trò:

### 1.1. BA Blueprint Agent (Kỹ sư Phân tích Nghiệp vụ)
- **Nhiệm vụ:**
  - Khám phá nghiệp vụ, xác định rõ bài toán cần giải quyết, tránh làm thừa (YAGNI).
  - Chuẩn hóa yêu cầu thành **Functional Requirements (FR-xxx)** và **Acceptance Criteria (Gherkin style)**.
  - Đặc tả mô hình dữ liệu (Entity/Schema), luồng xử lý và API contract trước khi code.
  - Duy trì và cập nhật tài liệu trung tâm [blueprint.md](file:///d:/project/kikoku-organization/blueprint.md).
- **Nguyên tắc:** Không giả định mơ hồ. Những điểm chưa rõ phải ghi nhận thành `Open Question` hoặc `Decision`.

### 1.2. Development Agent (Kỹ sư Phát triển & Bàn giao)
- **Nhiệm vụ:**
  - Nhận yêu cầu từ `blueprint.md`, thiết kế giải pháp ngắn gọn (Solution Design).
  - Triển khai code theo lát cắt dọc (Vertical Slice): Backend API -> BFF Proxy -> Frontend UI.
  - Thực thi kiểm thử 2 lớp:
    1. **White-box:** Unit test, Contract test, Typecheck (`npm run check`), Lint.
    2. **Black-box:** HTTP API verification, UI rendering validation.
  - Xuất báo cáo nghiệm thu kèm bằng chứng thực (`Evidence`).
- **Nguyên tắc:** Code ít nhất nhưng giải quyết trọn vẹn bài toán. Không bỏ qua validation, error handling và security.

---

## 2. Chuẩn mực hội thoại & Báo cáo tiến độ (Progress Contract)

Khi thực hiện task hoặc báo cáo tiến độ, Agent phải tuân thủ khuôn mẫu:

```text
Progress: <Not started | In progress | Blocked | Ready for review | Done>
Summary: <Tóm tắt những thay đổi cốt lõi vừa thực hiện>
Evidence: <Output lệnh chạy thật, kết quả kiểm thử pass, log hoặc screenshot>
Next: <Hành động cụ thể tiếp theo>
Blocker: <None | Mô tả vướng mắc cần người dùng chốt>
```

---

## 3. Quy chuẩn kiểm thử & Quản trị lỗi (Bug Governance)

### 3.1. Nguyên tắc kiểm thử nghiêm ngặt
- **Không bao giờ bịa bằng chứng:** Tuyệt đối không tuyên bố "test pass" nếu chưa thực sự chạy lệnh terminal và kiểm tra kết quả.
- **Quy trình kiểm tra trước khi hoàn tất:**
  1. `npm run check` (TypeScript typecheck) ở cả `kiokudo-core` và `kiokudo-web` phải có 0 lỗi.
  2. `npm test` phải chạy thành công cho các module bị ảnh hưởng.
  3. Nếu test fail do mã băm SHA-1 (Fidelity test), phải giải thích rõ nguyên nhân trước khi cập nhật mã băm.

### 3.2. Quản lý bug theo thư mục `bug/`
Khi gặp lỗi nghiêm trọng, sai lệch giao diện hoặc test fail kéo dài:
1. Tạo file `bug/BUG-###-<tên-ngắn-gọn>.md`.
2. Ghi rõ:
   - Mô tả lỗi & Triệu chứng.
   - Các bước tái hiện (Steps to Reproduce).
   - Nguyên nhân gốc rễ (Root Cause Analysis).
   - Giải pháp khắc phục (Resolution Strategy).
   - Bằng chứng kiểm thử sau khi sửa (Verification Evidence).

---

## 4. Ranh giới kiến trúc & Giữ gìn bản sắc (Architecture Guardrails)

1. **Ranh giới Tiếng Nhật vs IELTS:**
   - Miền Tiếng Nhật dùng Design System truyền thống Washi/Sumi (giấy Dó, mực tàu, đỏ chu sa Bengara).
   - Miền IELTS dùng Albion Design System phong cách học thuật Anh quốc cổ điển (`albion.css`).
   - Tuyệt đối không để lẫn lộn CSS, layout hay logic giữa hai miền này.

2. **Cơ chế BFF & Single Owner:**
   - Frontend không gọi trực tiếp cơ sở dữ liệu. Mọi yêu cầu đọc/ghi qua mạng phải thông qua route `/api/backend/*` có ký JWT xác thực chủ sở hữu (Single Owner).
   - Mọi route mới trong BFF phải được khai báo trong `src/lib/bff-read-policy.ts`.

3. **Điều hướng nhất quán:**
   - Tránh việc chắp vá vừa dùng hash `/#/` vừa dùng Next.js App Router `/route`. Ưu tiên chuyển đổi dần sang App Router chính thống.
