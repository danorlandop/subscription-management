import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { Glance, WidgetFrame } from "./widget-kit";
import { isLive, money, occurrencesIn, relativeDay, today } from "./subs";

export function Widget() {
  const query = useQuery({ queryKey: ["subscriptions"], queryFn: () => api.listSubscriptions({}) });
  const subs = (query.data?.subscriptions ?? []).filter(isLive);
  const now = today();
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const charges = subs
    .flatMap((sub) => occurrencesIn(sub, now, monthEnd).map((date) => ({ sub, date })))
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const leftCad = charges.filter((c) => c.sub.currency === "CAD")
    .reduce((a, c) => a + c.sub.amountCents, 0);
  const next = charges[0];

  return (
    <WidgetFrame>
      <Glance
        label={`Left in ${now.toLocaleDateString("en-CA", { month: "short" })}`}
        value={query.isPending ? "–" : money(leftCad)}
        caption={next ? `${next.sub.name.split(" ")[0]} · ${relativeDay(next.date).replace("In ", "").replace(" days", "d")}` : "Nothing else due"}
        rows={charges.slice(0, 4).map((c) => ({
          id: `${c.sub.id}-${c.date.toISOString()}`,
          title: c.sub.name,
          detail: `${relativeDay(c.date)} · ${money(c.sub.amountCents, c.sub.currency, c.sub.approximate)}`,
        }))}
      />
    </WidgetFrame>
  );
}
