/**
 * V1 is local-first with no auth. Entities still carry userId so the
 * future cloud adapter can scope data without a schema migration.
 */
export const LOCAL_USER_ID = 'local-user'
