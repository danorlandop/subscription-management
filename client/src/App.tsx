import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api } from "./api";

const FIELDS = actionFields<typeof Actions>();
import {
  dayLabel, isLive, money, monogram, monthName, monthlyEquivCents,
  nextOccurrence, occurrencesIn, relativeDay, toKey, today, type Sub,
} from "./subs";

type Filter = "all" | "business" | "personal";
type Sort = "date" | "amount";

const PRESETS: Array<{ name: string; color: string }> = [
  { name: "Netflix", color: "#e50914" }, { name: "Spotify", color: "#1db954" },
  { name: "iCloud+", color: "#3b82f6" }, { name: "YouTube Premium", color: "#ff0000" },
  { name: "Disney+", color: "#113ccf" }, { name: "ChatGPT", color: "#10a37f" },
  { name: "Claude", color: "#d97757" }, { name: "Notion", color: "#111111" },
  { name: "Dropbox", color: "#0061ff" }, { name: "Figma", color: "#1e1e1e" },
  { name: "Amazon Prime", color: "#ff9900" }, { name: "Apple Music", color: "#fa243c" },
];
const SWATCHES = ["#111111", "#e50914", "#1db954", "#2563eb", "#7c3aed", "#ec4899", "#f59e0b", "#10a37f", "#0ea5e9", "#d97757", "#65a30d", "#6b7280"];

function Tile({ sub, size = 40 }: { sub: Sub; size?: number }) {
  return (
    <span aria-hidden className="flex shrink-0 items-center justify-center font-semibold text-white"
      style={{ width: size, height: size, borderRadius: size * 0.28, background: sub.color, fontSize: size * 0.36 }}>
      {monogram(sub.name)}
    </span>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["subscriptions"], queryFn: () => api.listSubscriptions({}) });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["subscriptions"] });

  const now = today();
  const [view, setView] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("date");
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [editing, setEditing] = useState<Sub | "new" | null>(null);
  const [notice, setNotice] = useState("");

  const subs = useMemo(() => query.data?.subscriptions ?? [], [query.data]);
  const visible = subs.filter((s) => filter === "all" || s.category === filter);
  const live = visible.filter(isLive);

  const monthStart = new Date(view.getFullYear(), view.getMonth(), 1);
  const monthEnd = new Date(view.getFullYear(), view.getMonth() + 1, 0);
  const isCurrentMonth = view.getFullYear() === now.getFullYear() && view.getMonth() === now.getMonth();

  // Charges in the viewed month, grouped by day.
  const charges = useMemo(() => {
    const list: Array<{ sub: Sub; date: Date }> = [];
    for (const sub of live) for (const date of occurrencesIn(sub, monthStart, monthEnd)) list.push({ sub, date });
    return list.sort((a, b) => a.date.getTime() - b.date.getTime());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subs, filter, view]);

  const byDay = useMemo(() => {
    const map = new Map<string, Array<{ sub: Sub; date: Date }>>();
    for (const c of charges) {
      const k = toKey(c.date);
      map.set(k, [...(map.get(k) ?? []), c]);
    }
    return map;
  }, [charges]);

  const sum = (list: Array<{ sub: Sub }>, cur: "CAD" | "USD") =>
    list.filter((c) => c.sub.currency === cur).reduce((a, c) => a + c.sub.amountCents, 0);
  const dueCad = sum(charges, "CAD"), dueUsd = sum(charges, "USD");
  const leftCharges = charges.filter((c) => c.date >= now);
  const leftCad = sum(leftCharges, "CAD");
  const monthlyCad = live.filter((s) => s.currency === "CAD").reduce((a, s) => a + monthlyEquivCents(s), 0);
  const bizCad = subs.filter((s) => isLive(s) && s.category === "business" && s.currency === "CAD")
    .reduce((a, s) => a + monthlyEquivCents(s), 0);
  const perCad = subs.filter((s) => isLive(s) && s.category === "personal" && s.currency === "CAD")
    .reduce((a, s) => a + monthlyEquivCents(s), 0);

  const upcoming = useMemo(() => {
    const base = isCurrentMonth ? leftCharges : charges;
    const list = selectedDay ? charges.filter((c) => toKey(c.date) === selectedDay) : [...base];
    if (sort === "amount") list.sort((a, b) => b.sub.amountCents - a.sub.amountCents);
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [charges, sort, selectedDay, isCurrentMonth]);

  const needsDate = live.filter((s) => !s.nextDue);
  const inactive = visible.filter((s) => !isLive(s));
  const attention = live.filter((s) => s.status === "billing_problem");

  // Calendar grid: Monday-first, padded with neighbouring months.
  const firstDow = (monthStart.getDay() + 6) % 7;
  const gridStart = new Date(view.getFullYear(), view.getMonth(), 1 - firstDow);
  const weeks = Math.ceil((firstDow + monthEnd.getDate()) / 7);
  const cells = Array.from({ length: weeks * 7 }, (_, i) =>
    new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i));

  const moveMonth = (delta: number) => {
    setView(new Date(view.getFullYear(), view.getMonth() + delta, 1));
    setSelectedDay(null);
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-xl px-4 pb-28 pt-2">
        <header className="flex items-center justify-between py-3">
          <h1 className="text-base font-semibold">Subscriptions</h1>
          <button type="button" aria-label="Add subscription" onClick={() => setEditing("new")}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent)] text-xl leading-none text-[var(--on-accent)]">+</button>
        </header>

        {query.isPending && <p className="py-16 text-center text-sm text-[var(--dim)]">Loading…</p>}
        {query.error && (
          <div className="py-16 text-center">
            <p className="text-sm text-[var(--dim)]">Couldn't load your subscriptions.</p>
            <button type="button" onClick={() => query.refetch()} className="mt-3 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--on-accent)]">Try again</button>
          </div>
        )}

        {query.data && subs.length === 0 && (
          <div className="py-16 text-center">
            <p className="text-4xl font-semibold tracking-tight">$0.00</p>
            <p className="mt-2 text-sm text-[var(--dim)]">Nothing on the calendar yet.<br />Add your first subscription and it'll land on its due date.</p>
            <button type="button" onClick={() => setEditing("new")} className="mt-5 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--on-accent)]">Add a subscription</button>
          </div>
        )}

        {query.data && subs.length > 0 && (
          <>
            <section className="pb-5 pt-2 text-center">
              <p className="text-5xl font-semibold tracking-tight tabular-nums">{money(dueCad)}</p>
              <p className="mt-1.5 text-sm text-[var(--dim)]">
                Due in {monthName(view)}{dueUsd > 0 ? ` · plus ${money(dueUsd, "USD")}` : ""}
              </p>
              <p className="mt-1 text-sm tabular-nums">
                {isCurrentMonth && <>{money(leftCad)} left to pay · </>}
                {money(Math.round(monthlyCad))}/mo all-in
              </p>
              <p className="mt-0.5 text-xs text-[var(--dim)] tabular-nums">
                Business {money(Math.round(bizCad))}/mo · Personal {money(Math.round(perCad))}/mo
              </p>
            </section>

            <div className="mb-4 flex justify-center gap-1.5" role="group" aria-label="Filter by category">
              {(["all", "business", "personal"] as Filter[]).map((f) => (
                <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
                  className={`rounded-full px-3.5 py-1.5 text-sm capitalize ${filter === f ? "bg-[var(--accent)] font-medium text-[var(--on-accent)]" : "bg-[var(--surface)] text-[var(--dim)]"}`}>
                  {f}
                </button>
              ))}
            </div>

            {attention.length > 0 && (
              <button type="button" onClick={() => { const s = attention[0]; if (s) setEditing(s); }}
                className="mb-4 w-full rounded-2xl bg-amber-50 px-4 py-3 text-left text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                <span className="font-medium">{attention.length} billing {attention.length === 1 ? "problem" : "problems"}:</span>{" "}
                {attention.map((s) => s.name).join(", ")} — payment method needs attention or they'll lapse.
              </button>
            )}

            {/* Spiral-bound calendar card, after Rema */}
            <section aria-label={`${monthName(view)} ${view.getFullYear()} calendar`}
              className="relative rounded-[20px] border border-[var(--border)] bg-[var(--surface)] px-4 pb-4 pt-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-16px_rgba(0,0,0,0.18)]">
              <div aria-hidden className="absolute -top-[7px] left-6 right-6 flex justify-between">
                {Array.from({ length: 11 }).map((_, i) => (
                  <span key={i} className="h-[15px] w-[5px] rounded-full border border-[var(--border)] bg-[var(--bg)]" />
                ))}
              </div>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">
                  {monthName(view)} <span className="font-normal text-[var(--dim)]">{view.getFullYear()}</span>
                </h2>
                <div className="flex gap-1">
                  <button type="button" aria-label="Previous month" onClick={() => moveMonth(-1)}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-lg text-[var(--dim)]">‹</button>
                  <button type="button" aria-label="Next month" onClick={() => moveMonth(1)}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-lg text-[var(--dim)]">›</button>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-7 text-center text-[11px] text-[var(--dim)]">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d} className="py-1">{d}</span>)}
              </div>
              <div className="grid grid-cols-7">
                {cells.map((date) => {
                  const key = toKey(date);
                  const dayCharges = byDay.get(key) ?? [];
                  const inMonth = date.getMonth() === view.getMonth();
                  const isToday = key === toKey(now);
                  const isSelected = key === selectedDay;
                  const first = dayCharges[0];
                  return (
                    <button key={key} type="button"
                      aria-label={`${dayLabel(date)}${dayCharges.length ? `: ${dayCharges.map((c) => c.sub.name).join(", ")}` : ""}`}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedDay(isSelected ? null : key)}
                      className={`relative flex h-[52px] flex-col items-center justify-start rounded-xl pt-1.5 ${isSelected ? "bg-[var(--bg)] ring-1 ring-[var(--border)]" : ""}`}>
                      {first ? (
                        <span className="relative">
                          <Tile sub={first.sub} size={30} />
                          <span className="absolute -bottom-1 -right-1.5 rounded-full bg-[var(--surface)] px-[3px] text-[9px] font-medium leading-[13px] tabular-nums shadow-[0_0_0_1px_var(--border)]">
                            {date.getDate()}
                          </span>
                          {dayCharges.length > 1 && (
                            <span className="absolute -right-1.5 -top-1.5 rounded-full bg-[var(--accent)] px-[4px] text-[9px] font-semibold leading-[13px] text-[var(--on-accent)]">
                              +{dayCharges.length - 1}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className={`flex h-[30px] w-[30px] items-center justify-center rounded-full text-[13px] tabular-nums ${
                          isToday ? "bg-[var(--accent)] font-semibold text-[var(--on-accent)]"
                          : inMonth ? "" : "text-[var(--dim)] opacity-50"}`}>
                          {date.getDate()}
                        </span>
                      )}
                      {first && isToday && <span aria-hidden className="mt-1.5 h-1 w-1 rounded-full bg-[var(--text)]" />}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="mt-7">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">
                  {selectedDay ? dayLabel(new Date(`${selectedDay}T00:00:00`)) : isCurrentMonth ? "Upcoming" : `Due in ${monthName(view)}`}
                </h2>
                {selectedDay ? (
                  <button type="button" onClick={() => setSelectedDay(null)} className="rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--dim)]">Show all</button>
                ) : (
                  <button type="button" aria-label={`Sort by ${sort === "date" ? "amount" : "date"}`}
                    onClick={() => setSort(sort === "date" ? "amount" : "date")}
                    className="rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--dim)]">
                    By {sort} <span aria-hidden>⌄</span>
                  </button>
                )}
              </div>
              {upcoming.length === 0 ? (
                <p className="py-6 text-sm text-[var(--dim)]">
                  {selectedDay ? "Nothing due this day." : isCurrentMonth ? "Nothing left to pay this month." : `Nothing due in ${monthName(view)}.`}
                </p>
              ) : (
                <ul className="mt-1 divide-y divide-[var(--border)]">
                  {upcoming.map(({ sub, date }) => (
                    <li key={`${sub.id}-${toKey(date)}`}>
                      <button type="button" onClick={() => setEditing(sub)} aria-label={`Edit ${sub.name}`}
                        className="flex w-full items-center gap-3 py-3 text-left">
                        <Tile sub={sub} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-medium">{sub.name}</span>
                          <span className="block text-[13px] text-[var(--dim)]">
                            {relativeDay(date) === dayLabel(date) ? dayLabel(date) : `${relativeDay(date)} · ${dayLabel(date)}`}
                            {sub.cycle !== "monthly" ? ` · ${sub.cycle}` : ""}
                            {sub.status === "billing_problem" ? " · billing problem" : ""}
                          </span>
                        </span>
                        <span className={`text-[15px] font-medium tabular-nums ${sub.status === "billing_problem" ? "text-amber-700 dark:text-amber-400" : ""}`}>
                          {money(sub.amountCents, sub.currency, sub.approximate)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {needsDate.length > 0 && (
              <section className="mt-7">
                <h2 className="text-base font-semibold">Needs a date</h2>
                <p className="mt-0.5 text-[13px] text-[var(--dim)]">Tap one to set its due day and it'll join the calendar.</p>
                <ul className="mt-1 divide-y divide-[var(--border)]">
                  {needsDate.map((sub) => (
                    <li key={sub.id}>
                      <button type="button" onClick={() => setEditing(sub)} aria-label={`Set due date for ${sub.name}`}
                        className="flex w-full items-center gap-3 py-3 text-left">
                        <Tile sub={sub} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-medium">{sub.name}</span>
                          <span className="block text-[13px] capitalize text-[var(--dim)]">
                            {sub.category} · {sub.cycle}{sub.status === "billing_problem" ? " · billing problem" : ""}
                          </span>
                        </span>
                        <span className="text-[15px] font-medium tabular-nums">{money(sub.amountCents, sub.currency, sub.approximate)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {inactive.length > 0 && (
              <section className="mt-7">
                <h2 className="text-base font-semibold text-[var(--dim)]">Paused &amp; cancelled</h2>
                <ul className="mt-1 divide-y divide-[var(--border)]">
                  {inactive.map((sub) => (
                    <li key={sub.id}>
                      <button type="button" onClick={() => setEditing(sub)} aria-label={`Edit ${sub.name}`}
                        className="flex w-full items-center gap-3 py-3 text-left opacity-50">
                        <Tile sub={sub} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-medium">{sub.name}</span>
                          <span className="block text-[13px] capitalize text-[var(--dim)]">{sub.status}</span>
                        </span>
                        <span className="text-[15px] tabular-nums">{money(sub.amountCents, sub.currency, sub.approximate)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
        {notice && <p role="status" className="mt-6 text-center text-sm text-[var(--dim)]">{notice}</p>}
      </main>

      {editing && (
        <SubSheet
          key={editing === "new" ? "new" : editing.id}
          sub={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(msg) => { invalidate(); setEditing(null); setNotice(msg); }}
        />
      )}
    </div>
  );
}

function SubSheet({ sub, onClose, onSaved }: {
  sub: Sub | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [name, setName] = useState(sub?.name ?? "");
  const [amount, setAmount] = useState(sub ? (sub.amountCents / 100).toFixed(2) : "");
  const [currency, setCurrency] = useState<"CAD" | "USD">(sub?.currency ?? "CAD");
  const [cycle, setCycle] = useState<Sub["cycle"]>(sub?.cycle ?? "monthly");
  const [nextDue, setNextDue] = useState(sub?.nextDue ?? "");
  const [category, setCategory] = useState<Sub["category"]>(sub?.category ?? "personal");
  const [status, setStatus] = useState<Sub["status"]>(sub?.status ?? "active");
  const [color, setColor] = useState(sub?.color ?? "#111111");
  const [approximate, setApproximate] = useState(sub?.approximate ?? false);
  const [notes, setNotes] = useState(sub?.notes ?? "");
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: name.trim(),
        amountCents: Math.round(parseFloat(amount) * 100),
        currency, cycle,
        nextDue: nextDue || null,
        category, status, color, approximate, notes: notes.trim(),
      };
      return sub ? await api.updateSubscription({ id: sub.id, ...payload }) : await api.addSubscription(payload);
    },
    onSuccess: () => onSaved(sub ? `${name.trim()} updated.` : `${name.trim()} added.`),
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't save. Try again."),
  });
  const remove = useMutation({
    mutationFn: () => api.deleteSubscription({ id: sub?.id ?? 0 }),
    onSuccess: () => onSaved(`${sub?.name ?? "Subscription"} deleted.`),
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't delete. Try again."),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError("Give it a name."); return; }
    if (!amount || Number.isNaN(parseFloat(amount)) || parseFloat(amount) < 0) { setError("Enter the amount it charges."); return; }
    setError("");
    save.mutate();
  };

  const seg = <T extends string>(label: string, value: T, set: (v: T) => void, options: Array<[T, string]>) => (
    <div>
      <span className="mb-1.5 block text-[13px] font-medium text-[var(--dim)]">{label}</span>
      <div className="flex rounded-full bg-[var(--bg)] p-1" role="group" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => set(v)}
            className={`flex-1 rounded-full px-2 py-1.5 text-[13px] ${value === v ? "bg-[var(--surface)] font-medium shadow-sm" : "text-[var(--dim)]"}`}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );

  const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--dim)]";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" role="dialog" aria-modal="true"
      aria-label={sub ? `Edit ${sub.name}` : "Add subscription"} onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-[24px] bg-[var(--surface)] px-5 pb-safe-offset-5 pt-4 sm:rounded-[24px]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">{sub ? sub.name : "Add subscription"}</h2>
          <button type="button" aria-label="Close" onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg)] text-[var(--dim)]">✕</button>
        </div>

        {!sub && (
          <div className="mb-4 flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button key={p.name} type="button" aria-label={`Use ${p.name}`}
                onClick={() => { setName(p.name); setColor(p.color); }}
                className={`rounded-full px-3 py-1.5 text-[13px] ${name === p.name ? "bg-[var(--accent)] font-medium text-[var(--on-accent)]" : "bg-[var(--bg)]"}`}>
                {p.name}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-[var(--dim)]">Name</span>
            <input {...FIELDS.addSubscription.name} aria-label="Name" className={inputCls} value={name}
              onChange={(e) => setName(e.target.value)} placeholder="e.g. Netflix" />
          </label>

          <div className="grid grid-cols-[1fr_auto] items-end gap-3">
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-[var(--dim)]">Amount per charge</span>
              <input aria-label="Amount per charge" className={inputCls} value={amount} inputMode="decimal"
                onChange={(e) => setAmount(e.target.value)} placeholder="12.99" />
            </label>
            <div className="w-28">{seg("Currency", currency, setCurrency, [["CAD", "CAD"], ["USD", "USD"]])}</div>
          </div>

          {seg("Billing cycle", cycle, setCycle, [["weekly", "Weekly"], ["monthly", "Monthly"], ["yearly", "Yearly"]])}

          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-[var(--dim)]">Next due date</span>
            <span className="flex gap-2">
              <input aria-label="Next due date" type="date" className={inputCls} value={nextDue}
                onChange={(e) => setNextDue(e.target.value)} />
              {nextDue && (
                <button type="button" onClick={() => setNextDue("")}
                  className="shrink-0 rounded-xl bg-[var(--bg)] px-3 text-sm text-[var(--dim)]">Clear</button>
              )}
            </span>
            <span className="mt-1 block text-xs text-[var(--dim)]">Leave blank if you don't know the day yet — it'll wait under “Needs a date”.</span>
          </label>

          <div className="grid grid-cols-2 gap-3">
            {seg("Category", category, setCategory, [["personal", "Personal"], ["business", "Business"]])}
            <div>
              <span className="mb-1.5 block text-[13px] font-medium text-[var(--dim)]">Monthly cost</span>
              <p className="py-2 text-[15px] tabular-nums">
                {amount && !Number.isNaN(parseFloat(amount))
                  ? money(Math.round(monthlyEquivCents({ amountCents: Math.round(parseFloat(amount) * 100), cycle } as Sub)), currency)
                  : "—"}
              </p>
            </div>
          </div>

          {seg("Status", status, setStatus, [
            ["active", "Active"], ["billing_problem", "Billing issue"], ["paused", "Paused"], ["cancelled", "Cancelled"],
          ])}

          <div>
            <span className="mb-1.5 block text-[13px] font-medium text-[var(--dim)]">Tile colour</span>
            <div className="flex flex-wrap gap-2">
              {SWATCHES.map((c) => (
                <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={color === c}
                  onClick={() => setColor(c)}
                  className={`h-9 w-9 rounded-[10px] ${color === c ? "ring-2 ring-[var(--text)] ring-offset-2 ring-offset-[var(--surface)]" : ""}`}
                  style={{ background: c }} />
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm">
            <input type="checkbox" checked={approximate} onChange={(e) => setApproximate(e.target.checked)} className="h-5 w-5" />
            Amount is approximate (shows with ~)
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-[var(--dim)]">Notes</span>
            <textarea {...FIELDS.addSubscription.notes} aria-label="Notes" className={inputCls} value={notes} rows={2}
              onChange={(e) => setNotes(e.target.value)} placeholder="Keep-or-cancel thoughts, plan details…" />
          </label>

          {sub?.nextDue && status === "active" && (
            <p className="text-[13px] text-[var(--dim)]">
              Next charge: {(() => { const n = nextOccurrence(sub); return n ? `${relativeDay(n)} · ${dayLabel(n)}` : "—"; })()}
            </p>
          )}
          {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

          <button type="submit" aria-label={sub ? "Save changes" : "Create subscription"} disabled={save.isPending}
            className="w-full rounded-full bg-[var(--accent)] py-3 text-[15px] font-medium text-[var(--on-accent)] disabled:opacity-50">
            {save.isPending ? "Saving…" : sub ? "Save changes" : "Add subscription"}
          </button>

          {sub && (confirmDelete ? (
            <div className="flex gap-2">
              <button type="button" onClick={() => remove.mutate()} disabled={remove.isPending}
                className="flex-1 rounded-full bg-red-600 py-2.5 text-sm font-medium text-white disabled:opacity-50">
                Delete {sub.name} for good
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)}
                className="flex-1 rounded-full bg-[var(--bg)] py-2.5 text-sm">Keep it</button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)}
              className="w-full py-2 text-sm text-red-600 dark:text-red-400">Delete subscription</button>
          ))}
        </div>
      </form>
    </div>
  );
}
