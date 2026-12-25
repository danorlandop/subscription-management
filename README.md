# Subscription Management

Your subscriptions on one calendar. See what's due next and what's left to
pay this month.

![Screenshot](docs/screenshot.png)

▶️ Demo video: [docs/demo.mp4](docs/demo.mp4)

_Screenshot and demo use sample data only._

## Features

- **Spiral-bound month calendar** — every subscription sits on its due date
  as a coloured tile; tap a day to see that day's charges.
- **One big total** — due in the viewed month, what's left to pay, and the
  all-in monthly cost (weekly/yearly cycles normalised), split
  business vs personal.
- **Upcoming list** — sorted by date or amount.
- **Needs a date** — subscriptions without a known due day wait here until
  you set one; nothing is guessed.
- **Billing problems** — flag a failing payment method and it stays visible
  until you fix the card or let it lapse.
- **Full management** — add/edit/delete with amount, currency (CAD/USD),
  cycle (weekly/monthly/yearly), next due date, category, status
  (active / billing issue / paused / cancelled), tile colour and notes.
  Quick-pick presets for common services.
- **Widget** — left to pay this month and the next charge, at a glance.

## Stack

Built as a [Muse](https://muse.ai) Space: React + TypeScript client
(`client/`), typed server actions (`server/src/actions.ts`), Drizzle ORM
schema (`server/src/schema.ts`) over SQLite, migrations in `drizzle/`.
Date/recurrence logic lives in `client/src/subs.ts` and is framework-free.

## Data model

One row per subscription: name, amount (cents), currency, cycle, next due
date (nullable), category, status, colour, approximate flag, notes.
Occurrences are computed from the due-date anchor + cycle, so weekly,
monthly (day-clamped) and yearly charges all land correctly.

`seedInitial` inserts starter rows once, only when the table is empty —
edit `SEED` in `server/src/actions.ts` or leave it empty and add
subscriptions in the UI.

Inspired by the Rema subscription-calendar concept (getrema.app).
