-- ROLLBACK MIGRATION 003
BEGIN;

DELETE FROM system_configs
WHERE key IN (
    'profile_display_name',
    'current_semester',
    'weekly_goal_minutes',
    'ui_theme',
    'ui_language',
    'daily_reminder_enabled',
    'daily_reminder_time',
    'flashcard_reminder_enabled'
);

COMMIT;
