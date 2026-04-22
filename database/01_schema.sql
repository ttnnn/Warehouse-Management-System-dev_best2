-- 01_schema.sql
-- สร้าง tables, views, functions, triggers, RLS ทั้งหมด
-- รันไฟล์นี้ก่อน แล้วตามด้วย 02_seed.sql และ 03_test.sql (optional)


-- Extensions

CREATE EXTENSION IF NOT EXISTS pgcrypto;


-- Schema

CREATE SCHEMA IF NOT EXISTS storage_location;
SET search_path TO storage_location, public;


-- Cleanup (safe re-run)

DROP VIEW  IF EXISTS warehouse_user_with_role   CASCADE;
DROP VIEW  IF EXISTS v_inventory_balance_detail CASCADE;
DROP VIEW  IF EXISTS v_location_detail          CASCADE;

DROP TABLE IF EXISTS audit_logs                 CASCADE;
DROP TABLE IF EXISTS move_validation_log        CASCADE;
DROP TABLE IF EXISTS master_location_rule       CASCADE;
DROP TABLE IF EXISTS master_validation_rule     CASCADE;
DROP TABLE IF EXISTS inventory_balance          CASCADE;
DROP TABLE IF EXISTS inventory_movement         CASCADE;
DROP TABLE IF EXISTS inventory_po               CASCADE;
DROP TABLE IF EXISTS goods_receipt              CASCADE;
DROP TABLE IF EXISTS master_unit_conversion     CASCADE;
DROP TABLE IF EXISTS master_product_package     CASCADE;
DROP TABLE IF EXISTS master_location_rls        CASCADE;
DROP TABLE IF EXISTS master_location            CASCADE;
DROP TABLE IF EXISTS master_carton_package      CASCADE;
DROP TABLE IF EXISTS master_location_zone       CASCADE;
DROP TABLE IF EXISTS master_location_type       CASCADE;
DROP TABLE IF EXISTS warehouse_user             CASCADE;
DROP TABLE IF EXISTS roles                      CASCADE;


-- 1. roles
-- Role ของ user ในระบบ (admin, supervisor, operator, viewer)

CREATE TABLE Roles (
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


-- 3. warehouse_user
-- User ในระบบ WMS (เชื่อมกับ Supabase Auth ผ่าน user_id)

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


-- 4. audit_logs
-- บันทึก action ที่ sensitive เช่น สร้าง/ลบ rule, เปลี่ยน role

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


-- 5. master_location_type
-- ประเภทของ location เช่น NORMAL, COLD_STORAGE, NARCOTICS

CREATE TABLE Master_Location_Type (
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


-- 6. master_location_zone
-- Zone ของ location เช่น GEN, COLD, NARCO, STAGING

CREATE TABLE Master_Location_Zone (
  id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  location_zone_code VARCHAR(4),
  location_zone_desc TEXT,
  remark             TEXT,
  created_date       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_date       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by         TEXT
);


-- 7. master_carton_package
-- ขนาดกล่อง (Standard / Heavy / Extra-Heavy) และจำนวน carton ต่อชั้น

CREATE TABLE Master_Carton_Package (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  carton_size_code VARCHAR(4),
  carton_size_type VARCHAR(50),
  carton_per_layer INTEGER,
  created_date     TIMESTAMPTZ DEFAULT NOW(),
  updated_date     TIMESTAMPTZ DEFAULT (NOW() AT TIME ZONE 'utc'),
  created_by       TEXT
);


-- 8. master_location
-- Location ในคลังสินค้า เช่น 1101, 2203
-- location_code format: row(1) + column(1) + bin(2)

CREATE TABLE Master_Location (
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
  CONSTRAINT Master_Location_pkey PRIMARY KEY (id),
  CONSTRAINT fk_location_type FOREIGN KEY (location_type_id) REFERENCES storage_location."Master_Location_Type" (id),
  CONSTRAINT fk_location_zone FOREIGN KEY (location_zone_id) REFERENCES storage_location."Master_Location_Zone" (id)
);

-- Indexes for distinct queries (putaway plant/sloc dropdown)
CREATE INDEX idx_master_location_plant_sloc ON Master_Location(plant, sloc)
  WHERE plant IS NOT NULL AND sloc IS NOT NULL;


-- 9. master_location_rls
-- สิทธิ์การเข้าถึง location ของแต่ละ user (แยกตาม zone)

CREATE TABLE Master_Location_RLS (
  id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            VARCHAR     NOT NULL REFERENCES warehouse_user(user_id) ON DELETE CASCADE,
  plant              VARCHAR(4),
  sloc               VARCHAR(4),
  location_zone_code VARCHAR     REFERENCES master_location_zone(location_zone_code),
  can_putaway        BOOLEAN     NOT NULL DEFAULT FALSE,
  can_pick           BOOLEAN     NOT NULL DEFAULT FALSE,
  can_transfer       BOOLEAN     NOT NULL DEFAULT FALSE,
  created_date       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_date       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by         TEXT
);


-- 10. master_product_package
-- Mapping material กับขนาดกล่อง (FK ไป master_carton_packaging)

CREATE TABLE Master_Product_Package (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  material_code    VARCHAR,
  carton_size_code VARCHAR(4)
);


-- 11. master_unit_conversion
-- หน่วยแปลง SAP (alt unit <-> base unit)

CREATE TABLE Master_Unit_Conversion (
  material_code VARCHAR       NOT NULL,
  alt_unit      VARCHAR(10)   NOT NULL,
  numerator     NUMERIC(15,3) NOT NULL,
  denominator   NUMERIC(15,3) NOT NULL,
  base_unit     VARCHAR(10)   NOT NULL,
  PRIMARY KEY (material_code, alt_unit)
);


-- 12. goods_receipt
-- เอกสารรับสินค้า (SAP MIGO / MKPF)

CREATE TABLE Goods_Receipt (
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


-- 12b. goods_receipt_input
-- บันทึกข้อมูลเพิ่มจาก MIGO (ทดแทนสมุดคลัง)

CREATE TABLE Goods_Receipt_Input (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  material_doc  VARCHAR,
  posting_date  DATE,
  year          VARCHAR,
  cleaned       BOOLEAN,
  received_time TIME,
  created_date  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_date  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by    TEXT
);


-- 13. inventory_po
-- Purchase Order จาก SAP (EKKO / EKPO / EKBE)

CREATE TABLE Inventory_PO (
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
  inv_date          DATE,
  delivery_date     DATE        DEFAULT CURRENT_DATE
);


-- 14. inventory_movement
-- Log การเคลื่อนย้ายสินค้า (immutable — ห้าม UPDATE / DELETE)

CREATE TABLE Inventory_Movement (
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


-- 15. inventory_balance
-- ยอดสินค้าปัจจุบันในแต่ละ location (UPSERT ทุกครั้งที่มี movement)

CREATE TABLE Inventory_Balance (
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


-- 16. master_validation_rule
-- Rule ที่ใช้ตรวจสอบก่อน movement เช่น DRUG_TYPE, CAPACITY

CREATE TABLE Master_Validation_Rule (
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


-- 17. master_location_rule
-- กำหนดว่า location ไหนใช้ rule อะไร ด้วย severity อะไร

CREATE TABLE Master_Location_Rule (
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


-- 18. move_validation_log
-- Log ผลการตรวจ rule ทุกครั้งที่มี movement

CREATE TABLE Move_Validation_Log (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  movement_id   UUID        REFERENCES Inventory_Movement(id) ON DELETE CASCADE,
  rule_code     VARCHAR     NOT NULL REFERENCES Master_Validation_Rule(rule_code),
  location_code VARCHAR     NOT NULL,
  result        VARCHAR(5)  NOT NULL CHECK (result IN ('PASS', 'FAIL')),
  severity      VARCHAR(5)  NOT NULL CHECK (severity IN ('BLOCK', 'WARN')),
  fail_reason   TEXT,
  params_used   JSONB,
  checked_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  checked_by    TEXT
);


-- Views

-- v_location_detail: location พร้อม type desc, zone desc และยอดสินค้ารวม
CREATE OR REPLACE VIEW v_location_detail AS
SELECT
  l.*,
  lt.location_type_desc,
  lz.location_zone_desc,
  COALESCE(bal.total_qty_carton, 0) AS total_qty_carton,
  COALESCE(bal.material_count,   0) AS material_count
FROM Master_Location l
LEFT JOIN Master_Location_Type lt ON lt.id = l.location_type_id
LEFT JOIN Master_Location_Zone lz ON lz.id = l.location_zone_id
LEFT JOIN (
  SELECT
    location_code,
    SUM(qty_carton)               AS total_qty_carton,
    COUNT(DISTINCT material_code) AS material_count
  FROM Inventory_Balance
  GROUP BY location_code
) bal ON bal.location_code = l.location_code;

-- v_inventory_balance_detail: ยอดสินค้า + ข้อมูลกล่องและ location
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
FROM Inventory_Balance b
LEFT JOIN Master_Location          l  ON l.location_code     = b.location_code
LEFT JOIN Master_Location_Zone     lz ON lz.id               = l.location_zone_id
LEFT JOIN Master_Product_Package   pp ON pp.material_code    = b.material_code
LEFT JOIN Master_Carton_Package    cp ON cp.carton_size_code = pp.carton_size_code;

-- warehouse_user_with_role: user พร้อม permission จาก role
CREATE OR REPLACE VIEW Warehouse_User_With_Role AS
SELECT
  wu.*,
  r.role_name,
  r.can_putaway,
  r.can_pick,
  r.can_transfer,
  r.can_admin,
  r.can_manage_users
FROM Warehouse_User wu
LEFT JOIN Roles r ON r.role_code = wu.role_code;


-- Functions

CREATE OR REPLACE FUNCTION set_updated_date()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_date = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION encrypt_text(plain_text TEXT, encryption_key TEXT)
RETURNS BYTEA AS $$
  SELECT pgp_sym_encrypt(plain_text, encryption_key, 'compress-algo=1, cipher-algo=aes256');
$$ LANGUAGE sql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION decrypt_text(encrypted_data BYTEA, encryption_key TEXT)
RETURNS TEXT AS $$
  SELECT pgp_sym_decrypt(encrypted_data, encryption_key);
$$ LANGUAGE sql SECURITY DEFINER;


-- Triggers (auto-update updated_date)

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


-- ── Row Level Security ────────────────────────────────────────────────────
-- หลักการ:
--   anon  → อ่านได้แค่ Master data (type, zone, validation rule) เท่านั้น
--   authenticated → อ่าน/เขียน operational tables ได้ทั้งหมด
--   Inventory_Movement → INSERT only (immutable log — ห้าม UPDATE/DELETE)
--   Warehouse_User → ดูได้แค่ row ของตัวเอง, admin ดูได้ทั้งหมด
--   audit_logs → INSERT ได้ทุก authed, อ่านได้แค่ admin

-- ── 1. Master lookup tables (anon อ่านได้ — ไม่มีข้อมูล sensitive) ─────────
DO $$ DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'Roles', 'Master_Location_Type', 'Master_Location_Zone',
    'Master_Carton_Package', 'Master_Unit_Conversion',
    'Master_Validation_Rule'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "public read %I"   ON %I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS "authed write %I"  ON %I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS "authed_read %I"   ON %I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS "authed_write %I"  ON %I', t, t);
    -- anon อ่านได้ แต่เขียนไม่ได้
    EXECUTE format('CREATE POLICY "public_read_%I" ON %I FOR SELECT USING (true)', t, t);
    -- authenticated เขียนได้
    EXECUTE format('CREATE POLICY "authed_write_%I" ON %I FOR INSERT UPDATE DELETE TO authenticated USING (true) WITH CHECK (true)', t, t);
  END LOOP;
END $$;

-- ── 2. Operational tables (authenticated เท่านั้น) ────────────────────────
DO $$ DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'Master_Location', 'Master_Location_RLS', 'Master_Product_Package',
    'Goods_Receipt', 'Inventory_PO', 'Inventory_Balance',
    'Master_Location_Rule', 'Move_Validation_Log'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "public read %I"   ON %I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS "authed write %I"  ON %I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS "authed_read_%I"   ON %I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS "authed_write_%I"  ON %I', t, t);
    -- anon อ่าน/เขียนไม่ได้
    EXECUTE format('CREATE POLICY "authed_read_%I"  ON %I FOR SELECT TO authenticated USING (true)', t, t);
    EXECUTE format('CREATE POLICY "authed_write_%I" ON %I FOR INSERT UPDATE DELETE TO authenticated USING (true) WITH CHECK (true)', t, t);
  END LOOP;
END $$;

-- ── 3. Inventory_Movement — immutable log (INSERT only) ──────────────────
ALTER TABLE Inventory_Movement ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public read Inventory_Movement"  ON Inventory_Movement;
DROP POLICY IF EXISTS "authed write Inventory_Movement" ON Inventory_Movement;
DROP POLICY IF EXISTS "authed_read_Inventory_Movement"  ON Inventory_Movement;
DROP POLICY IF EXISTS "authed_insert_Inventory_Movement" ON Inventory_Movement;
CREATE POLICY "authed_read_Inventory_Movement"
  ON Inventory_Movement FOR SELECT TO authenticated USING (true);
CREATE POLICY "authed_insert_Inventory_Movement"
  ON Inventory_Movement FOR INSERT TO authenticated WITH CHECK (true);
-- ไม่มี UPDATE/DELETE policy = ทุก role ทำไม่ได้

-- ── 4. Warehouse_User — ดูแค่ row ตัวเอง, admin ดูทั้งหมด ─────────────────
ALTER TABLE Warehouse_User ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public read Warehouse_User"  ON Warehouse_User;
DROP POLICY IF EXISTS "authed write Warehouse_User" ON Warehouse_User;
DROP POLICY IF EXISTS "self_read_warehouse_user"    ON Warehouse_User;
DROP POLICY IF EXISTS "admin_read_warehouse_user"   ON Warehouse_User;
DROP POLICY IF EXISTS "admin_write_warehouse_user"  ON Warehouse_User;
-- ดูของตัวเอง
CREATE POLICY "self_read_warehouse_user" ON Warehouse_User
  FOR SELECT TO authenticated
  USING (user_id = auth.uid()::text);
-- admin ดูทั้งหมด
CREATE POLICY "admin_read_warehouse_user" ON Warehouse_User
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM Warehouse_User wu
      JOIN Roles r ON r.role_code = wu.role_code
      WHERE wu.user_id = auth.uid()::text AND r.can_admin = TRUE
    )
  );
-- admin เขียนได้
CREATE POLICY "admin_write_warehouse_user" ON Warehouse_User
  FOR INSERT UPDATE DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM Warehouse_User wu
      JOIN Roles r ON r.role_code = wu.role_code
      WHERE wu.user_id = auth.uid()::text AND r.can_admin = TRUE
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM Warehouse_User wu
      JOIN Roles r ON r.role_code = wu.role_code
      WHERE wu.user_id = auth.uid()::text AND r.can_admin = TRUE
    )
  );

-- ── 5. audit_logs — INSERT ทุก authed, อ่านแค่ admin ────────────────────
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin_read_audit"   ON audit_logs;
DROP POLICY IF EXISTS "authed_insert_audit" ON audit_logs;
CREATE POLICY "authed_insert_audit" ON audit_logs
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "admin_read_audit" ON audit_logs
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM Warehouse_User wu
      JOIN Roles r ON r.role_code = wu.role_code
      WHERE wu.user_id = auth.uid()::text AND r.can_admin = TRUE
    )
  );


-- ── Grant schema permissions ──────────────────────────────────────────────
-- anon ได้แค่ USAGE + SELECT บน master lookup tables เท่านั้น (ไม่ได้ทั้ง schema)
GRANT USAGE ON SCHEMA storage_location TO anon, authenticated, service_role;
GRANT SELECT ON storage_location.Roles                   TO anon;
GRANT SELECT ON storage_location.Master_Location_Type    TO anon;
GRANT SELECT ON storage_location.Master_Location_Zone    TO anon;
GRANT SELECT ON storage_location.Master_Carton_Package   TO anon;
GRANT SELECT ON storage_location.Master_Unit_Conversion  TO anon;
GRANT SELECT ON storage_location.Master_Validation_Rule  TO anon;
-- authenticated ได้ทั้งหมด
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA storage_location TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA storage_location
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
