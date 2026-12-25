import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const subscriptions = sqliteTable("subscriptions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  amountCents: integer("amount_cents").notNull(),
  currency: text("currency", { enum: ["CAD", "USD"] }).notNull().default("CAD"),
  cycle: text("cycle", { enum: ["weekly", "monthly", "yearly"] }).notNull().default("monthly"),
  // Anchor / next known due date, plain calendar date YYYY-MM-DD. Null = date not set yet.
  nextDue: text("next_due"),
  category: text("category", { enum: ["business", "personal"] }).notNull().default("personal"),
  status: text("status", { enum: ["active", "paused", "cancelled", "billing_problem"] })
    .notNull()
    .default("active"),
  color: text("color").notNull().default("#111111"),
  approximate: integer("approximate").notNull().default(0),
  notes: text("notes").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
