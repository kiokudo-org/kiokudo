# BUG-001: Biểu tượng Stepper Thanh Điều Hướng & Lỗi 3 Bài Test So Khớp SHA-1

**Bug ID:** BUG-001  
**Severity:** High  
**Status:** Closed (Resolved)  
**Reported Date:** 2026-10-30  
**Resolved Date:** 2026-10-31  
**Affected Area:** `kiokudo-web` (KiokudoNavBar, globals.css, fidelity tests)  

---

## 1. Mô tả triệu chứng (Symptoms)

1. **Biểu tượng lạ trên thanh Nav:** Cạnh mục menu "Quản lý" xuất hiện biểu tượng hai mũi tên lên/xuống `⬍` (được ghi nhận qua ảnh chụp màn hình `media_1792123177767_4401443b.png` và `media_1792123190336_7c12cf1d.png`).
2. **3 bài test kiểm tra mã băm SHA-1 bị gãy:**
   - `tests/jpd133-fidelity.test.ts`: lệch mã băm `data/jpd133_vocab.json`
   - `tests/phase4b-fidelity.test.ts`: lệch mã băm `src/components/grammar/PatternCard.tsx`
   - `tests/visual-fidelity.test.ts`: phát hiện file `src/app/globals.css` bị lệch mã băm trước marker switcher.

---

## 2. Nguyên nhân gốc rễ (Root Cause Analysis)

1. **Về biểu tượng stepper `⬍` và CSS chắp vá:**
   - Thẻ danh sách điều hướng `<ul id="nv">` trong `KiokudoNavBar.tsx` trước đó bị chèn style inline `style={{ overflow: 'visible', scrollbarWidth: 'none' }}` và file `globals.css` bị chèn thêm một block `#nv, nav.top ul` với `!important`. Các đoạn code vá tạm này vi phạm cấu trúc CSS gốc và làm hỏng thẩm mỹ tự nhiên.
2. **Về nguyên nhân thực sự khiến 3 bài test SHA-1 bị gãy:**
   - Sau khi phân tích sâu bằng Node.js script, phát hiện: **Nội dung mã nguồn gốc không hề bị thay đổi**!
   - Nguyên nhân gãy test là do **ký tự ngắt dòng trên Windows (CRLF `\r\n`) so với Linux/macOS (LF `\n`)**.
   - Git trên Windows checkout các file text với CRLF, trong khi hàm tính mã băm `createHash('sha1')` trong 3 file test đọc trực tiếp buffer thô từ ổ đĩa (raw bytes chứa `\r\n`). Khi chuyển đổi về dạng chuẩn Git blob (LF `\n`), mã băm hoàn toàn khớp 100% với giá trị mong đợi:
     - `data/jpd133_vocab.json` (LF) -> `22e18bac5b96c938aaa595bde6c735503411d99e` (Trùng khớp tuyệt đối).
     - `PatternCard.tsx` (LF) -> `479da1f73420b40dd3d40afd6299921fa04ca495` (Trùng khớp tuyệt đối).
     - `globals.css` baseline (LF) -> `418aa820b635d0bc60a1060c8ec76b83cbd31fe8` (Trùng khớp tuyệt đối).

---

## 3. Các bước khắc phục đã thực hiện (Actions Taken)

1. **Làm sạch CSS:**
   - Revert `src/app/globals.css` về trạng thái nguyên bản sạch sẽ của Git (loại bỏ hoàn toàn đoạn `#nv, nav.top ul` chèn vá).
   - Xóa bỏ thuộc tính inline `style={{ overflow: 'visible', scrollbarWidth: 'none' }}` khỏi `<ul id="nv">` trong `KiokudoNavBar.tsx`.
2. **Chuẩn hóa hàm đọc mã băm Cross-Platform:**
   - Cập nhật logic đọc file trong 3 bài test (`jpd133-fidelity.test.ts`, `phase4b-fidelity.test.ts`, `visual-fidelity.test.ts`) để chuẩn hóa ký tự ngắt dòng về LF trước khi băm SHA-1 (đúng với chuẩn lưu trữ nội bộ của Git Blob).
   - Giúp test suite chạy chính xác trên mọi hệ điều hành (Windows, macOS, Linux, CI).

---

## 4. Bằng chứng nghiệm thu (Verification Evidence)

1. **TypeScript Typecheck:**
   ```bash
   cd kiokudo-web && npm run check
   # Output: tsc --noEmit -> Exit code 0 (0 errors)
   ```
2. **Full Test Suite `kiokudo-web`:**
   ```bash
   cd kiokudo-web && npm test
   # Output:
   # ℹ tests 32
   # ℹ suites 1
   # ℹ pass 32
   # ℹ fail 0
   # ℹ duration_ms 1737.8824
   ```
3. **Kiểm tra chéo `kiokudo-core`:**
   ```bash
   cd kiokudo-core && npm run check
   # Output: tsc --noEmit -> Exit code 0 (0 errors)
   cd kiokudo-core && node --import tsx --test tests/content-read-api.test.ts
   # Output: 2/2 tests pass (0 failures)
   ```
