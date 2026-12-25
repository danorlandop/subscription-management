import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";

const subSchema = z.object({
  id: z.number(),
  name: z.string(),
  amountCents: z.number(),
  currency: z.enum(["CAD", "USD"]),
  cycle: z.enum(["weekly", "monthly", "yearly"]),
  nextDue: z.string().nullable(),
  category: z.enum(["business", "personal"]),
  status: z.enum(["active", "paused", "cancelled", "billing_problem"]),
  color: z.string(),
  approximate: z.boolean(),
  notes: z.string(),
});

const subInput = z.object({
  name: z.string().trim().min(1, "Give it a name").max(80),
  amountCents: z.number().int().min(0).max(100_000_00),
  currency: z.enum(["CAD", "USD"]),
  cycle: z.enum(["weekly", "monthly", "yearly"]),
  nextDue: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  category: z.enum(["business", "personal"]),
  status: z.enum(["active", "paused", "cancelled", "billing_problem"]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  approximate: z.boolean(),
  notes: z.string().max(500),
});

type Row = typeof schema.subscriptions.$inferSelect;
const toSub = (r: Row): z.infer<typeof subSchema> => ({
  id: r.id, name: r.name, amountCents: r.amountCents, currency: r.currency,
  cycle: r.cycle, nextDue: r.nextDue, category: r.category, status: r.status,
  color: r.color, approximate: r.approximate === 1, notes: r.notes,
});

// Optional starter rows, seeded once when the table is empty.
// Add your own here, or leave empty and add subscriptions in the UI.
const SEED: Array<z.infer<typeof subInput>> = [];

export const Actions = {
  listSubscriptions: defineAction({
    description: "Lists all subscriptions with amount, cycle, next due date, category and status.",
    request: z.object({}),
    response: z.object({ subscriptions: z.array(subSchema) }),
    async handler(ctx) {
      const rows = await ctx.db<typeof schema>().select().from(schema.subscriptions)
        .orderBy(asc(schema.subscriptions.name));
      return { subscriptions: rows.map(toSub) };
    },
  }),

  addSubscription: defineAction({
    description: "Adds a subscription with its amount, billing cycle, optional next due date, category and status.",
    request: subInput,
    response: z.object({ subscription: subSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.subscriptions)
        .values({ ...args, approximate: args.approximate ? 1 : 0 }).returning();
      if (!row) throw new Error("Couldn't add that subscription.");
      ctx.invalidateQueries();
      return { subscription: toSub(row) };
    },
  }),

  updateSubscription: defineAction({
    description: "Updates a subscription's amount, cycle, due date, category, status, color or notes.",
    request: subInput.extend({ id: z.number().int().positive() }),
    response: z.object({ subscription: subSchema }),
    async handler(ctx, args) {
      const { id, ...fields } = args;
      const db = ctx.db<typeof schema>();
      const [row] = await db.update(schema.subscriptions)
        .set({ ...fields, approximate: fields.approximate ? 1 : 0, updatedAt: new Date() })
        .where(eq(schema.subscriptions.id, id)).returning();
      if (!row) throw new Error("That subscription no longer exists.");
      ctx.invalidateQueries();
      return { subscription: toSub(row) };
    },
  }),

  deleteSubscription: defineAction({
    description: "Permanently deletes a subscription.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await ctx.db<typeof schema>().delete(schema.subscriptions)
        .where(eq(schema.subscriptions.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  seedInitial: defineAction({
    description: "Seeds the starter subscription list once, only when the table is empty.",
    request: z.object({}),
    response: z.object({ seeded: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select({ id: schema.subscriptions.id }).from(schema.subscriptions).limit(1);
      if (existing.length > 0) return { seeded: 0 };
      await db.insert(schema.subscriptions)
        .values(SEED.map((s) => ({ ...s, approximate: s.approximate ? 1 : 0 })));
      ctx.invalidateQueries();
      return { seeded: SEED.length };
    },
  }),
} satisfies ActionsModule;
