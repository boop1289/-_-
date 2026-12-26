CREATE TABLE tariffs (mode TEXT PRIMARY KEY, rate REAL NOT NULL, speed REAL NOT NULL);
--> statement-breakpoint
CREATE TABLE orders (id INTEGER PRIMARY KEY AUTOINCREMENT, ref TEXT NOT NULL UNIQUE, price REAL, days INTEGER, weight REAL, volume REAL, status TEXT NOT NULL DEFAULT 'Новая', created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE legs (ref TEXT NOT NULL REFERENCES orders(ref) ON DELETE CASCADE, position INTEGER NOT NULL, start_city TEXT NOT NULL, end_city TEXT NOT NULL, mode TEXT NOT NULL, km REAL NOT NULL, cost REAL NOT NULL, PRIMARY KEY(ref,position));
--> statement-breakpoint
CREATE INDEX orders_created ON orders(created_at);
