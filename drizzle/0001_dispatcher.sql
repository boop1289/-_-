CREATE TABLE dispatcher_sessions (session_key TEXT PRIMARY KEY, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE login_attempts (scope TEXT PRIMARY KEY, tries INTEGER NOT NULL, expires INTEGER NOT NULL);