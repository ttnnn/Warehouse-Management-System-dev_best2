-- 05_fix_uuid_only.sql
-- Fix: Replace uuid_generate_v4() with gen_random_uuid() in DEFAULT clauses
-- This preserves all data while fixing the UUID function issue

SET search_path TO storage_location, public;

-- ✅ Step 1: Recreate tables with new UUID defaults
-- (PostgreSQL doesn't have ALTER COLUMN DEFAULT easily for generated UUIDs)
-- So we need to drop and recreate with correct defaults

-- BACKUP all data first (skip if table doesn't exist yet)
DO $backup$
DECLARE
  tbl_pairs TEXT[][] := ARRAY[
    ARRAY['backup_roles',                  'roles'],
    ARRAY['backup_warehouse_user',         'warehouse_user'],
    ARRAY['backup_audit_logs',             'audit_logs'],
    ARRAY['backup_master_location_type',   '"Master_Location_Type"'],
    ARRAY['backup_master_location_zone',   '"Master_Location_Zone"'],
    ARRAY['backup_master_carton_package',  '"Master_Carton_Package"'],
    ARRAY['backup_master_location',        '"Master_Location"'],
    ARRAY['backup_master_location_rls',    '"Master_Location_RLS"'],
    ARRAY['backup_master_product_package', '"Master_Product_Package"'],
    ARRAY['backup_goods_receipt',          '"Goods_Receipt"'],
    ARRAY['backup_inventory_po',           '"Inventory_PO"'],
    ARRAY['backup_inventory_movement',     '"Inventory_Movement"'],
    ARRAY['backup_inventory_balance',      '"Inventory_Balance"'],
    ARRAY['backup_master_validation_rule', '"Master_Validation_Rule"'],
    ARRAY['backup_master_location_rule',   '"Master_Location_Rule"'],
    ARRAY['backup_move_validation_log',    '"Move_Validation_Log"']
  ];
  pair TEXT[];
  bare_name TEXT;
BEGIN
  FOREACH pair SLICE 1 IN ARRAY tbl_pairs LOOP
    -- strip quotes to get the bare table name for pg_tables lookup
    bare_name := lower(replace(replace(pair[2], '"', ''), '''', ''));
    IF EXISTS (
      SELECT 1 FROM pg_tables
      WHERE schemaname = 'storage_location' AND lower(tablename) = bare_name
    ) THEN
      EXECUTE format('CREATE TEMP TABLE %I AS SELECT * FROM %s', pair[1], pair[2]);
    ELSE
      EXECUTE format('CREATE TEMP TABLE %I (dummy INT)', pair[1]);
    END IF;
  END LOOP;
END $backup$;

-- Drop dependent views first
DROP VIEW IF EXISTS warehouse_user_with_role CASCADE;
DROP VIEW IF EXISTS v_inventory_balance_detail CASCADE;
DROP VIEW IF EXISTS v_location_detail CASCADE;

-- Drop triggers on old tables
DO $$ DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'Master_Location_Type', 'Master_Location_Zone', 'Master_Location',
    'Master_Location_RLS',  'Master_Carton_Package',
    'Master_Validation_Rule', 'Master_Location_Rule',
    'Inventory_Movement',   'Inventory_Balance'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_updated_date ON %I', t);
  END LOOP;
END $$;

-- Drop old tables
DROP TABLE IF EXISTS roles CASCADE;
DROP TABLE IF EXISTS warehouse_user CASCADE;
DROP TABLE IF EXISTS audit_logs CASCADE;
DROP TABLE IF EXISTS "Master_Location_Type" CASCADE;
DROP TABLE IF EXISTS "Master_Location_Zone" CASCADE;
DROP TABLE IF EXISTS "Master_Carton_Package" CASCADE;
DROP TABLE IF EXISTS "Master_Location" CASCADE;
DROP TABLE IF EXISTS "Master_Location_RLS" CASCADE;
DROP TABLE IF EXISTS "Master_Product_Package" CASCADE;
DROP TABLE IF EXISTS "Goods_Receipt" CASCADE;
DROP TABLE IF EXISTS "Inventory_PO" CASCADE;
DROP TABLE IF EXISTS "Inventory_Movement" CASCADE;
DROP TABLE IF EXISTS "Inventory_Balance" CASCADE;
DROP TABLE IF EXISTS "Master_Validation_Rule" CASCADE;
DROP TABLE IF EXISTS "Master_Location_Rule" CASCADE;
DROP TABLE IF EXISTS "Move_Validation_Log" CASCADE;

-- ✅ Step 2: Recreate all tables with correct UUID defaults (gen_random_uuid)

CREATE TABLE roles (
  role_code        TEXT        PRIMARY KEY,
  role_name        TEXT        NOT NULL,
  description      TEXT,
  can_putaway      BOOLEAN     NOT NULL DEFAULT TRUE,
  can_pick         BOOLEAN     NOT NULL DEFAULT TRUE,
  can_transfer     BOOLEAN     NOT NULL DEFAULT TRUE,
  can_admin        BOOLEAN     NOT NULL DEFAULT FALSE,
  can_manage_users BOOLEAN     NOT NULL DEFAULT FALSE,
  created_date     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE Warehouse_User (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      VARCHAR     NOT NULL UNIQUE,
  user_name    TEXT,
  email        TEXT UNIQUE,
  is_active    BOOLEAN     NOT NULL DEFAULT TRUE,
  role_code    TEXT        REFERENCES roles(role_code) DEFAULT 'operator',
  created_date TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_warehouse_user_role ON warehouse_user(role_code);

CREATE TABLE audit_logs (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID,
  user_email  TEXT,
  action      TEXT        NOT NULL,
  resource    TEXT,
  resource_id TEXT,
  payload     JSONB,
  ip_address  INET,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_logs_user    ON audit_logs(user_email);
CREATE INDEX idx_audit_logs_created ON audit_logs(created_at DESC);

CREATE TABLE "Master_Location_Type" (
  id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  location_type_code VARCHAR(4),
  location_type_desc TEXT,
  plant              VARCHAR(4),
  sloc               VARCHAR(4),
  remark             TEXT,
  created_date       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_date       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by         TEXT
);

CREATE TABLE "Master_Location_Zone" (
  id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  location_zone_code VARCHAR(4)  UNIQUE,
  location_zone_desc TEXT,
  remark             TEXT,
  created_date       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_date       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by         TEXT
);

CREATE TABLE "Master_Carton_Package" (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  carton_size_code VARCHAR(4),
  carton_size_type VARCHAR(50),
  carton_per_layer INTEGER,
  created_date     TIMESTAMPTZ DEFAULT NOW(),
  updated_date     TIMESTAMPTZ DEFAULT (NOW() AT TIME ZONE 'utc'),
  created_by       TEXT
);

CREATE TABLE "Master_Location" (
  id                   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  location_code        VARCHAR(4)  NOT NULL UNIQUE,
  location_type_id     UUID,
  location_zone_id     UUID,
  plant                VARCHAR(4),
  sloc                 VARCHAR(4),
  row_no               VARCHAR(2),
  column_no            VARCHAR(2),
  bin_no               VARCHAR(2),
  stack_layer          INTEGER,
  material_code_policy VARCHAR,
  status               TEXT,
  created_date         TIMESTAMPTZ DEFAULT NOW(),
  updated_date         TIMESTAMPTZ DEFAULT NOW(),
  created_by           TEXT,
  CONSTRAINT fk_location_type FOREIGN KEY (location_type_id) REFERENCES storage_location."Master_Location_Type" (id),
  CONSTRAINT fk_location_zone FOREIGN KEY (location_zone_id) REFERENCES storage_location."Master_Location_Zone" (id)
);
CREATE INDEX idx_master_location_plant_sloc ON "Master_Location"(plant, sloc) WHERE plant IS NOT NULL AND sloc IS NOT NULL;

CREATE TABLE "Master_Location_RLS" (
  id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            VARCHAR     NOT NULL REFERENCES warehouse_user(user_id) ON DELETE CASCADE,
  plant              VARCHAR(4),
  sloc               VARCHAR(4),
  location_zone_code VARCHAR     REFERENCES "Master_Location_Zone"(location_zone_code),
  can_putaway        BOOLEAN     NOT NULL DEFAULT FALSE,
  can_pick           BOOLEAN     NOT NULL DEFAULT FALSE,
  can_transfer       BOOLEAN     NOT NULL DEFAULT FALSE,
  created_date       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_date       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by         TEXT
);

CREATE TABLE "Master_Product_Package" (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  material_code    VARCHAR,
  carton_size_code VARCHAR(4)
);

CREATE TABLE "Goods_Receipt" (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  material_doc      VARCHAR,
  year              VARCHAR,
  year_material_doc VARCHAR,
  posting_date      DATE,
  posting_time      TIME,
  do_no             VARCHAR,
  po_no             VARCHAR,
  invoice_no        VARCHAR,
  supplier_name     VARCHAR,
  material_code     VARCHAR,
  material_desc     VARCHAR,
  batch_no          VARCHAR,
  shelf_life        DATE,
  qty_unit          NUMERIC,
  base_unit         VARCHAR(3),
  plant             VARCHAR,
  sloc              VARCHAR,
  temperature       NUMERIC,
  created_by        VARCHAR,
  cleaned           BOOLEAN,
  received_time     TIMESTAMPTZ
);

CREATE TABLE "Inventory_PO" (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  po_date           DATE,
  po_no             VARCHAR(10),
  po_group          VARCHAR(3),
  supplier_name     VARCHAR(255),
  item_no           VARCHAR(5),
  material_code     VARCHAR(40),
  material_desc     VARCHAR(255),
  brand             VARCHAR(100),
  packsize          VARCHAR(50),
  fda_category_code VARCHAR(50),
  fda_category_desc VARCHAR(255),
  qty_unit          NUMERIC,
  base_unit         VARCHAR(10),
  batch_no          VARCHAR(20),
  material_doc      VARCHAR(20),
  gr_date           DATE,
  invoice_no        VARCHAR(20),
  inv_date          DATE
);

CREATE TABLE "Inventory_Movement" (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  material_code VARCHAR,
  batch_no      VARCHAR,
  location_from TEXT,
  location_to   TEXT,
  qty_carton    INTEGER,
  base_unit     VARCHAR(3),
  partial       BOOLEAN,
  qty_partial   INTEGER,
  partial_unit  VARCHAR(3),
  movement_type VARCHAR,
  status        BOOLEAN,
  created_date  TIMESTAMPTZ DEFAULT NOW(),
  updated_date  TIMESTAMPTZ DEFAULT NOW(),
  created_by    TEXT
);

CREATE TABLE "Inventory_Balance" (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  location_code VARCHAR(4),
  material_code VARCHAR,
  batch_no      VARCHAR,
  qty_carton    INTEGER,
  base_unit     VARCHAR(3),
  partial       BOOLEAN,
  qty_partial   INTEGER,
  partial_unit  VARCHAR(3),
  created_date  TIMESTAMPTZ DEFAULT NOW(),
  updated_date  TIMESTAMPTZ DEFAULT NOW(),
  created_by    TEXT
);

CREATE TABLE "Master_Validation_Rule" (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_code     VARCHAR     NOT NULL UNIQUE,
  rule_name     TEXT        NOT NULL,
  description   TEXT,
  params_schema JSONB,
  is_active     BOOLEAN     NOT NULL DEFAULT TRUE,
  created_date  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_date  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by    TEXT
);

CREATE TABLE "Master_Location_Rule" (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  location_code VARCHAR     NOT NULL,
  rule_code     VARCHAR     NOT NULL,
  severity      VARCHAR(5)  NOT NULL DEFAULT 'BLOCK' CHECK (severity IN ('BLOCK', 'WARN')),
  params        JSONB,
  priority      INTEGER     NOT NULL DEFAULT 1,
  apply_on      VARCHAR(4)  NOT NULL DEFAULT 'ALL' CHECK (apply_on IN ('PUT', 'PICK', 'ALL')),
  is_active     BOOLEAN     NOT NULL DEFAULT TRUE,
  created_date  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_date  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by    TEXT,
  CONSTRAINT fk_location_code FOREIGN KEY (location_code) REFERENCES storage_location."Master_Location"(location_code) ON DELETE CASCADE,
  CONSTRAINT fk_rule_code FOREIGN KEY (rule_code) REFERENCES storage_location."Master_Validation_Rule"(rule_code) ON DELETE CASCADE,
  UNIQUE (location_code, rule_code)
);

CREATE TABLE "Move_Validation_Log" (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  movement_id   UUID        REFERENCES "Inventory_Movement"(id) ON DELETE CASCADE,
  rule_code     VARCHAR     NOT NULL REFERENCES "Master_Validation_Rule"(rule_code),
  location_code VARCHAR     NOT NULL,
  result        VARCHAR(5)  NOT NULL CHECK (result IN ('PASS', 'FAIL')),
  severity      VARCHAR(5)  NOT NULL CHECK (severity IN ('BLOCK', 'WARN')),
  fail_reason   TEXT,
  params_used   JSONB,
  checked_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  checked_by    TEXT
);

-- ✅ Step 3: Restore data from backups (skip dummy tables created for missing tables)
DO $restore$
DECLARE
  restore_pairs TEXT[][] := ARRAY[
    ARRAY['backup_roles',                  'roles'],
    ARRAY['backup_warehouse_user',         'warehouse_user'],
    ARRAY['backup_audit_logs',             'audit_logs'],
    ARRAY['backup_master_location_type',   '"Master_Location_Type"'],
    ARRAY['backup_master_location_zone',   '"Master_Location_Zone"'],
    ARRAY['backup_master_carton_package',  '"Master_Carton_Package"'],
    ARRAY['backup_master_location',        '"Master_Location"'],
    ARRAY['backup_master_location_rls',    '"Master_Location_RLS"'],
    ARRAY['backup_master_product_package', '"Master_Product_Package"'],
    ARRAY['backup_goods_receipt',          '"Goods_Receipt"'],
    ARRAY['backup_inventory_po',           '"Inventory_PO"'],
    ARRAY['backup_inventory_movement',     '"Inventory_Movement"'],
    ARRAY['backup_inventory_balance',      '"Inventory_Balance"'],
    ARRAY['backup_master_validation_rule', '"Master_Validation_Rule"'],
    ARRAY['backup_master_location_rule',   '"Master_Location_Rule"'],
    ARRAY['backup_move_validation_log',    '"Move_Validation_Log"']
  ];
  pair TEXT[];
BEGIN
  FOREACH pair SLICE 1 IN ARRAY restore_pairs LOOP
    -- Only restore if the backup table has real data (not a dummy placeholder)
    IF EXISTS (
      SELECT 1 FROM pg_attribute a
      JOIN pg_class c ON c.oid = a.attrelid
      WHERE c.relname = pair[1]
        AND c.relkind = 'r'
        AND a.attname = 'dummy'
        AND a.attnum > 0
    ) THEN
      -- This was a placeholder (table didn't exist before), skip
      CONTINUE;
    END IF;
    EXECUTE format('INSERT INTO %s SELECT * FROM %I ON CONFLICT DO NOTHING', pair[2], pair[1]);
  END LOOP;
END $restore$;

-- ✅ Step 4: Recreate trigger function + triggers
CREATE OR REPLACE FUNCTION set_updated_date()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_date := NOW();
  RETURN NEW;
END;
$$;

DO $$ DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'Master_Location_Type', 'Master_Location_Zone', 'Master_Location',
    'Master_Location_RLS',  'Master_Carton_Package',
    'Master_Validation_Rule', 'Master_Location_Rule',
    'Inventory_Movement',   'Inventory_Balance'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_updated_date ON %I', t);
    EXECUTE format('CREATE TRIGGER trg_updated_date BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_date()', t);
  END LOOP;
END $$;

-- ✅ Step 5: Recreate views
CREATE OR REPLACE VIEW v_location_detail AS
SELECT
  l.*,
  lt.location_type_desc,
  lz.location_zone_desc,
  COALESCE(bal.total_qty_carton, 0) AS total_qty_carton,
  COALESCE(bal.material_count,   0) AS material_count
FROM "Master_Location" l
LEFT JOIN "Master_Location_Type" lt ON lt.id = l.location_type_id
LEFT JOIN "Master_Location_Zone" lz ON lz.id = l.location_zone_id
LEFT JOIN (
  SELECT
    location_code,
    SUM(qty_carton)               AS total_qty_carton,
    COUNT(DISTINCT material_code) AS material_count
  FROM "Inventory_Balance"
  GROUP BY location_code
) bal ON bal.location_code = l.location_code;

CREATE OR REPLACE VIEW v_inventory_balance_detail AS
SELECT
  b.*,
  lz.location_zone_code,
  l.plant,
  l.sloc,
  pp.carton_size_code,
  cp.carton_size_type,
  cp.carton_per_layer,
  CAST(NULL AS NUMERIC) AS qty_total_units
FROM "Inventory_Balance" b
LEFT JOIN "Master_Location"          l  ON l.location_code     = b.location_code
LEFT JOIN "Master_Location_Zone"     lz ON lz.id               = l.location_zone_id
LEFT JOIN "Master_Product_Package"   pp ON pp.material_code    = b.material_code
LEFT JOIN "Master_Carton_Package"    cp ON cp.carton_size_code = pp.carton_size_code;

CREATE OR REPLACE VIEW warehouse_user_with_role AS
SELECT
  wu.*,
  r.role_name,
  r.can_putaway,
  r.can_pick,
  r.can_transfer,
  r.can_admin,
  r.can_manage_users
FROM warehouse_user wu
LEFT JOIN roles r ON r.role_code = wu.role_code;

-- ✅ Verify data restored
SELECT 
  (SELECT COUNT(*) FROM "Master_Location") AS master_location_count,
  (SELECT COUNT(*) FROM "Inventory_Balance") AS inventory_balance_count,
  (SELECT COUNT(*) FROM "Master_Validation_Rule") AS master_validation_rule_count;
