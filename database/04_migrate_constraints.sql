-- 04_migrate_constraints.sql
-- Fix Foreign Key constraints in Master_Location_Rule 
-- WITHOUT dropping data
-- รันไฟล์นี้แทนการเรน 01_schema.sql ใหม่ เพื่อ preserve ข้อมูลเดิม

SET search_path TO storage_location, public;

-- ขั้นตอน 1: Backup data จาก Master_Location_Rule
CREATE TEMP TABLE mlr_backup AS 
SELECT * FROM Master_Location_Rule;

-- ขั้นตอป 2: Drop dependent constraints
-- (Move_Validation_Log มี FK ไป Master_Location_Rule)
ALTER TABLE storage_location."Move_Validation_Log"
  DROP CONSTRAINT IF EXISTS "move_validation_log_location_code_fkey",
  DROP CONSTRAINT IF EXISTS "move_validation_log_rule_code_fkey";

-- ขั้นตอน 3: Drop old constraints ใน Master_Location_Rule
ALTER TABLE storage_location."Master_Location_Rule"
  DROP CONSTRAINT IF EXISTS "Master_Location_Rule_location_code_fkey",
  DROP CONSTRAINT IF EXISTS "Master_Location_Rule_rule_code_fkey";

-- ขั้นตอน 4: Add new constraints ที่ชัดเจนพร้อม schema prefix
ALTER TABLE storage_location."Master_Location_Rule"
  ADD CONSTRAINT fk_location_code 
    FOREIGN KEY (location_code) 
    REFERENCES storage_location."Master_Location"(location_code) 
    ON DELETE CASCADE,
  ADD CONSTRAINT fk_rule_code 
    FOREIGN KEY (rule_code) 
    REFERENCES storage_location."Master_Validation_Rule"(rule_code) 
    ON DELETE CASCADE;

-- ขั้นตอน 5: Restore dependent constraints ใน Move_Validation_Log
ALTER TABLE storage_location."Move_Validation_Log"
  ADD CONSTRAINT move_validation_log_location_code_fkey 
    FOREIGN KEY (location_code) 
    REFERENCES storage_location."Master_Location"(location_code) 
    ON DELETE CASCADE,
  ADD CONSTRAINT move_validation_log_rule_code_fkey 
    FOREIGN KEY (rule_code) 
    REFERENCES storage_location."Master_Validation_Rule"(rule_code) 
    ON DELETE CASCADE;

-- ขั้นตอน 6: Verify data still exists
SELECT 
  (SELECT COUNT(*) FROM Master_Location_Rule) AS master_location_rule_count,
  (SELECT COUNT(*) FROM Move_Validation_Log) AS move_validation_log_count,
  (SELECT COUNT(*) FROM Master_Location) AS master_location_count;

-- ขั้นตอน 7: Clean up temp table
DROP TABLE mlr_backup;

COMMIT;
