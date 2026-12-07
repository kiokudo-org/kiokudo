# Software Development Blueprint: Kiokudo Learning System

**System Name:** Hệ thống Học tập & Tra cứu Kiokudo (記奥道)  
**Status:** Approved & Living Document  
**Version:** 1.0  
**Owner:** BA Blueprint & Development Lead  
**Stack:** Next.js 15 (Frontend) + Fastify 5 (Backend) + Drizzle ORM + SQLite  
**Architecture Pattern:** BFF (Backend-For-Frontend) with Single-Owner Signed Tokens  

---

## 1. Executive Summary

- **Business Problem:**
  1. Người học tiếng Nhật gặp khó khăn trong việc hệ thống hóa kiến thức giữa giáo trình trên lớp (JPD133 theo từng Slot học), kho từ vựng JLPT (N5) và cấu trúc ngữ pháp thực hành.
  2. Dữ liệu học tập trước đây nằm phân tán trong các file JSON tĩnh và trang HTML cũ (`kiokudo-studio.html`), thiếu một công cụ quản lý và tra cứu học liệu tập trung (Read-only Content Catalog).
  3. Cần một hệ thống luyện phản xạ nhanh (Dò bài, chia động từ Dojo) và làm bài tập trắc nghiệm ngữ pháp có giải thích chi tiết tiếng Việt.
- **Desired Outcome:**
  1. Hợp nhất toàn bộ học liệu tiếng Nhật vào cơ sở dữ liệu SQLite chuẩn hóa, quản lý qua Fastify Core API và hiển thị trên giao diện mỹ thuật Washi/Sumi hiện đại.
  2. Cung cấp trang Quản lý Nội dung (`/content`) giúp người học tra cứu từ vựng theo từng Slot (Slot 1 -> 12) của JPD133 hoặc duyệt riêng kho N5 mà không bị lẫn lộn.
  3. Duy trì phân hệ luyện thi IELTS Albion độc lập với trải nghiệm người dùng chuyên biệt.

---

## 2. Phạm vi hệ thống (System Scope)

### Discovery sản phẩm cá nhân — 2026-12-06

- Người dùng xác nhận dùng cá nhân, mục tiêu tiếng Nhật N5 → N2 và IELTS 4.0 → 7.5.
- Trọng tâm quản lý tài liệu, kiến thức đã học và gói nội dung bảy ngày được chuẩn bị mỗi tuần. Định dạng nhập còn mở.
- Học tiếng Nhật theo Minna no Nihongo. Nội dung lộ trình IELTS để trống để người dùng soạn sau.
- Lịch giữ nguyên khi bỏ lỡ buổi. Người dùng dự định học mỗi ngày, đánh dấu hoàn thành từng mục trong buổi.
- Dashboard cần buổi tiếp theo, số buổi hoàn thành trong tuần, kiến thức cần ôn, lịch sử học, tiến bộ theo giáo trình và tổng thời gian học.
- AI cần hỏi đáp có dẫn nguồn từ tài liệu đã nạp, giải thích kiến thức và tổng hợp tiến độ để đề xuất lượng học vừa sức.
- Multi-agent gồm trợ giảng phối hợp tìm nguồn, giải thích, kiểm chứng với nguồn và cố vấn học tập tổng hợp tiến độ, khối lượng còn lại, đề xuất lượng học. Gói data được agent bên ngoài lọc trước khi nạp.
- Tài liệu cần hỗ trợ PDF, ảnh, audio, video, trang web, ghi chú, NotebookLM, Docs và Slides. Với NotebookLM, Google Docs và Slides, người dùng chọn chỉ dán liên kết. Cách xử lý quyền truy cập và nội dung nguồn liên kết còn cần xác nhận.
- Cho phép chọn đoạn tài liệu để hỏi AI. Người dùng không yêu cầu lưu vị trí đọc, đánh dấu đoạn hay ghi chú gắn đoạn.
- Khi nguồn thiếu, AI tự động bổ sung câu trả lời bằng kiến thức chung và ghi rõ phần sử dụng kiến thức chung. Không cần nút chọn riêng để bật chế độ này.
- Đầu ra mong muốn là đặc tả để Google AI Studio dựng prototype giao diện.
- Dò bài giữ logic module hiện tại, chỉ ôn từ vựng đã học. Hoàn thành mục từ vựng của buổi học ghi nhận toàn bộ từ thuộc mục là đã học.
- Luyện chia động từ giữ logic module hiện tại và bổ sung nút “Giải thích bằng AI”. Phản hồi cần quy tắc chia, lý do đáp án sai, ví dụ và nguồn tài liệu.
- AI truy xuất toàn bộ kho, được dùng kiến thức chưa học để giải thích khi liên quan.
- Báo cáo hỗ trợ theo ngày, theo tuần và theo yêu cầu, trình bày nội dung đã học và đánh giá khối lượng kiến thức, thời gian luyện tập so với mục tiêu. AI tạo kế hoạch điều chỉnh dưới dạng đề xuất tham khảo.
- Hệ thống tự ghi nhận thời gian sử dụng web, không cho nhập hoặc sửa số phút học thủ công. Chỉ tính khi tab đang hiển thị và cửa sổ ứng dụng được sử dụng. Chuyển tab, thu nhỏ hoặc khóa máy thì tạm dừng. Nhiều tab chỉ tính một lần. Đọc hoặc xem lâu không tương tác vẫn được tính khi cửa sổ và tab hoạt động.
- Lịch không cho kéo thả, theo quyết định mới nhất thay thế yêu cầu kéo thả trước đó.
- Link không truy cập được hiển thị thông báo yêu cầu người dùng mở quyền truy cập.
- Thiết bị sử dụng chính là laptop.
- Mốc mục tiêu tính từ discovery ngày 06/12/2026 là N2 trong hai năm và IELTS 7.5 trong một năm. Người dùng đồng ý cấu trúc tuần bảy ngày với các mục có môn, tiêu đề, mục tiêu, tài liệu/link, kiến thức, thời lượng dự kiến và bài luyện liên quan.
- Phạm vi phiên làm việc là đặc tả nhu cầu và prototype. Những đề xuất sửa lỗi chỉ là nội dung bàn giao, chưa phải quyết định thay đổi logic.

#### Kịch bản nghiệp vụ đã xác nhận

```gherkin
Scenario: Dò bài chỉ ôn từ đã học
  Given kho từ vựng chứa các từ đã học và chưa học
  When người dùng mở một phiên Dò bài
  Then mọi thẻ trong phiên đều thuộc tập từ đã học

Scenario: Hỏi AI về đoạn tài liệu
  Given người dùng đã mở tài liệu hỗ trợ chọn đoạn
  When người dùng chọn một đoạn và đặt câu hỏi
  Then trợ giảng nhận câu hỏi kèm đoạn và nguồn tương ứng
  And phản hồi dựa trên tài liệu có dẫn nguồn
```

### In Scope
- **FR-001 (Content Hub):** Tra cứu kho từ vựng (JPD133 & N5), lọc theo Slot 1–12, tìm kiếm từ khóa, phân trang, duyệt cấu trúc ngữ pháp và ngân hàng bài tập (Chế độ chỉ đọc - Read-only).
- **FR-002 (Grammar & Practice):** Danh mục bài học ngữ pháp, hiển thị thẻ mẫu câu, sơ đồ cấu trúc trực quan (Structure Diagram), và chế độ luyện tập bài tập trắc nghiệm/điền từ kèm kiểm tra kết quả ngay.
- **FR-003 (JPD133 Curriculum):** Quản lý lộ trình 12 slot học theo giáo trình đại học JPD133, mapping từ vựng theo chủ đề gia đình, trường học, mua sắm, thời gian...
- **FR-004 (Dojo Conjugation):** Luyện chia động từ tiếng Nhật với 10 thể (thể Te, thể Ta, thể Nai, thể Masu, thể Khả năng, Thể Bị động, Thể Sai khiến, Thể Mệnh lệnh, Thể Ý chí, Thể Điều kiện).
- **FR-005 (Dò bài Review):** Giao diện hồi tưởng thẻ từ vựng phản xạ nhanh.
- **FR-006 (IELTS Albion):** Phân hệ luyện kỹ năng Speaking, Writing và bảng theo dõi lỗi sai (Mistakes Tracker) với phong cách thiết kế Albion cổ điển.

### Out of Scope (Hiện tại)
- Chức năng ghi đè/chỉnh sửa thẻ từ vựng trực tiếp từ web UI (chế độ ghi tạm thời bị vô hiệu hóa để bảo vệ tính toàn vẹn của học liệu chuẩn).
- Tích hợp cổng thanh toán trực tuyến.
- Cơ chế multi-tenant nhiều người dùng công khai (hiện dùng mô hình Single-Owner phục vụ cá nhân/staging).

---

## 3. Danh mục Yêu cầu Chức năng (Functional Requirements - FR)

| FR ID | Tên chức năng | Phân hệ | Mô tả tóm tắt | Tiêu chí chấp nhận (Acceptance Criteria) |
|---|---|---|---|---|
| **FR-001** | Content Management Hub | Core / Web | Tra cứu từ vựng, ngữ pháp, bài tập | Given người dùng vào `/content`, Khi chọn tab "Kho từ vựng" và chọn "Slot 3", Then hệ thống chỉ trả về đúng các từ vựng thuộc Slot 3 của JPD133. |
| **FR-002** | Grammar Lesson & Exercises | Core / Web | Xem mẫu câu & làm bài tập kiểm tra | Given người dùng làm bài tập điền từ, Khi nhập câu trả lời, Then hệ thống thông báo đúng/sai tức thì và hiển thị giải thích tiếng Việt. |
| **FR-003** | JPD133 Slot Curriculum | Web / Core | Quản lý 12 Slot học có cấu trúc | Given người dùng chọn Slot X, Then hiển thị đúng danh mục từ vựng, kanji và ngữ nghĩa của slot tương ứng. |
| **FR-004** | Dojo Verb Conjugation | Web | Luyện chia động từ tương tác | Given người dùng nhập động từ và thể cần chia, Then máy phản xạ so khớp kết quả ngay lập tức với audio phát âm. |
| **FR-005** | Dò bài Reflexive Review | Web | Ôn tập từ vựng phản xạ | Given người dùng bắt đầu phiên dò bài, Then hiển thị mặt trước, ấn lật thẻ để xem mặt sau và đánh giá mức độ nhớ. |
| **FR-006** | IELTS Session & Tracker | Core / Web | Luyện Speaking/Writing & lưu bản thảo | Given người dùng hoàn thành bài viết IELTS, Then hệ thống lưu bản nháp theo phiên và cập nhật vào bảng tiến độ. |

---

## 4. Mô hình Dữ liệu (SQLite Data Schema)

Cơ sở dữ liệu SQLite trong `kiokudo-core` được quản lý bởi Drizzle ORM gồm các bảng chính:

1. **`decks`**: Danh mục bộ thẻ học (`fixture_jpd133`, `fixture_n5`).
2. **`cards`**: Kho thẻ từ vựng (chứa `front`, `reading`, `meaning`, `pitch`, `sentence`, `tags` lưu JSON mảng `[file, theme, slot]`).
3. **`grammar_lessons`**: Danh sách bài học ngữ pháp.
4. **`grammar_patterns`**: Các mẫu câu ngữ pháp kèm sơ đồ cấu trúc `structure_slots` và ví dụ.
5. **`grammar_exercises`**: Ngân hàng câu hỏi trắc nghiệm (MCQ) và điền khuyết (Cloze).
6. **`grammar_exercise_attempts`**: Lịch sử làm bài tập và kết quả chấm điểm.
7. **`ielts_sessions` & `ielts_drafts`**: Quản lý phiên luyện viết/nói và lịch sử chỉnh sửa bản thảo.

---

## 5. Danh mục API Contracts (Backend Fastify)

| Endpoint | Method | Chức năng | Query Params / Body | Phân quyền |
|---|---|---|---|---|
| `/api/v1/content/overview` | `GET` | Tổng quan số lượng học liệu | Không có | Read-only / Owner |
| `/api/v1/content/vocab` | `GET` | Tìm kiếm & lọc từ vựng | `deckId`, `slot` (1-12), `q`, `limit`, `offset` | Read-only / Owner |
| `/api/v1/content/patterns` | `GET` | Tra cứu mẫu câu ngữ pháp | `lessonId`, `jlpt`, `q`, `limit`, `offset` | Read-only / Owner |
| `/api/v1/content/exercises` | `GET` | Tra cứu ngân hàng bài tập | `patternId`, `type`, `limit`, `offset` | Read-only / Owner |
| `/api/v1/grammar/lessons` | `GET` | Lấy danh sách bài học | Không có | Read-only / Owner |
| `/api/v1/grammar/practice/attempt` | `POST` | Nộp bài tập kiểm tra | `{ exerciseId, submittedAnswer }` | Owner Asserted |

---

## 6. Ma trận Truy nguyên (Traceability Matrix)

| FR ID | Bảng Dữ liệu | API Endpoint | Component / Trang FE | Test Suite Kiểm thử |
|---|---|---|---|---|
| **FR-001** | `cards`, `decks` | `/api/v1/content/*` | `src/app/content/page.tsx` | `tests/content-read-api.test.ts` (Core) |
| **FR-002** | `grammar_patterns`, `grammar_exercises` | `/api/v1/grammar/*` | `src/app/grammar/*` | `tests/phase4b-write-api.test.ts` (Core) |
| **FR-003** | `cards` | `/api/v1/content/vocab?slot=` | `src/app/curriculum/jpd133/*` | `tests/jpd133-fidelity.test.ts` (Web) |
| **FR-004** | `japanese-verbs.json` | Local Engine | `src/app/conjugation/page.tsx` | `tests/core-invariants.test.ts` (Web) |
| **FR-005** | `cards` | Local / Staging | `src/app/review/dobai/page.tsx` | `tests/visual-fidelity.test.ts` (Web) |
| **FR-006** | `ielts_sessions` | `/api/v1/ielts/*` | `src/app/ielts/*` | `tests/ielts-read.test.ts` (Core) |

---

## 7. Yêu cầu Phi chức năng (Non-Functional Requirements - NFR)

- **NFR-001 (Aesthetics):** Tuân thủ tuyệt đối chuẩn Washi/Sumi Design System: Tông màu giấy Dó (`#F7F4EB`), mực mài Sumi (`#1A1918`), đỏ Bengara (`#9E3223`) và lam chàm Samurai (`#16253B`).
- **NFR-002 (Performance):** Thời gian phản hồi API tra cứu học liệu < 50ms cho các truy vấn có lọc slot và phân trang.
- **NFR-003 (Security):** Mọi request từ Web sang Core đều phải được ký số JWT Single-Owner từ tầng BFF, cấm truy cập ẩn danh hoặc giả mạo.
- **NFR-004 (Quality Gates):** Mọi thay đổi code đều phải vượt qua TypeScript typecheck (`npm run check`) và toàn bộ test suite trước khi bàn giao.

---

## 8. Bảo trì vòng đời SQLite — BUG-002 (2026-11-14)

### FR-007: Dọn SQLite fixture tạm đáng tin cậy trên Windows

Test Core phải đóng mọi client/app sở hữu fixture trước khi dọn thư mục tạm.
Helper cleanup chỉ được xóa thư mục con trực tiếp của `tmpdir()` có tên bắt đầu
bằng `kiokudo-`. Khi Windows báo `EBUSY` sau khi đóng kết nối, test được phép
chạy GC để giải phóng native statements rồi thử lại tối đa ba lần. Mọi lỗi
không thuộc trường hợp này hoặc lỗi còn tồn tại sau giới hạn phải được báo ra.

### Acceptance Criteria (Gherkin)

```gherkin
Scenario: Hoàn tất staging rehearsal trên Windows
  Given một đường dẫn SQLite tạm mới và dữ liệu fixture hợp lệ
  When tạo staging, audit và đóng các kết nối sở hữu hoàn tất
  Then audit xác nhận dữ liệu đúng như manifest
  And thư mục tạm có thể được xóa mà không gặp EBUSY

Scenario: Khởi động bị từ chối do sai staging marker
  Given cơ sở dữ liệu tạm có staging marker không khớp cấu hình
  When Core khởi động và kiểm tra danh tính staging
  Then Core từ chối phục vụ request với lỗi identity mismatch
  And kết nối sở hữu được đóng để dọn được thư mục tạm

Scenario: Từ chối dọn đường dẫn ngoài fixture tạm
  Given một đường dẫn ngoài phạm vi thư mục fixture được phép
  When gọi helper cleanup
  Then helper báo lỗi trước khi xóa bất kỳ tệp nào

Scenario: Khóa không được giải phóng sau giới hạn retry
  Given Windows vẫn báo EBUSY sau ba lần retry có GC
  When helper cleanup kết thúc
  Then lỗi cleanup được báo ra và test không được coi là đạt
```

### Decisions và phạm vi nghiệm thu

- **Decision D-007:** Giới hạn sửa lỗi trong test harness; giữ nguyên API
  contract, schema, xác thực, staging identity và xử lý lỗi seed của ứng dụng.
  Không migration, sửa dữ liệu production hoặc thay đổi giao diện.
- **Decision D-008:** Development đã tái hiện `libsql` 0.5.29 giữ native
  statements sau `client.close()` đến khi GC chạy; tham chiếu upstream
  `https://github.com/tursodatabase/libsql-js/issues/228`. Dùng workaround
  test-only qua `--expose-gc`, chỉ khi Windows báo `EBUSY`, tối đa ba retry.
  Đây là khắc phục test harness, không tuyên bố sửa native driver.
- **Decision D-009:** Không nuốt lỗi cleanup hoặc bỏ qua test. Helper từ chối
  đường dẫn ngoài phạm vi fixture tạm; lỗi khác `EBUSY`, thiếu GC hoặc hết
  retry phải được báo ra. Phạm vi này không mở rộng sang seed error recovery
  của ứng dụng.
- **Traceability:** `package.json`, `tests/temp-database.ts`,
  `tests/fixtures.ts`, `tests/staging-identity.test.ts`,
  `tests/staging-seed.test.ts` (Core).
- **Evidence cần bàn giao:** Nhóm test tái hiện đạt; toàn bộ test Core và Web
  đạt; `npm run check` của cả hai dự án không lỗi. Chỉ ghi kết quả đã chạy thật.

---

## 9. Đặc tả sản phẩm đích cho Google AI Studio

Ngày tổng hợp 06/12/2026. Trạng thái sẵn sàng để người dùng rà soát.

Phần 9 và 10 mô tả sản phẩm mong muốn được chốt trong discovery, dùng làm đầu vào dựng prototype. Các phần trước lưu bối cảnh triển khai cũ. Khi có khác biệt, dùng các quyết định mới trong phần này cho prototype. Chức năng được mô tả ở đây là yêu cầu đích, không phải tuyên bố đã triển khai hoặc nghiệm thu.

### 9.1. Mục tiêu và người dùng

Một người dùng cá nhân, sử dụng chủ yếu trên laptop, đồng thời học ở trường và nghiên cứu. Khó khăn chính là học thiếu đều đặn, lượng kiến thức lớn và quỹ thời gian hạn chế.

Sản phẩm tập trung quản lý tài liệu, kế hoạch bảy ngày, kiến thức đã học, luyện tập và báo cáo tiến độ. Mỗi tuần người dùng chuẩn bị một gói data đã được agent bên ngoài lọc trước và nạp vào hệ thống.

| Mục tiêu | Mức xuất phát | Đích | Khoảng thời gian |
|---|---|---|---|
| Tiếng Nhật | N5 | N2 | Hai năm từ thời điểm discovery |
| IELTS | 4.0 | 7.5 | Một năm từ thời điểm discovery |

Ngày đích quy đổi để hiển thị prototype là 06/12/2028 và 06/12/2027. Đây là quy đổi khoảng thời gian người dùng cung cấp, chưa phải lịch thi đã đăng ký.

Giáo trình tiếng Nhật là Minna no Nihongo. Nội dung lộ trình IELTS để trống để người dùng tự soạn. Các tài liệu bổ sung phục vụ N2 sẽ do người dùng cung cấp, chưa có danh mục chốt.

### 9.2. Phạm vi bản bàn giao

Đầu ra là prototype tương tác trên Google AI Studio. Cần thể hiện màn hình, điều hướng, trạng thái dữ liệu và các luồng hoàn chỉnh để người dùng đánh giá trải nghiệm.

Các giả định thiết kế sau là đề xuất để dựng prototype và cần được nhận diện khi bàn giao.

- Dữ liệu minh họa và phản hồi AI được gắn nhãn minh họa, có thể chạy bằng dữ liệu cục bộ khi chưa kết nối dịch vụ thực.
- Trạng thái nguồn tài liệu và pipeline multi-agent có thể được mô phỏng để kiểm tra trải nghiệm.
- Cấu trúc dữ liệu nghiệp vụ được chốt trước định dạng file nhập. Prototype dùng adapter dữ liệu có cấu trúc, định dạng trao đổi thực tế còn mở.
- Nội dung demo Nhật có thể dùng dữ liệu hiện có của dự án. Phân hệ IELTS có khung giao diện và trạng thái trống, chờ người dùng cung cấp nội dung.

### 9.3. Điều hướng và màn hình

| Màn hình | Nội dung và thao tác chính |
|---|---|
| Tổng quan | Buổi tiếp theo, số mục/buổi hoàn thành trong tuần, nội dung cần ôn, lịch sử học, tiến bộ theo giáo trình và mục tiêu, tổng thời gian |
| Kế hoạch tuần | Bảy ngày, các mục học, trạng thái hoàn thành và thời lượng dự kiến/thực tế, xem ngày và tuần |
| Chi tiết mục học | Mục tiêu, kiến thức, tài liệu, bài luyện liên quan, đánh dấu hoàn thành |
| Thư viện | Tài liệu theo môn, loại nguồn, giáo trình/bài và nội dung liên quan, tìm kiếm và mở tài liệu |
| Không gian học | Trình xem tài liệu và khung hỏi AI theo đoạn hoặc câu hỏi tự do |
| Dò bài | Module hiện có với dữ liệu đầu vào giới hạn ở từ đã học |
| Chia động từ | Module hiện có và nút Giải thích bằng AI |
| Báo cáo | Nội dung đã học theo ngày/tuần/khoảng thời gian, thời gian, độ đều đặn và đánh giá AI |
| Cố vấn | Phân tích tiến độ và kế hoạch điều chỉnh được đề xuất |
| Nạp tuần học | Chọn gói dữ liệu, xem trước cấu trúc và kết quả kiểm tra, nạp vào tuần tương ứng |

Khung tiếng Nhật giữ Washi/Sumi. Khung IELTS giữ Albion, tách biệt CSS và bố cục theo miền hiện có. Ngôn ngữ hướng dẫn và giải thích chính là tiếng Việt, nội dung Nhật/Anh giữ nguyên ngôn ngữ nguồn. Giữ điều hướng URL nhất quán với App Router hiện có khi tham chiếu dự án.

### 9.4. Cấu trúc dữ liệu nghiệp vụ

Các tên dưới đây mô tả hợp đồng nghiệp vụ, không ấn định cơ sở dữ liệu hoặc định dạng import.

| Thực thể | Thuộc tính nghiệp vụ cần có |
|---|---|
| LearningGoal | Môn, mức xuất phát, mức mục tiêu, ngày bắt đầu, ngày đích |
| StudyWeek | Định danh ổn định, tuần áp dụng, bảy ngày, nguồn gói, phiên bản |
| StudyDay | Ngày lịch, danh sách mục học |
| StudyItem | Định danh, môn, tiêu đề, mục tiêu, kiến thức, tài liệu, phút dự kiến, bài luyện, trạng thái, thời điểm hoàn thành |
| KnowledgeUnit | Định danh, loại từ vựng/ngữ pháp/nội dung, bài/giáo trình, các mục học liên quan |
| Vocabulary | Định danh, chữ Nhật, cách đọc, nghĩa Việt, ví dụ, bản dịch, nhóm/bài và nguồn |
| Material | Định danh, loại, tiêu đề, nguồn file/link, môn, trạng thái xử lý, lỗi truy cập |
| SourceFragment | Tài liệu, phần nội dung, vị trí trang/đoạn/slide/mốc thời gian nếu có |
| StudyActivity | Phiên, mục học hoặc màn hình, thời điểm bắt đầu/kết thúc, khoảng hoạt động hợp lệ |
| ReviewSession | Tập từ đầu vào, chiều dò, lượt trả lời, kết quả và độ trễ theo module hiện có |
| ConjugationAttempt | Động từ, thể đích, câu trả lời và phản hồi theo module hiện có |
| AIConversation | Câu hỏi, ngữ cảnh mục học/đoạn chọn, câu trả lời, trích dẫn, phần kiến thức chung |
| ProgressReport | Kỳ báo cáo, dữ liệu thực tế được tổng hợp, đánh giá và hạn chế của kết luận |
| PlanSuggestion | Nội dung đề xuất điều chỉnh, căn cứ báo cáo, thời điểm tạo |

Trạng thái hoàn thành mục học và trạng thái nguồn tài liệu được quản lý độc lập. Nguồn lỗi không tự biến mục học thành hoàn thành.

### 9.5. Danh mục yêu cầu chức năng

Mã SPEC-FR được dùng riêng cho đặc tả đích để phân biệt với FR của hệ thống cũ.

**SPEC-FR-001 — Nạp tuần học**

Người dùng nạp data đã chuẩn bị cho bảy ngày. Mỗi mục gồm môn, tiêu đề, mục tiêu, tài liệu/link, nội dung kiến thức, thời lượng dự kiến và bài luyện liên quan. Có bước xem trước và thông báo dữ liệu thiếu/sai. Một lỗi nhập cần chỉ ra ngày, mục và trường liên quan để sửa gói nguồn. Nạp lại cùng gói phải nhận biết được dữ liệu đã có để tránh nhân đôi kết quả và lịch sử học.

Định dạng file, chiến lược cập nhật phiên bản gói và cách xử lý thay đổi nội dung đã học là Open Question. Prototype phải thể hiện rõ trạng thái cần xử lý thay vì tự xóa lịch sử.

**SPEC-FR-002 — Lịch và hoàn thành**

Hiển thị kế hoạch theo ngày và tuần, ưu tiên tổ chức khối lượng học hơn khung giờ chính xác. Giữ ngày kế hoạch khi bỏ lỡ, cho thấy mục chưa hoàn thành. Lịch không cho kéo thả. Người dùng đánh dấu hoàn thành từng mục trong buổi.

Nếu hoàn thành muộn, giữ ngày kế hoạch và lưu thời điểm hoàn thành thực tế. Báo cáo phân biệt kế hoạch và hoạt động thực tế. Một mục được đánh dấu hoàn thành nhiều lần vẫn chỉ tính một mục hoàn thành.

**SPEC-FR-003 — Kiến thức đã học**

Khi hoàn thành mục từ vựng, toàn bộ từ thuộc mục được đưa vào tập đã học. Từ trùng giữa nhiều mục được nhận diện bằng định danh ổn định. Dò bài chỉ nhận các từ thuộc tập này. Tài liệu được nạp hoặc mở đọc chưa tự tạo trạng thái đã học cho từ vựng.

Quy tắc bỏ đánh dấu hoàn thành và ghi nhận kiến thức có trước khi dùng hệ thống còn mở, cần giải quyết trước khi triển khai dữ liệu thực.

**SPEC-FR-004 — Tự ghi nhận thời gian**

Tính thời gian sử dụng web khi tab đang hiển thị và cửa sổ hoạt động. Đọc PDF hoặc xem video lâu vẫn tính khi các điều kiện này còn đúng. Chuyển tab, mất focus, thu nhỏ hoặc khóa máy thì tạm dừng. Khi quay lại, chỉ cộng thời gian từ lúc hoạt động trở lại. Khoảng máy ngủ hoặc kết nối phiên bị gián đoạn cần được xử lý để tránh cộng thời gian treo.

Nhiều tab chỉ tính một lần theo khoảng thời gian hợp nhất. Không cung cấp ô nhập, sửa thời lượng hoặc tăng số phút bằng thao tác hoàn thành. Phút dự kiến phục vụ kế hoạch, phút thực tế phục vụ báo cáo. Hiển thị trạng thái đang ghi nhận/tạm dừng để người dùng hiểu số liệu.

Số liệu mang nghĩa thời gian sử dụng web được ghi nhận. Hoạt động mở tài liệu ngoài ứng dụng làm cửa sổ web mất focus sẽ tạm dừng bộ đếm theo quy tắc đã chốt. Cơ chế này cần được triển khai và kiểm thử thực tế ở giai đoạn sản phẩm.

**SPEC-FR-005 — Tài liệu nhiều định dạng**

Hỗ trợ quản lý PDF, ảnh, audio, video, trang web, ghi chú, nguồn NotebookLM, Google Docs và Slides. Với NotebookLM, Docs và Slides, thao tác nhập là dán link. Thư viện hiển thị tiêu đề, loại, môn, mục học liên quan và tình trạng nguồn.

Khi không truy cập được, hiển thị thông báo rõ cần mở quyền rồi cho thử lại. Các trạng thái cần có gồm chờ xử lý, đang xử lý, sẵn sàng, cần mở quyền, lỗi nguồn và nguồn chưa hỗ trợ trích xuất. Khả năng trích xuất từng nguồn cần được xác minh khi triển khai connector.

Nguồn sẵn sàng cho RAG phải có nội dung đọc được và vị trí nguồn có thể đối chiếu. Với audio/video, cần nội dung chuyển thành văn bản gắn mốc thời gian. Với ảnh hoặc PDF dạng quét, cần nội dung nhận dạng có thể truy nguyên về ảnh/trang. Link được lưu nhưng chưa trích xuất được cần có trạng thái phù hợp trong thư viện và khi hỏi AI.

**SPEC-FR-006 — Hỏi theo đoạn**

Người dùng chọn đoạn trong nội dung hỗ trợ chọn văn bản rồi bấm hỏi AI. Câu hỏi mang theo phần chọn, tài liệu và vị trí. Khung AI mở cùng không gian học để tiếp tục xem nội dung.

Với tài liệu media hoặc ảnh, prototype đề xuất chọn đoạn transcript hoặc văn bản trích xuất tương ứng. Cách tương tác này cần được người dùng rà soát. Không bổ sung tính năng lưu trang đọc, highlight lâu dài hoặc ghi chú gắn đoạn.

**SPEC-FR-007 — Trợ giảng AI/RAG**

Trợ giảng truy xuất toàn bộ kho tài liệu, gồm nội dung đã học và chưa học có liên quan. Ngữ cảnh bài đang học và đoạn chọn giúp hiểu câu hỏi. Phản hồi bằng tiếng Việt, giữ nguyên thuật ngữ và ví dụ Nhật/Anh khi cần.

Các khẳng định dựa vào kho tài liệu đi kèm nguồn có thể mở tới tài liệu và vị trí tương ứng nếu nguồn hỗ trợ. Khi thiếu nguồn, AI tự giải thích bằng kiến thức chung và ghi rõ phần sử dụng kiến thức chung. Tránh gắn trích dẫn của tài liệu cho phần kiến thức chung. Nếu chưa đủ dữ kiện để trả lời phù hợp, AI có thể hỏi lại.

Nếu truy xuất bị lỗi, AI thông báo lỗi nguồn và phân biệt phần trả lời từ kiến thức chung. Không tự tạo nguồn hoặc thông báo đã kiểm chứng khi chưa có bằng chứng truy xuất.

**SPEC-FR-008 — Dò bài giữ logic hiện tại**

Tham chiếu `kiokudo-web/src/app/review/dobai/page.tsx`. Giữ dò thuận Nhật → Việt, dò nghịch Việt → Nhật, mở đáp án, tự đánh giá nhớ/chưa nhớ, phát âm, hoàn tác, bắt đầu lại, bộ đếm phản xạ và tiến độ theo module hiện tại.

Thẻ chưa nhớ được đưa lại vào hàng đợi theo logic hiện có. Dữ liệu đầu vào thay bằng tập từ đã học, các bộ lọc hiện có phải được giới hạn trên tập này. Khi tập rỗng, hiển thị hướng dẫn hoàn thành mục từ vựng trước, phân biệt với hoàn thành một phiên có dữ liệu.

Yêu cầu bàn giao gồm kiểm tra tính nhất quán khi bắt đầu lại/đổi tập trong lúc chuyển thẻ, phím tắt khi focus trên điều khiển và phiên có một từ. Đây là các trường hợp cần kiểm chứng khi triển khai, chưa có kết luận nghiệm thu trong bản đặc tả.

**SPEC-FR-009 — Chia động từ giữ logic hiện tại và bổ sung AI**

Tham chiếu `kiokudo-web/src/app/conjugation/page.tsx` và `src/lib/conjugation-engine.ts`. Giữ các chế độ điền từ, lướt nhanh, lý thuyết, bộ lọc nhóm, sổ tay, gợi ý và cách nhận đáp án hiện có. Mã hiện tại hỗ trợ thể Te và thể từ điển Ru, không tự mở rộng thành mười thể chỉ dựa vào mô tả cũ.

Thêm nút “Giải thích bằng AI”. Chỉ gọi trợ giúp khi người dùng bấm. AI nhận động từ, nhóm, thể đích, đáp án người dùng và kết quả hiện tại. Phản hồi gồm quy tắc chia, lý do đáp án sai nếu có, ví dụ và nguồn. Với đáp án đúng, giải thích vì sao đúng.

AI truy xuất tài liệu để giải thích. Kết quả chấm của module hiện tại được bảo toàn theo yêu cầu giữ logic. Các tình huống chấm lại cùng câu, đổi nhóm/thể và nhập bằng IME cần được kiểm tra trong giai đoạn hoàn thiện module. Quy tắc thống kê mới phải được người dùng xác nhận trước khi thay đổi.

**SPEC-FR-010 — Dashboard và báo cáo**

Dashboard có đủ sáu nhóm thông tin đã chọn. Báo cáo ngày, tuần và theo yêu cầu trình bày các mục và kiến thức đã học, kế hoạch chưa hoàn thành, thời gian hợp lệ, hoạt động luyện tập và độ đều đặn.

Tổng thời gian là hợp các khoảng hợp lệ, mục hoàn thành tính theo định danh duy nhất. Báo cáo dùng ngày hoạt động thực tế khi tổng hợp thời gian và hoàn thành, đồng thời cho đối chiếu ngày kế hoạch. Dùng múi giờ Asia/Ho_Chi_Minh cho hiển thị ngày và tuần. Quy ước tuần bắt đầu thứ Hai là đề xuất thiết kế cho prototype.

AI đánh giá khối lượng và thời gian so với mục tiêu, nêu dữ liệu quan sát, căn cứ và dữ liệu còn thiếu. Chưa có định mức khối lượng học, bài đánh giá trình độ hoặc lịch thi chi tiết được người dùng cung cấp. Vì vậy, báo cáo phải thể hiện mức độ chắc chắn phù hợp, không suy ra band IELTS hoặc mức JLPT từ số giờ đơn thuần.

**SPEC-FR-011 — Cố vấn và kế hoạch đề xuất**

Cố vấn tổng hợp tiến độ, khối lượng chưa học và thời gian tới mục tiêu. Đưa nhận xét cụ thể và đề xuất tăng/giảm khối lượng, thời lượng hoặc ưu tiên luyện tập, kèm lý do và dữ liệu làm căn cứ.

Kế hoạch điều chỉnh được hiển thị để tham khảo, không tự thay lịch học. Không có bước duyệt kế hoạch để áp dụng trong luồng prototype đã chốt. Giữ nguyên nguồn gói data do người dùng chuẩn bị.

**SPEC-FR-012 — Multi-agent trong sản phẩm**

Luồng trợ giảng gồm ba vai trò nối tiếp.

1. Agent truy xuất tìm nguồn liên quan và chuyển kèm đoạn trích, tài liệu, vị trí.
2. Agent giải thích soạn câu trả lời phù hợp câu hỏi, đánh dấu phần từ nguồn và phần kiến thức chung.
3. Agent kiểm chứng đối chiếu nội dung dựa trên tài liệu với nguồn, yêu cầu sửa phần không được nguồn hỗ trợ trước khi trả lời.

Luồng cố vấn gồm vai trò tổng hợp dữ liệu học và vai trò đánh giá, tạo đề xuất. Báo cáo phải truy nguyên được tới kỳ dữ liệu và các số liệu đã dùng. Đây là phân công trách nhiệm nghiệp vụ, không ấn định số model hoặc dịch vụ triển khai.

Hiển thị tiến trình dễ hiểu như đang tìm tài liệu, đang soạn giải thích, đang kiểm tra nguồn. Khi bước kiểm chứng lỗi hoặc nguồn thiếu, phản hồi thể hiện trạng thái tương ứng, cho thử lại. Nội dung tài liệu dùng làm dữ liệu tham khảo, không được làm thay đổi chỉ dẫn hệ thống hoặc kích hoạt thao tác ghi dữ liệu.

### 9.6. Luồng chính cần chạy xuyên suốt prototype

1. Nạp gói tuần → xem trước bảy ngày → phát hiện lỗi hoặc hoàn tất → mở kế hoạch tuần.
2. Mở mục hôm nay → đọc tài liệu → hệ thống ghi nhận thời gian → đánh dấu hoàn thành → dashboard cập nhật.
3. Hoàn thành mục từ vựng → mở Dò bài → ôn tập từ đã học theo logic cũ → xem kết quả phiên.
4. Mở luyện chia động từ → trả lời → nhận kết quả cũ → bấm Giải thích bằng AI → xem nguồn.
5. Mở tài liệu → chọn đoạn → hỏi → theo dõi truy xuất/giải thích/kiểm chứng → mở trích dẫn.
6. Dán link bị chặn → nhận thông báo mở quyền → thử lại → chuyển sang sẵn sàng khi có quyền.
7. Mở báo cáo ngày/tuần → xem nội dung và thời gian → yêu cầu AI đánh giá → xem kế hoạch được đề xuất.

### 9.7. Tiêu chí nghiệm thu Gherkin

```gherkin
Scenario: Ghi nhận toàn bộ từ trong mục đã hoàn thành
  Given mục học từ vựng chứa các từ có định danh ổn định
  When người dùng đánh dấu mục hoàn thành
  Then các từ thuộc mục có mặt trong tập từ đã học
  And Dò bài lấy dữ liệu từ tập từ đã học

Scenario: Chưa có từ đã học
  Given tập từ đã học rỗng
  When người dùng mở Dò bài
  Then hiển thị hướng dẫn hoàn thành mục từ vựng
  And không hiển thị kết quả đã thuộc từ

Scenario: Bỏ lỡ một ngày kế hoạch
  Given một mục được lên lịch nhưng chưa hoàn thành
  When ngày kế hoạch đã qua
  Then mục vẫn gắn với ngày kế hoạch ban đầu
  And được thể hiện là chưa hoàn thành

Scenario: Hoàn thành muộn
  Given mục có ngày kế hoạch trước hôm nay
  When người dùng hoàn thành hôm nay
  Then giữ ngày kế hoạch gốc
  And báo cáo ghi nhận ngày hoàn thành thực tế

Scenario: Đọc lâu không thao tác
  Given tab và cửa sổ ứng dụng đang hoạt động
  When người dùng đọc tài liệu mà không bấm chuột hoặc phím
  Then thời gian tiếp tục được ghi nhận

Scenario: Chuyển sang cửa sổ khác
  Given phiên đang ghi nhận thời gian
  When cửa sổ ứng dụng mất focus
  Then bộ đếm tạm dừng
  And khi quay lại chỉ tính từ thời điểm hoạt động trở lại

Scenario: Mở nhiều tab
  Given nhiều tab ứng dụng đang mở
  When tổng hợp các khoảng thời gian hợp lệ
  Then khoảng trùng được tính một lần
  And tổng thời gian không tăng theo số tab

Scenario: AI giải thích chia động từ theo yêu cầu
  Given người dùng đã nhập đáp án
  When bấm Giải thích bằng AI
  Then AI nhận ngữ cảnh động từ và thể cần luyện
  And phản hồi có quy tắc, phân tích đáp án và ví dụ
  And phần dùng tài liệu có nguồn đối chiếu

Scenario: AI dùng kiến thức chưa học có liên quan
  Given toàn kho có nội dung liên quan chưa được học
  When trợ giảng truy xuất để trả lời câu hỏi
  Then nội dung đó được phép dùng và dẫn nguồn
  And trạng thái đã học của nội dung vẫn giữ nguyên

Scenario: Nguồn không đủ
  Given nguồn truy xuất không hỗ trợ đầy đủ câu trả lời
  When AI trả lời bằng kiến thức chung bổ sung
  Then phần kiến thức chung được ghi rõ
  And không có nguồn giả được gắn cho phần này

Scenario: Link chưa mở quyền
  Given hệ thống không truy cập được tài liệu theo link
  When người dùng mở hoặc yêu cầu xử lý nguồn
  Then hiển thị thông báo mở quyền truy cập và thao tác thử lại
  And nguồn chưa được xem là đã sẵn sàng cho RAG

Scenario: Kiểm chứng phản hồi gặp lỗi
  Given phản hồi đang chờ agent kiểm chứng
  When bước kiểm chứng không hoàn thành
  Then hiển thị trạng thái lỗi hoặc chưa kiểm chứng
  And cho phép thử lại

Scenario: AI đề xuất thay đổi kế hoạch
  Given dữ liệu học cho thấy khối lượng thấp hơn kế hoạch
  When cố vấn tạo báo cáo
  Then hiển thị nhận xét có căn cứ và đề xuất điều chỉnh
  And lịch hiện tại giữ nguyên

Scenario: Chưa đủ dữ liệu đánh giá mục tiêu
  Given lịch sử học chưa đủ hoặc thiếu đánh giá trình độ
  When AI đánh giá khả năng tiến tới mục tiêu
  Then nêu rõ dữ liệu còn thiếu và phạm vi nhận xét
  And không tạo số band hoặc mức JLPT như kết quả đo thực tế
```

### 9.8. Những điểm mở trước khi triển khai thực tế

| Mã | Điểm cần chốt | Cách thể hiện trong prototype |
|---|---|---|
| OQ-01 | Định dạng file nhập và cập nhật gói tuần | Dữ liệu mẫu có cấu trúc, màn hình xem trước và lỗi nhập |
| OQ-02 | Giới hạn dung lượng và connector cho từng loại nguồn | Trạng thái hỗ trợ, lỗi và cần mở quyền |
| OQ-03 | Bỏ hoàn thành, kiến thức đã học trước khi dùng sản phẩm | Chưa thêm thao tác đảo trạng thái cho tới khi chốt quy tắc |
| OQ-04 | Định mức kiến thức/thời lượng, đánh giá trình độ | Nhận xét có giới hạn, không dựng số liệu năng lực |
| OQ-05 | Ngân sách, model, thời gian chờ, lưu trữ AI | Mô phỏng pipeline để đánh giá trải nghiệm |
| OQ-06 | Lưu trữ dữ liệu thật, đồng bộ, backup và xác thực | Giữ bối cảnh một người dùng, triển khai sau khi chốt |
| OQ-07 | Chọn đoạn transcript/OCR và quy ước tuần thứ Hai | Đề xuất thiết kế cần người dùng rà soát |

## 10. Prompt bàn giao Google AI Studio

Sao chép prompt dưới đây cùng toàn bộ phần 9. Nếu muốn giữ đúng module hiện tại, đính kèm thêm các file tham chiếu đã nêu trong SPEC-FR-008 và SPEC-FR-009 cùng dữ liệu động từ tương ứng.

```text
Hãy dựng prototype tương tác cho Kiokudo theo phần 9 của tài liệu đính kèm.

Người dùng là một cá nhân học tiếng Nhật N5 lên N2 trong hai năm và IELTS 4.0 lên 7.5 trong một năm, sử dụng chủ yếu laptop. Nhu cầu chính gồm quản lý tài liệu, tuần học bảy ngày do người dùng soạn, kiến thức đã học, luyện tập và báo cáo.

Dựng các màn hình và luồng trong phần 9.3 và 9.6. Các thao tác cần kết nối với cùng trạng thái ứng dụng để đánh dấu hoàn thành, tập từ đã học, dashboard và báo cáo cập nhật nhất quán.

Giữ bản sắc Washi/Sumi cho tiếng Nhật và Albion cho IELTS. Nội dung lộ trình IELTS để trống với trạng thái chờ người dùng cung cấp. Dữ liệu minh họa có nhãn rõ. Bố cục tối ưu laptop, thuận tiện xem tài liệu cùng khung AI.

Giữ logic Dò bài và chia động từ từ các file tham chiếu. Dò bài chỉ lấy từ đã học. Chia động từ bổ sung nút Giải thích bằng AI theo yêu cầu, có quy tắc, phân tích đáp án, ví dụ và nguồn. Nếu thiếu file tham chiếu, chỉ rõ phần còn thiếu trước khi mô phỏng logic.

Lịch không kéo thả. Thời gian thực tế do hệ thống ghi nhận theo tab/cửa sổ hoạt động, tạm dừng khi mất focus, hợp nhất khoảng thời gian nhiều tab. Đọc/xem lâu không thao tác vẫn tính khi cửa sổ và tab hoạt động. Người dùng không có trường nhập hoặc sửa thời gian thực tế.

Cho hỏi AI theo đoạn. Toàn kho tài liệu là phạm vi truy xuất, gồm kiến thức chưa học. Mô phỏng các bước tìm nguồn, giải thích, kiểm chứng, cùng các trạng thái thiếu nguồn và lỗi. Phần kiến thức chung tự bổ sung phải được ghi rõ. Dẫn nguồn cần có thao tác mở tài liệu và vị trí nếu có.

Nguồn gồm PDF, ảnh, audio, video, web, ghi chú, NotebookLM, Docs và Slides. Với NotebookLM, Docs và Slides, dùng thao tác dán link. Hiển thị thông báo mở quyền khi không truy cập được, cho thử lại. Phân biệt nguồn chưa xử lý với nguồn sẵn sàng để hỏi AI.

Báo cáo gồm nội dung đã học, thời gian hợp lệ và đánh giá khối lượng so với mục tiêu theo ngày, tuần và theo yêu cầu. Cố vấn tạo đề xuất điều chỉnh để tham khảo. Lịch học không tự thay đổi theo đề xuất.

Dùng dữ liệu và phản hồi AI minh họa khi chưa tích hợp dịch vụ thật. Mỗi trạng thái cần được kiểm thử bằng thao tác trong prototype. Các điểm OQ trong phần 9.8 phải được nhận diện, tránh tự biến chúng thành quyết định nghiệp vụ đã chốt.

Hãy bàn giao prototype có thể thao tác, nêu rõ luồng đã dựng, phần mô phỏng và điểm còn mở. Đối chiếu các kịch bản Gherkin trong phần 9.7 khi kiểm tra kết quả.
```
