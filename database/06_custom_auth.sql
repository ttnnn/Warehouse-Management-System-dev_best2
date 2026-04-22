-- Migration: Replace Supabase Auth with custom auth
-- Run this in Supabase SQL editor

SET search_path TO storage_location, public;

-- 0. Ensure default roles exist
INSERT INTO roles (role_code, role_name, description, can_putaway, can_pick, can_transfer, can_admin, can_manage_users)
VALUES
  ('admin',      'Administrator', 'เข้าถึงทุกฟีเจอร์',                      TRUE,  TRUE,  TRUE,  TRUE,  TRUE),
  ('supervisor', 'Supervisor',    'ดูข้อมูลได้ทั้งหมด อนุมัติ movement ได้', TRUE,  TRUE,  TRUE,  FALSE, FALSE),
  ('operator',   'Operator',      'ทำ Putaway / Picking / Transfer ได้',      TRUE,  TRUE,  TRUE,  FALSE, FALSE),
  ('viewer',     'Viewer',        'ดูข้อมูลได้อย่างเดียว',                   FALSE, FALSE, FALSE, FALSE, FALSE)
ON CONFLICT (role_code) DO NOTHING;

-- 1. Add password_hash column to Warehouse_User
ALTER TABLE "Warehouse_User"
  ADD COLUMN IF NOT EXISTS password_hash TEXT;

-- 2. Make user_id nullable (no longer tied to Supabase auth UUID)
ALTER TABLE "Warehouse_User"
  ALTER COLUMN user_id DROP NOT NULL;

-- 3. Ensure email is unique and not null
ALTER TABLE "Warehouse_User"
  ALTER COLUMN email SET NOT NULL;
