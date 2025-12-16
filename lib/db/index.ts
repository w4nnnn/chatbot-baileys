import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema.js';

const dbPath = process.env.DATABASE_URL!;
if (!dbPath) {
    throw new Error('DATABASE_URL is not defined in .env file');
}
const sqlite = new Database(dbPath);

export const db = drizzle(sqlite, { schema });
