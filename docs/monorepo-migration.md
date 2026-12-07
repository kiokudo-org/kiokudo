# Chuyển Kiokudo sang monorepo

Ngày thực hiện 07/12/2026.

## Nguồn và cấu trúc

- Repo mới là `https://github.com/kiokudo-org/kiokudo`, chế độ public theo hai repo nguồn.
- `kiokudo-org/kiokudo-core` tại `3b09d3f` được nhập vào `be/`.
- `kiokudo-org/kiokudo-web` tại `a16c0ca` được nhập vào `fe/`.
- Cả hai lịch sử được nhập bằng Git subtree đầy đủ, giữ commit gốc trong ancestry.
- Bản sao tài liệu chung được chuyển từ `fe/docs/workspace` ra gốc gồm `AGENTS.md`, `README.md`, `blueprint.md`, `bug/`, `templates/` và `specialists/`.
- Báo cáo thẩm định `bug/BUG-003-github-review-20261207.md` được bổ sung từ workspace nguồn.

## Thay đổi phục vụ chuyển repo

- Root có script cài dependency theo lockfile riêng, chạy BE/FE, typecheck, test và build.
- GitHub Actions chuyển vào `.github/workflows`, cập nhật working-directory theo `be/` và `fe/`.
- Smoke workflow dùng BE/FE của cùng checkout, thay bước checkout repo Core bên ngoài.
- Backend mặc định `127.0.0.1:4000`, FE dùng cổng 3000. Biến môi trường vẫn có thể ghi đè địa chỉ và cổng.
- Đường dẫn tài liệu gốc được cập nhật theo cấu trúc mới.
- Root ignore metadata Windows, dependency, build output và môi trường riêng.

## Kiểm tra sau khi chuyển

| Kiểm tra | Kết quả trên Windows |
|---|---|
| Lịch sử Core và Web đều là ancestor của HEAD | Đạt |
| Cài dependency bằng `npm run install:all` | Đạt |
| BE `npm run check` | Đạt |
| FE `npm run check` | Đạt |
| BE `npm run build` | Đạt |
| FE `npm run build` | Đạt |
| BE `npm test` | 10/24 đạt, 14 lỗi |
| FE `npm test` | 36/39 đạt, 3 lỗi |
| BE Python unittest | 14 test, 1 failure và 9 error, một số test có lỗi cả trong cleanup |

Các lỗi npm test trùng kết quả bản nguồn đã được thẩm định trước chuyển.
Python có lỗi khóa SQLite trên Windows và assertion quyền POSIX `0o600`
trong môi trường Windows. Chưa chạy Python suite trên Linux trong phiên này.
Không coi việc build thành công là nghiệm thu các lỗi nghiệp vụ đã ghi trong BUG-003.

Các kiểm tra trên được chạy thực tế bằng terminal. GitHub Actions và smoke test
HTTP sẽ có kết quả riêng trên GitHub sau push. Phiên chuyển repo chưa kiểm tra giao diện bằng trình duyệt.

## Cách dùng

Từ gốc repo chạy `npm run install:all`. Sau đó dùng hai terminal chạy
`npm run dev:be` và `npm run dev:fe`. Thiết lập biến môi trường theo hai file
`.env.example` khi cần bật kết nối BFF/Core và staging.

Đầu vào đặc tả cho AI Studio là `blueprint.md` phần 9 và 10. File tham chiếu
module hiện có nằm dưới `fe/src`. Các issue thẩm định nằm trong `bug/`.
