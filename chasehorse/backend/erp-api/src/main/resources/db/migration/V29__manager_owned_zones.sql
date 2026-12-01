-- Field operations: an operations manager's zone is the work they own, not a whole state.
--
--   * tasks.zone_manager_id   the operations manager who owns the task. Manager-created tasks belong
--                              to that manager; Admin/Customer tasks to the nearest manager (by the
--                              manager's zone location) among those covering the task's state.
--   * app_profiles.manager_id (existing) the field worker's manager, set automatically to the nearest
--                              manager from the worker's zone / live location when they register.
--
-- Field workers see only OPEN tasks of their own manager, within the worker radius (100 km).
-- Managers see only their own tasks and their own team; other managers of the same state do not.
-- The assignment itself runs in the API (ZoneOwnershipService) so it is identical on PostgreSQL and
-- the H2 test database; this migration only adds the column and indexes.

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS zone_manager_id uuid REFERENCES app_profiles(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_zone_manager ON tasks(zone_manager_id, status);
CREATE INDEX IF NOT EXISTS idx_app_profiles_manager ON app_profiles(manager_id);
