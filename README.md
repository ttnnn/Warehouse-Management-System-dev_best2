# WMS — Warehouse Management System

Production-ready WMS built with **Next.js 14 + Supabase** with a dynamic validation rule engine.

---

## Features

- **Locations** — manage warehouse locations with type, zone, plant/sloc
- **Receiving** — record Goods Receipt (MIGO) + track SAP POs
- **Inventory Movement** — PUT / Transfer with real-time validation preview
- **Inventory Balance** — current stock per location / material / batch
- **Validation Rule Engine** — dynamic rules per location (DRUG_TYPE, CAPACITY, BATCH_SEPARATE, SHELF_LIFE_MIN, SINGLE_MATERIAL)
- **Validation Logs** — full audit trail of every rule check
- **Admin** — view and extend the rule registry

---

## Quick Start

### 1. Run the SQL Schema

Go to **Supabase → SQL Editor** and run the schema file:
```
supabase/schema.sql
```

Then run the migration for validation columns:
```sql
ALTER TABLE inventory_movement
  ADD COLUMN IF NOT EXISTS validation_status VARCHAR(10) DEFAULT 'PENDING'
    CHECK (validation_status IN ('PASS','WARN','BLOCK','PENDING')),
  ADD COLUMN IF NOT EXISTS reject_reason TEXT,
  ADD COLUMN IF NOT EXISTS approved_by TEXT;

ALTER TABLE master_location_rule
  ADD COLUMN IF NOT EXISTS priority INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS apply_on VARCHAR NOT NULL DEFAULT 'ALL'
    CHECK (apply_on IN ('PUT','PICK','ALL'));

CREATE TABLE IF NOT EXISTS move_validation_log (
  id            UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  movement_id   UUID        REFERENCES inventory_movement(id) ON DELETE CASCADE,
  rule_code     VARCHAR     NOT NULL REFERENCES master_validation_rule(rule_code),
  location_code VARCHAR     NOT NULL,
  result        VARCHAR(5)  NOT NULL CHECK (result IN ('PASS','FAIL')),
  severity      VARCHAR(5)  NOT NULL CHECK (severity IN ('BLOCK','WARN')),
  fail_reason   TEXT,
  params_used   JSONB,
  checked_at    TIMESTAMPTZ DEFAULT NOW(),
  checked_by    TEXT
);

ALTER TABLE move_validation_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read move_validation_log" ON move_validation_log FOR SELECT USING (true);
CREATE POLICY "authed write move_validation_log" ON move_validation_log FOR ALL USING (auth.role() = 'authenticated');
```

### 2. Environment Variables

```bash
cp .env.local.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
```

### 3. Install & Run

```bash
npm install
npm run dev
```

---

## Project Structure

```
src/
├── types/index.ts              ← TypeScript types for all DB tables
├── lib/
│   ├── supabase.ts             ← Supabase client
│   ├── api.ts                  ← All DB operations
│   └── utils.ts                ← Helpers, color maps
├── validators/
│   └── moveValidator.ts        ← Rule Engine (add new rules here)
├── hooks/
│   └── useWMS.ts               ← React Query hooks
├── components/
│   ├── layout/                 ← Sidebar, AppLayout, Providers
│   └── ui/                     ← Shared UI components
└── app/
    ├── dashboard/              ← Overview
    ├── locations/              ← Location list + [code] detail
    ├── receiving/              ← MIGO + PO tracking
    ├── movement/               ← Create movement with validation preview
    ├── inventory/              ← Stock balance
    ├── validation/             ← Validation log audit trail
    └── admin/                  ← Rule registry
```

---

## Adding a New Validation Rule

**Step 1** — Register in DB:
```sql
INSERT INTO master_validation_rule (rule_code, rule_name, description, params_schema)
VALUES ('TEMP_CONTROL', 'Temperature Control', 'ห้องควบคุมอุณหภูมิ', '{"max_temp": {"type": "number"}}');
```

**Step 2** — Add validator in `src/validators/moveValidator.ts`:
```typescript
TEMP_CONTROL: async (ctx, params) => {
  // your logic
  return { pass: true };
},
```

**Step 3** — Assign to location via UI: Locations → [code] → Rules tab

---

## Tech Stack

| Layer | Tech |
|---|---|
| Framework | Next.js 14 App Router |
| Database | Supabase (PostgreSQL) |
| Styling | Tailwind CSS |
| Data Fetching | TanStack Query v5 |
| Validation | Custom Rule Engine |
| Icons | lucide-react |
