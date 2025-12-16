import { integer, text, sqliteTable } from "drizzle-orm/sqlite-core";

export const apiKeys = sqliteTable("api_keys", {
    id: integer("id").primaryKey({ autoIncrement: true }),
    key: text("key").notNull().unique(),
    createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const configs = sqliteTable("configs", {
    key: text("key").primaryKey(),
    value: text("value").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});
