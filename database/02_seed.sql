-- 02_seed.sql
-- Master data ที่ระบบต้องมีก่อนใช้งาน
-- รัน 01_schema.sql ก่อน แล้วจึงรันไฟล์นี้

SET search_path TO storage_location, public;

-- Roles

INSERT INTO roles (role_code, role_name, description, can_putaway, can_pick, can_transfer, can_admin, can_manage_users)
VALUES
  ('admin',      'Administrator', 'เข้าถึงทุกฟีเจอร์ รวมถึง config ระบบ',    TRUE,  TRUE,  TRUE,  TRUE,  TRUE),
  ('supervisor', 'Supervisor',    'ดูข้อมูลได้ทั้งหมด อนุมัติ movement ได้',  TRUE,  TRUE,  TRUE,  FALSE, FALSE),
  ('operator',   'Operator',      'ทำ Putaway / Picking / Transfer ได้',       TRUE,  TRUE,  TRUE,  FALSE, FALSE),
  ('viewer',     'Viewer',        'ดูข้อมูลได้อย่างเดียว ไม่สามารถแก้ไขได้', FALSE, FALSE, FALSE, FALSE, FALSE)
ON CONFLICT (role_code) DO NOTHING;


-- Location Types (ใช้ T-code ตามมาตรฐาน SAP)

INSERT INTO master_location_type (location_type_code, location_type_desc) VALUES
  ('T000', 'ยาอันตราย'),
  ('T001', 'ยาสามัญ'),
  ('T002', 'วัตถุออกฤทธิ์จิตประสาท'),
  ('T003', 'ยาควบคุมพิเศษ'),
  ('T004', 'ผลิตภัณฑ์เสริมอาหาร'),
  ('T005', 'เครื่องมือแพทย์(F)'),
  ('T006', 'พื้นที่สำรองเก็บ'),
  ('T007', 'คลังจ่าย'),
  ('T008', 'พื้นที่ไม่ควบคุมอุณหภูมิ'),
  ('T100', 'WH รอทำลาย'),
  ('T101', 'WH In Transit'),
  ('T102', 'WH เรียกคืน'),
  ('T103', 'MKT Store'),
  ('T104', 'WH คืนพร้อมขาย'),
  ('T105', 'WH รอตรวจสอบ'),
  ('T106', 'Booth Store'),
  ('T107', 'HR Store'),
  ('T108', 'WH พร้อมขาย'),
  ('T109', 'WH เสนอราคา'),
  ('T110', 'WH สินค้าพิเศษ'),
  ('T111', 'WH สินค้าจอง'),
  ('T112', 'WH รับคืน Return'),
  ('T300', 'บรรจุภัณฑ์'),
  ('T301', 'เภสัชเคมีภัณฑ์'),
  ('T302', 'ลังเปล่า'),
  ('T303', 'เอกสาร')
ON CONFLICT (location_type_code) DO NOTHING;


-- Location Zones (ใช้ Z-code ตามมาตรฐาน SAP)

INSERT INTO master_location_zone (location_zone_code, location_zone_desc, remark) VALUES
  ('Z001', 'โซนจัดเก็บยาหนัก',             'General heavy drug storage'),
  ('Z002', 'โซนหน่วยจัด',                  'Dispensing / คลังจ่าย'),
  ('Z003', 'โซนพื้นที่สำรองเก็บ',           'Reserve / overflow storage'),
  ('Z004', 'โซนพื้นที่ไม่ควบคุมอุณหภูมิ',  'Uncontrolled temperature area'),
  ('Z005', 'โซนบรรจุภัณฑ์',               'Packaging materials'),
  ('Z006', 'โซนเภสัชเคมีภัณฑ์',            'Pharmaceutical chemicals'),
  ('Z008', 'โซนจัดเก็บ',                   'General storage zone')
ON CONFLICT (location_zone_code) DO NOTHING;


-- Carton Packaging

INSERT INTO master_carton_packaging (carton_size_code, carton_size_type, carton_per_layer) VALUES
  ('STD', 'Standard',    6),
  ('HVY', 'Heavy',       4),
  ('XHV', 'Extra-Heavy', 2)
ON CONFLICT (carton_size_code) DO NOTHING;


-- Master Location (Sample Data for testing putaway)

INSERT INTO master_location (location_code, location_type_id, location_zone_id, plant, sloc, row_no, column_no, bin_no, stack_layer, status)
SELECT
  gen_random_uuid()::text as location_code,
  lt.id as location_type_id,
  lz.id as location_zone_id,
  plant.code as plant,
  sloc.code as sloc,
  (random() * 9 + 1)::int::text as row_no,
  (random() * 9 + 1)::int::text as column_no,
  (random() * 9 + 1)::int::text as bin_no,
  (ARRAY[2, 3, 4, 5][random() * 4 + 1])::int as stack_layer,
  'ACTIVE' as status
FROM
  (VALUES ('3100'), ('3101'), ('3102')) as plant(code)
  CROSS JOIN (VALUES ('W100'), ('W101'), ('W102'), ('W103')) as sloc(code)
  CROSS JOIN master_location_type lt
  CROSS JOIN master_location_zone lz
WHERE lt.location_type_code IN ('T001', 'T002')
  AND lz.location_zone_code IN ('Z001', 'Z002')
  AND random() < 0.3
ON CONFLICT DO NOTHING;


-- Validation Rules

INSERT INTO master_validation_rule (rule_code, rule_name, description, params_schema)
VALUES
  ('DRUG_TYPE',
   'Drug Type Restriction',
   'จำกัดประเภทยาที่อนุญาตให้นำเข้า location นี้',
   '{"allowed_drug_types":{"type":"array","items":{"type":"string"},"example":["GENERAL","DANGER","CONTROLLED","PSYCHO"]}}'),

  ('SINGLE_MATERIAL',
   'Single Material Policy',
   'Location นี้เก็บได้แค่ 1 material เท่านั้น ห้ามนำ material อื่นเข้า',
   '{}'),

  ('CAPACITY',
   'Capacity Check',
   'ตรวจสอบว่า qty_carton ที่จะเพิ่มไม่เกิน max capacity (stack_layer x carton_per_layer)',
   '{"max_carton":{"type":"integer","description":"override max_carton ถ้าไม่ set จะคำนวณจาก stack_layer x carton_per_layer"}}'),

  ('BATCH_SEPARATE',
   'Separate by Batch/Lot',
   'แต่ละ batch ต้องอยู่คนละ location ห้าม batch เดียวกันอยู่หลาย location',
   '{}'),

  ('SHELF_LIFE_MIN',
   'Minimum Shelf Life',
   'สินค้าต้องมีอายุคงเหลืออย่างน้อย N วันก่อนหมดอายุ',
   '{"min_days":{"type":"integer","description":"จำนวนวันขั้นต่ำ เช่น 90"}}')

ON CONFLICT (rule_code) DO NOTHING;
