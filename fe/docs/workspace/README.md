# Kiokudo System - Quản trị và Phát triển Phần mềm

Hệ sinh thái **Kiokudo** (記奥道) là nền tảng học tiếng Nhật chuyên sâu (kèm phân hệ IELTS Albion), áp dụng mô hình quản lý dự án khép kín chuẩn hóa theo cấu trúc **BA Blueprint & Development Delivery** (tham chiếu từ [WS_01_FU](https://github.com/Pen1112003/WS_01_FU)).

---

## 1. Kiến trúc tổng quan (Architecture Overview)

Kiokudo gồm 2 phân hệ độc lập, giao tiếp qua cơ chế **BFF (Backend-For-Frontend)** bảo mật cao:

```text
┌─────────────────────────────────────────────────────────────────┐
│ kiokudo-web (Next.js 15 App Router - Port 3000)                │
│  ├── Japanese Shell (Washi/Sumi Design System)                  │
│  │    ├── Home & Cổng Văn Hóa Honmaru (/)                       │
│  │    ├── Dò bài Ôn tập (/review/dobai)                         │
│  │    ├── Dojo Chia động từ (/conjugation)                      │
│  │    ├── Ngữ pháp & Luyện tập (/grammar)                       │
│  │    └── Quản lý Nội dung (/content)                           │
│  ├── IELTS Albion Shell (Dedicated British Aesthetic - /ielts) │
│  └── BFF Proxy Layer (/api/backend/[...path])                   │
└────────────────────────────────┬────────────────────────────────┘
                                 │ HTTP GET/POST (Signed Owner JWT)
┌────────────────────────────────▼────────────────────────────────┐
│ kiokudo-core (Fastify 5 + Drizzle ORM - Port 4000)              │
│  ├── Single-Owner Security Boundary                             │
│  ├── Content API (/api/v1/content/*)                            │
│  ├── Grammar API (/api/v1/grammar/*)                            │
│  ├── IELTS API (/api/v1/ielts/*)                                │
│  └── SQLite Database (kiokudo.db / staging.db)                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## 2. Cấu trúc thư mục Workspace

```text
kikoku-organization/
├── README.md                      # Tài liệu tổng quan toàn bộ hệ thống (file này)
├── AGENTS.md                      # Quy tắc, vai trò và chuẩn giao tiếp cho AI Agents
├── blueprint.md                   # Software Development Blueprint (Nguồn chân lý nghiệp vụ)
├── bug/                           # Theo dõi lỗi có bằng chứng (BUG-001, BUG-002, ...)
│   └── BUG-001-nav-and-fidelity.md
├── templates/                     # Mẫu báo cáo nghiệm thu và delivery
│   └── delivery-report.md
├── kiokudo-core/                  # Backend service (Fastify + SQLite)
│   ├── src/                       # Source code BE (routes, db, auth)
│   ├── tests/                     # White-box & contract tests
│   └── package.json
└── kiokudo-web/                   # Frontend service (Next.js 15)
    ├── src/                       # Source code FE (app router, components, lib)
    ├── tests/                     # Component, visual fidelity & BFF tests
    └── package.json
```

---

## 3. Quy trình làm việc 2 giai đoạn (Operating Model)

Mọi tính năng mới hoặc chỉnh sửa đều phải đi qua luồng khép kín:

```text
Ý tưởng / Nhu cầu
    │
    ▼ [1. BA Blueprint Phase]
  - Khám phá nghiệp vụ, chốt phạm vi (Scope)
  - Phân tích Functional Requirement (FR-xxx) & Acceptance Criteria (Gherkin)
  - Đặc tả API Contract & Schema dữ liệu
  - Cập nhật vào blueprint.md
    │
    ▼ [2. Development Delivery Phase]
  - Thiết kế giải pháp (Solution Design)
  - Triển khai code theo lát cắt dọc (Vertical Slice: BE API -> BFF -> FE UI)
  - Chạy White-box tests (Unit, Service, Contract, Typecheck, Lint)
  - Chạy Black-box tests (API HTTP, UI Journey)
  - Xuất Delivery Report kèm bằng chứng thực (Evidence) -> Chuyển trạng thái Done
```

---

## 4. Lệnh chạy và phát triển cục bộ

### Khởi động môi trường (Local Dev)
- **Backend (kiokudo-core):**
  ```bash
  cd kiokudo-core
  npm install
  npm run dev          # Chạy Fastify tại http://127.0.0.1:4000
  ```
- **Frontend (kiokudo-web):**
  ```bash
  cd kiokudo-web
  npm install
  npm run dev          # Chạy Next.js tại http://localhost:3000
  ```

### Kiểm tra chất lượng (Quality Gates)
- **Typecheck & Linter:**
  ```bash
  cd kiokudo-core && npm run check
  cd ../kiokudo-web && npm run check
  ```
- **Chạy Test Suite:**
  ```bash
  cd kiokudo-core && npm test
  cd ../kiokudo-web && npm test
  ```

---

## 5. Quy tắc truy nguyên (Traceability Rules)

- Mỗi màn hình UI, mỗi endpoint API, mỗi bảng database đều phải gắn mã `FR-xxx` tương ứng trong [blueprint.md](file:///d:/project/kikoku-organization/blueprint.md).
- Khi phát hiện bug, lập file `bug/BUG-###-<slug>.md` ghi nhận nguyên nhân gốc rễ và bằng chứng sửa chữa trước khi đóng bug.
