# Thẩm định cập nhật GitHub ngày 07/12/2026

## Phạm vi và trạng thái

- Core cập nhật fast-forward từ `430b3f6` tới `3b09d3f`.
- Web cập nhật fast-forward từ `d5b4b2e` tới `a16c0ca`.
- Đây là báo cáo thẩm định. Các lỗi ứng dụng dưới đây chưa được sửa.
- Fetch ban đầu lỗi `bad object refs/desktop.ini`. Đã chuyển năm file metadata Windows của mỗi repo từ `.git/refs` vào `.git/desktop-ini-ref-backup-20261207`, sau đó fetch thành công.
- Chưa kiểm tra giao diện hoặc tương tác đa tab bằng trình duyệt.

## Kết quả kiểm tra thực tế

| Repo | Typecheck | Test |
|---|---|---|
| Core | `npm.cmd run check` đạt | `npm.cmd test` có 10/24 đạt, 14 lỗi |
| Web | `npm.cmd run check` lỗi, exit 2 | `npm.cmd test` có 36/39 đạt, 3 lỗi |

Chẩn đoán bổ sung bằng TypeScript API, chỉ loại `docs/workspace/specialists` và tắt incremental cho chương trình kiểm tra tạm trong bộ nhớ, cho kết quả `APPLICATION_ONLY_DIAGNOSTICS=0`. Cấu hình repo giữ nguyên.

Các log terminal được lưu trong thư mục TEMP của phiên chạy với tên `kiokudo-core-review-check.log`, `kiokudo-core-review-tests.log`, `kiokudo-web-review-check.log`, `kiokudo-web-review-tests.log`.

## F1 — P1 — Typecheck Web duyệt cả mã thư viện tham khảo

### Triệu chứng và tái hiện

Chạy `npm.cmd run check` trong Web. TypeScript báo thiếu `@next/mdx`, `lucide-react`, các module MDX và alias của dự án khác bên trong `docs/workspace/specialists`.

### Nguyên nhân

`kiokudo-web/tsconfig.json` bỏ exclusion `docs/workspace/specialists`, trong khi include vẫn có `**/*.ts` và `**/*.tsx`.

### Hướng sửa

Khôi phục ranh giới typecheck giữa mã ứng dụng và thư viện nguồn tham khảo. Không cài dependency của toàn bộ repo mẫu vào ứng dụng chính.

### Bằng chứng

Typecheck chính thức exit 2. Chẩn đoán application-only bằng cấu hình trong bộ nhớ có 0 diagnostics. Chưa chạy build sản phẩm.

## F2 — P1 — Content API bị ngắt ở cả Core và BFF

### Triệu chứng và tái hiện

Test `Content read APIs fail closed without configured staging DB` nhận `/api/v1/content/overview` trả 404, trong khi contract mong đợi 503 khi thiếu DB. Trang `/content` vẫn còn mã gọi nhóm API này.

### Nguyên nhân

`kiokudo-core/src/app.ts` xóa import và đăng ký `registerContentRoutes`. Web xóa các route `api/v1/content/*` khỏi `src/lib/bff-read-policy.ts`.

### Hướng sửa

Khôi phục đăng ký Content API và allowlist/query validation BFF, kiểm tra xuyên suốt qua trang Content hiện có.

### Bằng chứng

Log test Core có `404 !== 503` tại `tests/content-read-api.test.ts`. Chưa sửa route.

## F3 — P1 — Nạp tuần mới làm mất lịch sử kiến thức đã học

### Triệu chứng và tái hiện

1. Tạo state mẫu, đánh dấu hoàn thành một mục từ vựng.
2. Lấy tập từ đã học bằng `getLearnedVocabularyIds`.
3. Validate gói mẫu `valid_next_week` và áp dụng `normalizedWeek` như `importNormalizedWeek`.
4. Lấy lại tập từ đã học và các mục hoàn thành.

Output thực tế từ các hàm hiện có.

```json
{"completedBefore":4,"learnedBefore":5,"newWeekValid":true,"completedAfter":0,"learnedAfter":0}
```

### Nguyên nhân

`WorkspaceProvider.tsx` thay duy nhất trường `state.week` bằng tuần mới. Kiến thức đã học được suy ra từ `state.week`, không có kho lịch sử tuần đã học. Báo cáo cũng đọc tuần hiện tại.

### Hướng sửa

Lưu lịch sử nhiều tuần và tập kiến thức đã học có thể truy nguyên từ các mục hoàn thành. Import chỉ cập nhật tuần tương ứng, bảo toàn các tuần khác. Bổ sung kiểm tra qua hai tuần liên tiếp và reload.

### Bằng chứng

Gói tuần mới validate hợp lệ nhưng tập từ đã học giảm 5 → 0. Chưa sửa persistence hoặc import.

## F4 — P1 — Lịch sử thời gian tự bị cắt sau khoảng 67 phút

### Triệu chứng và tái hiện

`WorkspaceProvider.tsx` flush mỗi 10 giây và append bằng `activityIntervals: [...prev.activityIntervals.slice(-400), newInterval]`.

Mô phỏng đúng phép cập nhật này qua 720 lần, tương đương hai giờ hoạt động liên tục, có kết quả.

```json
{"twoHoursExpectedSeconds":7200,"retainedSeconds":4010,"retainedSlices":401}
```

### Nguyên nhân

Xóa các khoảng thời gian cũ mà không tổng hợp chúng vào dữ liệu lịch sử. Báo cáo ngày và tuần lấy trực tiếp mảng bị cắt nên có thể mất số phút đã ghi nhận.

### Hướng sửa

Gộp khoảng thời gian và lưu trữ lịch sử theo ngày/phiên, giữ tổng thời lượng hợp lệ khi compact dữ liệu. Kiểm tra nhiều giờ, nhiều ngày và các khoảng trùng giữa tab.

### Bằng chứng

Hai giờ đầu vào còn 4.010 giây trong dữ liệu báo cáo. Chưa sửa bộ đếm.

## F5 — P1 — Hồi quy cleanup SQLite trên Windows

### Triệu chứng và tái hiện

Chạy `npm.cmd test` trong Core trên Windows. Nhiều test lỗi `EBUSY` khi unlink `review.db`, `test.db`, `local.db` hoặc `seed.db`. Test cleanup còn báo `SQLite fixture cleanup requires node --expose-gc on Windows; use npm test`.

### Nguyên nhân

`package.json` bỏ `--expose-gc`. Các fixture và test staging chuyển từ helper đã xử lý native handles sang `rm` trực tiếp sau `client.close()`.

### Hướng sửa

Khôi phục vòng đời cleanup đã có ở baseline và flag dành cho test. Giữ lỗi cleanup được báo khi vượt giới hạn retry. Chạy lại toàn bộ Core trên Windows.

### Bằng chứng

Core 10/24 test đạt, 14 lỗi gồm lỗi Content và các lỗi cleanup. Chưa thay đổi test hay helper để che lỗi.

## F6 — P2 — Báo cáo ngày dùng ngày demo cố định

### Triệu chứng và tái hiện

`ReportsPage` chọn kỳ ngày bằng `state.referenceToday`. Seed đặt ngày này là `2026-12-06`; `importNormalizedWeek` không cập nhật nó. Provider cũng quay về ngày này nếu hôm nay ở ngoài khoảng tuần hiện tại.

### Ảnh hưởng

Ngày 07/12 và các ngày tiếp theo, chọn báo cáo ngày vẫn có thể truy vấn 06/12, bỏ qua thời gian vừa được ghi nhận. Nạp tuần khác vẫn giữ ngày báo cáo cũ.

### Hướng sửa

Tách đồng hồ demo khỏi ngày thực tế, mặc định báo cáo ngày theo ngày hiện tại Asia/Ho_Chi_Minh. Cho demo mode được nhận diện rõ nếu cần giữ mốc mẫu.

### Bằng chứng

Đối chiếu trực tiếp `src/app/reports/page.tsx` dòng 25, `seed-data.ts` dòng 13 và `WorkspaceProvider.tsx` dòng 367–369. Chưa xác minh giao diện.

## F7 — P2 — Ba test fidelity bị hồi quy vì CRLF

### Triệu chứng và nguyên nhân

Commit mới bỏ chuẩn hóa CRLF → LF khỏi các test SHA-1. Trên checkout Windows, JPD133, Grammar và CSS fidelity thất bại.

### Bằng chứng phân biệt với thay đổi giao diện

Hash sau khi chuẩn hóa LF của `PatternCard.tsx` là `479da1f73420b40dd3d40afd6299921fa04ca495`, của trang curriculum là `e46f712e2f6ebb7e3ab22ae89b6cb161a4fa55c3`, đều khớp baseline. Các file này không có trong diff commit mới. Không có cơ sở kết luận mất fidelity giao diện từ các lỗi SHA này.

### Hướng sửa

Khôi phục chuẩn hóa xuống dòng khi hash file text, giữ hash file ảnh theo bytes. Chạy lại các test với baseline hiện có trước khi cân nhắc thay mã băm. Chưa cập nhật mã băm nào trong lần thẩm định này.

## Giới hạn của prototype AI

`rag-agents.ts` dùng pipeline mô phỏng và UI có nhãn phản hồi minh họa. Ingestion tạo nội dung mẫu, trạng thái kiểm chứng cũng được dựng bằng logic mô phỏng. Đây là phạm vi prototype đã ghi trong đặc tả. Cần đánh giá riêng connector, truy xuất, model và kiểm chứng thực trước khi sử dụng với học liệu thật.

## Kết luận nghiệm thu

Chưa đạt quality gates vì Web typecheck lỗi và cả hai bộ test còn fail. Các lỗi F3/F4 tác động trực tiếp tới quản lý kiến thức và thống kê thời gian, cần xử lý trước khi dùng lâu dài. Chưa có bản sửa hoặc bằng chứng kiểm thử sau sửa.
