# RxAssure API (`api.rxassure.store`)

Stateless Node.js + Express + MongoDB backend powering:
- **`ctrl.rxassure.store`** — UPFSDA Superadmin onboarding & compliance panel
- **`up.rxassure.store`** — Public multi-tenant pharmacy storefront (`/:city/:storeSlug`)

## Setup

```bash
cp .env.example .env
# Fill in MONGO_URI, JWT_SECRET, SUPERADMIN_*, and CLOUDINARY_* values
npm install
npm run seed
npm start
```

## Endpoints

### System
- `GET /api/health` — Uptime & MongoDB readiness check

### Auth (`ctrl.rxassure.store`)
- `POST /api/auth/login` — Superadmin login (`{ email, password }`)
- `GET /api/auth/me` — Current admin profile (`Bearer <token>`)

### Superadmin (`Bearer <token>` required)
- `GET /api/admin/dashboard` — KPI stats + paginated/searchable recent submissions
- `POST /api/admin/stores` — Create store (`multipart/form-data` or JSON)
- `GET /api/admin/stores/:id` — Get single store + stock summary
- `PATCH /api/admin/stores/:id` — Update store, template, theme, or active status (enforces `slugLocked`)
- `GET /api/admin/stores/:id/stock` — Get full medicine stock for store editing
- `POST /api/admin/stores/:id/stock` — Bulk replace/upsert weekly medicine stock & update `lastStockUpdatedAt`
- `POST /api/uploads/image` — Upload store/owner/pharmacist image to Cloudinary (`photo` field)
- `GET /api/stores` & `POST /api/stores` — Direct compatibility routes for `ctrl.rxassure.store`

### Public Storefront (`up.rxassure.store`)
- `GET /api/public/stores/:city/:storeSlug` — Returns `{ store, stock }` with strict retail PTR/PTC stripping
- `GET /api/stores/:city/:storeSlug` — Compatibility storefront payload `{ ...store, stock }` with strict retail PTR/PTC stripping
# rxassure-ss
