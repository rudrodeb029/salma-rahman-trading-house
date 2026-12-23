import { useMemo } from "react";
import { ArrowDown, ArrowUp, Calendar, TrendingDown, TrendingUp, X } from "lucide-react";
import { toast } from "sonner";
import { calcStockPeriodSummary, resolveOfflineSaleProductId } from "@/lib/calculations";
import { exportToPDF, formatDate, todayISO } from "@/lib/format";
import { canAccessPage } from "@/lib/rbac";
import { useErp } from "@/store/erp-store";
import type { DateFilter, PageId, ProductCategory } from "@/types/erp";

const AVATAR_TONES = [
  "bg-lime-soft",
  "bg-peach-soft",
  "bg-accent",
  "bg-lime-soft",
  "bg-peach-soft",
  "bg-accent",
  "bg-lime-soft",
  "bg-peach-soft",
];

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const FULL_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function formatPdfPeriodLabel(
  period: "Today" | "Month" | "Year",
  refDate: string,
  selectedDate: string,
): string {
  if (selectedDate) {
    return formatDate(selectedDate);
  }
  const [yStr, mStr] = refDate.split("-");
  const year = Number(yStr) || 2026;
  const month = Number(mStr) || 1;
  if (period === "Today") {
    return `Today (${formatDate(refDate)})`;
  }
  if (period === "Month") {
    return `${FULL_MONTHS[month - 1] ?? mStr} ${year}`;
  }
  return `Year ${year}`;
}

function getPeriodRange(
  period: "Today" | "Month" | "Year",
  refDate: string,
): {
  current: DateFilter;
  previous: DateFilter;
  subtitle: string;
} {
  const [yStr, mStr, dStr] = refDate.split("-");
  const year = Number(yStr) || 2026;
  const month = Number(mStr) || 11;
  const day = Number(dStr) || 25;

  if (period === "Today") {
    const prevDateObj = new Date(year, month - 1, day - 1);
    const prevIso = `${prevDateObj.getFullYear()}-${String(prevDateObj.getMonth() + 1).padStart(2, "0")}-${String(prevDateObj.getDate()).padStart(2, "0")}`;
    return {
      current: { from: refDate, to: refDate },
      previous: { from: prevIso, to: prevIso },
      subtitle: `Today · ${formatDate(refDate)} · compared with yesterday · all quantities in pcs`,
    };
  }

  if (period === "Month") {
    const mm = String(month).padStart(2, "0");
    const prevMonthDate = new Date(year, month - 2, 1);
    const py = prevMonthDate.getFullYear();
    const pm = String(prevMonthDate.getMonth() + 1).padStart(2, "0");
    const monthName = SHORT_MONTHS[month - 1] ?? mm;
    const prevMonthName = SHORT_MONTHS[prevMonthDate.getMonth()] ?? pm;
    return {
      current: { from: `${year}-${mm}-01`, to: `${year}-${mm}-31` },
      previous: { from: `${py}-${pm}-01`, to: `${py}-${pm}-31` },
      subtitle: `${monthName} ${year} · compared with ${prevMonthName} ${py} · all quantities in pcs`,
    };
  }

  return {
    current: { from: `${year}-01-01`, to: `${year}-12-31` },
    previous: { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` },
    subtitle: `Year ${year} · year-to-date stock overview · all quantities in pcs`,
  };
}

function formatDeltaPct(current: number, previous: number): { text: string; positive: boolean } {
  if (previous <= 0) {
    if (current > 0) return { text: "+100%", positive: true };
    return { text: "0%", positive: true };
  }
  const pct = ((current - previous) / Math.abs(previous)) * 100;
  const rounded = Math.round(pct * 10) / 10;
  if (rounded >= 0) return { text: `+${rounded}%`, positive: true };
  return { text: `−${Math.abs(rounded)}%`, positive: false };
}

function getShortCode(code: string, name: string): string {
  const prefix = code.split("-")[0];
  if (prefix && prefix.length <= 3) return prefix.toUpperCase();
  return name
    .split(/\s+/)
    .map((w) => w[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function buildMovementByType(
  products: Array<{ id: string; name: string; code: string }>,
  entries: Array<{ productId: string; date: string; quantity: number }>,
  range: DateFilter,
): Array<{ name: string; code: string; units: number }> {
  const productKeyById = new Map<string, string>();
  const byType = new Map<string, { name: string; code: string; units: number }>();

  for (const p of products) {
    const displayName = p.name.trim();
    const key = displayName.toLowerCase();
    productKeyById.set(p.id, key);
    if (!byType.has(key)) {
      byType.set(key, { name: displayName, code: p.code, units: 0 });
    }
  }

  for (const entry of entries) {
    if (range.from && entry.date < range.from) continue;
    if (range.to && entry.date > range.to) continue;
    const key = productKeyById.get(entry.productId);
    if (!key) continue;
    const item = byType.get(key);
    if (item) {
      item.units += entry.quantity;
    }
  }

  return Array.from(byType.values()).sort(
    (a, b) => b.units - a.units || a.name.localeCompare(b.name),
  );
}

function ProductMovementBarCard({
  title,
  items,
  totalPcs,
  maxUnits,
  period,
  emptyHint,
}: {
  title: string;
  items: Array<{ name: string; code: string; units: number }>;
  totalPcs: number;
  maxUnits: number;
  period: string;
  emptyHint: string;
}) {
  return (
    <section className="card-surface min-w-0 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold tracking-tight sm:text-lg">{title}</h2>
        <span className="rounded-full bg-lime-soft px-2.5 py-1 text-xs font-medium tabular-nums sm:px-3 sm:text-sm">
          Total {totalPcs.toLocaleString("en-IN")} pcs
        </span>
      </div>

      {items.length === 0 ? (
        <div className="mt-5 flex h-48 flex-col items-center justify-center rounded-2xl bg-muted/60 p-6 text-center sm:mt-6 sm:h-56">
          <p className="text-sm font-medium">No products configured</p>
          <p className="mt-1 text-xs text-muted-foreground">{emptyHint}</p>
        </div>
      ) : (
        <>
          <div
            className="mt-5 grid h-44 items-end gap-1.5 sm:mt-6 sm:h-64 sm:gap-4"
            style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
          >
            {items.map((p, i) => {
              const pct =
                p.units <= 0 ? 6 : Math.max(12, Math.round((p.units / maxUnits) * 85));
              return (
                <div
                  key={p.name}
                  className="flex h-full flex-col items-center justify-end"
                  title={`${p.name} — ${p.units.toLocaleString("en-IN")} pcs ${title}`}
                >
                  <span className="mb-1 text-[10px] font-medium tabular-nums text-muted-foreground sm:mb-1.5 sm:text-[11px]">
                    {p.units.toLocaleString("en-IN")}
                  </span>
                  <div
                    key={`${period}-${title}-${p.name}-bar`}
                    className={`animate-bar-y w-full rounded-lg transition-transform duration-300 hover:scale-[1.03] sm:rounded-2xl ${
                      i === 0 ? "bar-lime" : i < 3 ? "bar-dark" : "bar-stone"
                    }`}
                    style={{
                      height: `${pct}%`,
                      animationDelay: `${i * 65}ms`,
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div
            className="mt-2.5 grid gap-1.5 sm:mt-4 sm:gap-4"
            style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
          >
            {items.map((p, i) => (
              <div key={p.name} className="flex min-w-0 flex-col items-center gap-1 text-center">
                <span
                  title={p.name}
                  className={`rounded-md px-1 py-0.5 text-[9px] font-semibold sm:px-1.5 sm:py-1 sm:text-[10px] ${
                    AVATAR_TONES[i % AVATAR_TONES.length]
                  }`}
                >
                  {getShortCode(p.code, p.name)}
                </span>
                <span className="hidden w-full truncate text-[10px] text-muted-foreground sm:block">
                  {p.name}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

export function DashboardPage({
  period,
  selectedDate,
  onSelectDate,
  onNavigate,
}: {
  period: "Today" | "Month" | "Year";
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onNavigate: (page: PageId) => void;
}) {
  const { state, stockTotals, stockByProductId } = useErp();
  const role = state.currentRole;

  const refDate = useMemo(() => todayISO(), []);
  const anchorDate = selectedDate || refDate;
  const periodInfo = useMemo(() => {
    if (selectedDate) {
      const [yStr, mStr, dStr] = selectedDate.split("-");
      const prevObj = new Date(
        Number(yStr) || 2026,
        (Number(mStr) || 1) - 1,
        (Number(dStr) || 1) - 1,
      );
      const prevIso = `${prevObj.getFullYear()}-${String(prevObj.getMonth() + 1).padStart(2, "0")}-${String(prevObj.getDate()).padStart(2, "0")}`;
      return {
        current: { from: selectedDate, to: selectedDate },
        previous: { from: prevIso, to: prevIso },
        subtitle: `Selected Date · ${formatDate(selectedDate)} · compared with previous day · all quantities in pcs`,
      };
    }
    return getPeriodRange(period, refDate);
  }, [period, refDate, selectedDate]);

  const periodSummary = useMemo(
    () => calcStockPeriodSummary(state, periodInfo.current),
    [state, periodInfo.current],
  );
  const prevSummary = useMemo(
    () => calcStockPeriodSummary(state, periodInfo.previous),
    [state, periodInfo.previous],
  );

  const stockInByType = useMemo(
    () => buildMovementByType(state.products, state.purchases, periodInfo.current),
    [state.products, state.purchases, periodInfo.current],
  );

  const totalStockInPcs = useMemo(
    () => stockInByType.reduce((sum, item) => sum + item.units, 0),
    [stockInByType],
  );
  const maxStockIn = useMemo(
    () => Math.max(1, ...stockInByType.map((b) => b.units)),
    [stockInByType],
  );

  const stockOutByType = useMemo(
    () => buildMovementByType(state.products, state.sales, periodInfo.current),
    [state.products, state.sales, periodInfo.current],
  );

  const totalTopMovingPcs = useMemo(
    () => stockOutByType.reduce((sum, item) => sum + item.units, 0),
    [stockOutByType],
  );
  const maxTopMoving = useMemo(
    () => Math.max(1, ...stockOutByType.map((b) => b.units)),
    [stockOutByType],
  );

  // Stock Mix by Category Donut (T-Shirt, Shirt, Pant)
  const categoryMix = useMemo(() => {
    const defs: Array<{ key: ProductCategory; name: string; color: string; stroke: string }> = [
      { key: "T-Shirt", name: "T-Shirt", color: "bg-primary", stroke: "var(--primary)" },
      { key: "Pant", name: "Pant", color: "bg-lime", stroke: "var(--lime)" },
      { key: "Shirt", name: "Shirt", color: "bg-sage", stroke: "var(--sage)" },
    ];
    const pcsByCat: Record<ProductCategory, number> = {
      "T-Shirt": 0,
      Pant: 0,
      Shirt: 0,
    };
    for (const p of state.products) {
      const qty = Math.max(0, stockByProductId[p.id]?.currentStock ?? 0);
      pcsByCat[p.category] += qty;
    }
    const total = Math.max(1, pcsByCat["T-Shirt"] + pcsByCat.Pant + pcsByCat.Shirt);
    return defs.map((d) => ({
      ...d,
      pcs: pcsByCat[d.key],
      pct: Math.round((pcsByCat[d.key] / total) * 100),
    }));
  }, [state.products, stockByProductId]);

  // Weekly Stock Out trend — adapts to selectedDate / Today / Month / Year
  const weeklyStockOut = useMemo(() => {
    const [yStr, mStr, dStr] = anchorDate.split("-");
    const baseYear = Number(yStr) || 2026;
    const baseMonth = (Number(mStr) || 12) - 1;
    const baseDay = Number(dStr) || 1;
    const end = new Date(baseYear, baseMonth, baseDay);
    const fmt = (dt: Date) =>
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;

    const buckets: Array<{ label: string; from: string; to: string; value: number }> = [];
    let avgLabel = "Avg / week";

    if (selectedDate || period === "Today") {
      avgLabel = "Avg / day";
      for (let i = 6; i >= 0; i--) {
        const day = new Date(end);
        day.setDate(end.getDate() - i);
        const iso = fmt(day);
        buckets.push({
          label: `${String(day.getDate()).padStart(2, "0")}/${String(day.getMonth() + 1).padStart(2, "0")}`,
          from: iso,
          to: iso,
          value: 0,
        });
      }
    } else if (period === "Year") {
      avgLabel = "Avg / 2 mo";
      const biMonths = [
        ["J-F", "01-01", "02-29"],
        ["M-A", "03-01", "04-30"],
        ["M-J", "05-01", "06-30"],
        ["J-A", "07-01", "08-31"],
        ["S-O", "09-01", "10-31"],
        ["N-D", "11-01", "12-31"],
      ] as const;
      for (const [label, s, e] of biMonths) {
        buckets.push({
          label,
          from: `${baseYear}-${s}`,
          to: `${baseYear}-${e}`,
          value: 0,
        });
      }
    } else {
      // Month: 5 weeks within anchorDate's month
      const mm = String(baseMonth + 1).padStart(2, "0");
      const lastDay = new Date(baseYear, baseMonth + 1, 0).getDate();
      const weekRanges: Array<[string, number, number]> = [
        ["W1", 1, 7],
        ["W2", 8, 14],
        ["W3", 15, 21],
        ["W4", 22, 28],
        ["W5", 29, lastDay],
      ];
      for (const [label, sDay, eDay] of weekRanges) {
        if (sDay > lastDay) continue;
        buckets.push({
          label,
          from: `${baseYear}-${mm}-${String(sDay).padStart(2, "0")}`,
          to: `${baseYear}-${mm}-${String(Math.min(eDay, lastDay)).padStart(2, "0")}`,
          value: 0,
        });
      }
    }

    for (const sale of state.sales) {
      for (const b of buckets) {
        if (sale.date >= b.from && sale.date <= b.to) {
          b.value += sale.quantity;
          break;
        }
      }
    }

    const total = buckets.reduce((s, b) => s + b.value, 0);
    const values = buckets.map((b) => b.value);
    const maxVal = Math.max(20, Math.ceil(Math.max(...values, 1) / 25) * 25);
    const minVal = Math.min(...values);
    const peakVal = Math.max(...values);
    const avgVal = Math.round(total / Math.max(1, buckets.length));
    const minIdx = buckets.findIndex((b) => b.value === minVal);
    const peakIdx = buckets.findIndex((b) => b.value === peakVal);
    const lastTwo = buckets.slice(-2);
    const delta = formatDeltaPct(lastTwo[1]?.value ?? 0, lastTwo[0]?.value ?? 0);

    return {
      total,
      values,
      labels: buckets.map((b) => b.label),
      maxVal,
      ticks: [
        0,
        Math.round(maxVal * 0.25),
        Math.round(maxVal * 0.5),
        Math.round(maxVal * 0.75),
        maxVal,
      ],
      lowest: { val: minVal, label: buckets[minIdx]?.label ?? "W1" },
      average: avgVal,
      avgLabel,
      highest: { val: peakVal, label: buckets[peakIdx]?.label ?? "W5" },
      delta,
    };
  }, [state.sales, anchorDate, period, selectedDate]);

  // Monthly Stock In trend — adapts to selectedDate / Today / Month / Year
  const monthlyStockIn = useMemo(() => {
    const [yStr, mStr, dStr] = anchorDate.split("-");
    const baseYear = Number(yStr) || 2026;
    const baseMonth = (Number(mStr) || 12) - 1;
    const baseDay = Number(dStr) || 1;
    const end = new Date(baseYear, baseMonth, baseDay);
    const fmt = (dt: Date) =>
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;

    const buckets: Array<{ label: string; from: string; to: string; value: number }> = [];
    let footerLabel = "6-month received";

    if (selectedDate || period === "Today") {
      footerLabel = "7-day received";
      for (let i = 6; i >= 0; i--) {
        const day = new Date(end);
        day.setDate(end.getDate() - i);
        const iso = fmt(day);
        buckets.push({
          label: `${String(day.getDate()).padStart(2, "0")}/${String(day.getMonth() + 1).padStart(2, "0")}`,
          from: iso,
          to: iso,
          value: 0,
        });
      }
    } else if (period === "Year") {
      footerLabel = `${baseYear} total received`;
      for (let m = 0; m < 12; m++) {
        const mm = String(m + 1).padStart(2, "0");
        buckets.push({
          label: SHORT_MONTHS[m] ?? mm,
          from: `${baseYear}-${mm}-01`,
          to: `${baseYear}-${mm}-31`,
          value: 0,
        });
      }
    } else {
      for (let i = 5; i >= 0; i--) {
        const dt = new Date(baseYear, baseMonth - i, 1);
        const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
        buckets.push({
          label: SHORT_MONTHS[dt.getMonth()] ?? ym,
          from: `${ym}-01`,
          to: `${ym}-31`,
          value: 0,
        });
      }
    }

    for (const pur of state.purchases) {
      for (const b of buckets) {
        if (pur.date >= b.from && pur.date <= b.to) {
          b.value += pur.quantity;
          break;
        }
      }
    }

    const total = buckets.reduce((s, b) => s + b.value, 0);
    const values = buckets.map((b) => b.value);
    const maxVal = Math.max(30, Math.ceil(Math.max(...values, 1) / 30) * 30);
    const latest = buckets[buckets.length - 1]?.value ?? 0;
    const prev = buckets[buckets.length - 2]?.value ?? 0;
    const delta = formatDeltaPct(latest, prev);

    return {
      total,
      latest,
      footerLabel,
      values,
      labels: buckets.map((b) => b.label),
      maxVal,
      ticks: [0, Math.round(maxVal / 3), Math.round((maxVal * 2) / 3), maxVal],
      delta,
    };
  }, [state.purchases, anchorDate, period, selectedDate]);

  const productStockMovement = useMemo(() => {
    const offlineQtyByProductId = new Map<string, number>();
    for (const o of state.offlineSales ?? []) {
      const pid = resolveOfflineSaleProductId(o, state.products);
      if (pid) {
        offlineQtyByProductId.set(pid, (offlineQtyByProductId.get(pid) ?? 0) + o.quantity);
      }
    }

    const byName = new Map<
      string,
      {
        name: string;
        opening: number;
        currentStock: number;
        stockIn: number;
        stockOut: number;
        offlineSales: number;
        returned: number;
        damaged: number;
        lowStockLimit: number;
      }
    >();

    for (const product of state.products) {
      const displayName = product.name.trim() || product.code;
      const key = displayName.toLowerCase();
      const summary = stockByProductId[product.id];
      const opening = summary?.opening ?? product.openingStock;
      const currentStock = summary?.currentStock ?? product.openingStock;
      const stockIn = summary?.purchased ?? 0;
      const offlineSales = offlineQtyByProductId.get(product.id) ?? 0;
      const totalSold = summary?.sold ?? 0;
      const stockOut = Math.max(0, totalSold - offlineSales);
      const returned = summary?.salesReturned ?? 0;
      const damaged = summary?.damaged ?? 0;

      const existing = byName.get(key);
      if (existing) {
        existing.opening += opening;
        existing.currentStock += currentStock;
        existing.stockIn += stockIn;
        existing.stockOut += stockOut;
        existing.offlineSales += offlineSales;
        existing.returned += returned;
        existing.damaged += damaged;
        existing.lowStockLimit += product.lowStockLimit;
      } else {
        byName.set(key, {
          name: displayName,
          opening,
          currentStock,
          stockIn,
          stockOut,
          offlineSales,
          returned,
          damaged,
          lowStockLimit: product.lowStockLimit,
        });
      }
    }

    return Array.from(byName.values())
      .map((row) => ({
        ...row,
        isOut: row.currentStock <= 0,
        isLow: row.currentStock <= row.lowStockLimit,
      }))
      .sort(
        (a, b) =>
          b.currentStock - a.currentStock ||
          b.stockOut - a.stockOut ||
          a.name.localeCompare(b.name),
      );
  }, [state.products, state.offlineSales, stockByProductId]);

  const maxProductStock = useMemo(
    () => Math.max(1, ...productStockMovement.map((p) => Math.max(0, p.currentStock))),
    [productStockMovement],
  );

  // Per-product-type Damaged, Product Returns & Exchange quantities for Row 2b
  const {
    productDamageRows,
    totalProductDamages,
    productReturnRows,
    totalProductReturns,
    productExchangeRows,
    totalProductExchanges,
  } = useMemo(() => {
    const productNameById = new Map<string, string>();
    const damageByName = new Map<string, number>();
    const returnByName = new Map<string, number>();
    const exchangeByName = new Map<string, number>();
    const displayNames = new Map<string, string>();

    for (const product of state.products) {
      const displayName = product.name.trim() || product.code;
      const key = displayName.toLowerCase();
      productNameById.set(product.id, key);
      if (!displayNames.has(key)) displayNames.set(key, displayName);
      if (!damageByName.has(key)) damageByName.set(key, 0);
      if (!returnByName.has(key)) returnByName.set(key, 0);
      if (!exchangeByName.has(key)) exchangeByName.set(key, 0);
    }

    let dmgTotal = 0;
    let retTotal = 0;
    let excTotal = 0;

    const withinCurrentPeriod = (d: string) =>
      (!periodInfo.current.from || d >= periodInfo.current.from) &&
      (!periodInfo.current.to || d <= periodInfo.current.to);

    for (const d of state.damages) {
      if (!withinCurrentPeriod(d.date)) continue;
      const key = productNameById.get(d.productId);
      if (!key) continue;
      damageByName.set(key, (damageByName.get(key) ?? 0) + d.quantity);
      dmgTotal += d.quantity;
    }

    for (const r of state.returns) {
      if (r.type !== "sales_return") continue;
      if (!withinCurrentPeriod(r.date)) continue;
      const key = productNameById.get(r.productId);
      if (!key) continue;
      if (r.reason.startsWith("[Exchange")) {
        exchangeByName.set(key, (exchangeByName.get(key) ?? 0) + r.quantity);
        excTotal += r.quantity;
      } else {
        returnByName.set(key, (returnByName.get(key) ?? 0) + r.quantity);
        retTotal += r.quantity;
      }
    }

    const toSortedRows = (map: Map<string, number>) =>
      Array.from(map.entries())
        .map(([key, value]) => ({
          name: displayNames.get(key) ?? key,
          value,
        }))
        .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));

    return {
      productDamageRows: toSortedRows(damageByName),
      totalProductDamages: dmgTotal,
      productReturnRows: toSortedRows(returnByName),
      totalProductReturns: retTotal,
      productExchangeRows: toSortedRows(exchangeByName),
      totalProductExchanges: excTotal,
    };
  }, [state.products, state.damages, state.returns, periodInfo.current]);

  const bookingSummary = useMemo(() => {
    const bookedProducts = state.products.filter(
      (p) => Boolean(p.bookingDate || p.bookingStatus),
    );
    const paidItems = bookedProducts.filter((p) => p.bookingStatus === "paid");
    const dueItems = bookedProducts
      .filter((p) => p.bookingStatus !== "paid")
      .sort((a, b) => (a.bookingDate || "").localeCompare(b.bookingDate || ""));
    const total = bookedProducts.length;
    const paidPct = total > 0 ? Math.round((paidItems.length / total) * 100) : 0;

    return {
      total,
      paidCount: paidItems.length,
      dueCount: dueItems.length,
      paidPct,
      dueItems: dueItems.slice(0, 5),
    };
  }, [state.products]);

  const kpiCards = useMemo(() => {
    const inDelta = formatDeltaPct(periodSummary.stockIn, prevSummary.stockIn);
    const outDelta = formatDeltaPct(periodSummary.stockOut, prevSummary.stockOut);

    return [
      {
        label: "Current Stock",
        value: `${stockTotals.currentStock.toLocaleString("en-IN")} pcs`,
        delta: `${stockTotals.totalSkus} products`,
        positive: stockTotals.lowStockCount === 0,
      },
      {
        label: "Stock In",
        value: `+${periodSummary.stockIn.toLocaleString("en-IN")} pcs`,
        delta: inDelta.text,
        positive: inDelta.positive,
      },
      {
        label: "Stock Out",
        value: `−${periodSummary.stockOut.toLocaleString("en-IN")} pcs`,
        delta: outDelta.text,
        positive: outDelta.positive,
      },
      {
        label: "Returns",
        value: `+${totalProductReturns.toLocaleString("en-IN")} pcs`,
        delta: "Added to stock",
        positive: true,
      },
      {
        label: "Exchanges",
        value: `+${totalProductExchanges.toLocaleString("en-IN")} pcs`,
        delta: "Added to stock",
        positive: true,
      },
      {
        label: "Damaged",
        value: `−${periodSummary.damaged.toLocaleString("en-IN")} pcs`,
        delta: "Minus from stock",
        positive: periodSummary.damaged === 0,
      },
    ];
  }, [stockTotals, periodSummary, prevSummary, totalProductReturns, totalProductExchanges]);

  const handleExportReport = () => {
    const reportLabel = selectedDate ? formatDate(selectedDate) : period;
    const reportSlug = selectedDate || `${period.toLowerCase()}-${refDate}`;
    const pdfPeriodLabel = formatPdfPeriodLabel(period, refDate, selectedDate);
    const rangeFrom = periodInfo.current.from;
    const rangeTo = periodInfo.current.to;

    // Calculate Product Movements strictly for the selected Day / Date / Month / Year
    const byName = new Map<
      string,
      {
        name: string;
        opening: number;
        stockIn: number;
        stockOut: number;
        offlineSales: number;
        returned: number;
        damaged: number;
        currentStock: number;
        lowStockLimit: number;
      }
    >();

    for (const product of state.products) {
      let priorDelta = 0;
      let stockIn = 0;
      let stockOut = 0;
      let offlineSales = 0;
      let returned = 0;
      let damaged = 0;

      for (const p of state.purchases) {
        if (p.productId !== product.id) continue;
        if (rangeFrom && p.date < rangeFrom) priorDelta += p.quantity;
        else if ((!rangeFrom || p.date >= rangeFrom) && (!rangeTo || p.date <= rangeTo)) {
          stockIn += p.quantity;
        }
      }
      for (const s of state.sales) {
        if (s.productId !== product.id) continue;
        if (rangeFrom && s.date < rangeFrom) priorDelta -= s.quantity;
        else if ((!rangeFrom || s.date >= rangeFrom) && (!rangeTo || s.date <= rangeTo)) {
          stockOut += s.quantity;
        }
      }
      for (const o of state.offlineSales ?? []) {
        if (resolveOfflineSaleProductId(o, state.products) !== product.id) continue;
        if (rangeFrom && o.date < rangeFrom) priorDelta -= o.quantity;
        else if ((!rangeFrom || o.date >= rangeFrom) && (!rangeTo || o.date <= rangeTo)) {
          offlineSales += o.quantity;
        }
      }
      for (const r of state.returns) {
        if (r.productId !== product.id) continue;
        if (r.type === "sales_return") {
          if (rangeFrom && r.date < rangeFrom) priorDelta += r.quantity;
          else if ((!rangeFrom || r.date >= rangeFrom) && (!rangeTo || r.date <= rangeTo)) {
            returned += r.quantity;
          }
        } else if (r.type === "purchase_return") {
          if (rangeFrom && r.date < rangeFrom) priorDelta -= r.quantity;
          else if ((!rangeFrom || r.date >= rangeFrom) && (!rangeTo || r.date <= rangeTo)) {
            returned -= r.quantity;
          }
        }
      }
      for (const d of state.damages) {
        if (d.productId !== product.id) continue;
        if (rangeFrom && d.date < rangeFrom) priorDelta -= d.quantity;
        else if ((!rangeFrom || d.date >= rangeFrom) && (!rangeTo || d.date <= rangeTo)) {
          damaged += d.quantity;
        }
      }

      const opening = product.openingStock + priorDelta;
      const currentStock = opening + stockIn - stockOut - offlineSales + returned - damaged;
      const displayName = product.name.trim() || product.code;
      const key = displayName.toLowerCase();

      const existing = byName.get(key);
      if (existing) {
        existing.opening += opening;
        existing.stockIn += stockIn;
        existing.stockOut += stockOut;
        existing.offlineSales += offlineSales;
        existing.returned += returned;
        existing.damaged += damaged;
        existing.currentStock += currentStock;
        existing.lowStockLimit += product.lowStockLimit;
      } else {
        byName.set(key, {
          name: displayName,
          opening,
          stockIn,
          stockOut,
          offlineSales,
          returned,
          damaged,
          currentStock,
          lowStockLimit: product.lowStockLimit,
        });
      }
    }

    const periodMovementRows = Array.from(byName.values())
      .map((row) => ({
        ...row,
        isOut: row.currentStock <= 0,
        isLow: row.currentStock <= row.lowStockLimit,
      }))
      .sort(
        (a, b) =>
          b.currentStock - a.currentStock ||
          b.stockOut - a.stockOut ||
          a.name.localeCompare(b.name),
      );

    const productRows: (string | number)[][] = periodMovementRows.map((item) => [
      item.name,
      `${item.opening.toLocaleString("en-IN")} pcs`,
      `+${item.stockIn.toLocaleString("en-IN")} pcs`,
      `−${item.stockOut.toLocaleString("en-IN")} pcs`,
      `−${item.offlineSales.toLocaleString("en-IN")} pcs`,
      `${item.returned >= 0 ? "+" : "−"}${Math.abs(item.returned).toLocaleString("en-IN")} pcs`,
      `−${item.damaged.toLocaleString("en-IN")} pcs`,
      `${item.currentStock.toLocaleString("en-IN")} pcs`,
      item.isOut ? "Out of Stock" : item.isLow ? "Low Stock" : "Healthy",
    ]);

    if (periodMovementRows.length > 0) {
      const totals = periodMovementRows.reduce(
        (acc, item) => ({
          opening: acc.opening + item.opening,
          stockIn: acc.stockIn + item.stockIn,
          stockOut: acc.stockOut + item.stockOut,
          offlineSales: acc.offlineSales + item.offlineSales,
          returned: acc.returned + item.returned,
          damaged: acc.damaged + item.damaged,
          currentStock: acc.currentStock + item.currentStock,
        }),
        {
          opening: 0,
          stockIn: 0,
          stockOut: 0,
          offlineSales: 0,
          returned: 0,
          damaged: 0,
          currentStock: 0,
        },
      );

      productRows.push([
        "TOTAL",
        `${totals.opening.toLocaleString("en-IN")} pcs`,
        `+${totals.stockIn.toLocaleString("en-IN")} pcs`,
        `−${totals.stockOut.toLocaleString("en-IN")} pcs`,
        `−${totals.offlineSales.toLocaleString("en-IN")} pcs`,
        `${totals.returned >= 0 ? "+" : "−"}${Math.abs(totals.returned).toLocaleString("en-IN")} pcs`,
        `−${totals.damaged.toLocaleString("en-IN")} pcs`,
        `${totals.currentStock.toLocaleString("en-IN")} pcs`,
        `${periodMovementRows.length} products`,
      ]);
    }

    const periodOfflineSales = (state.offlineSales ?? [])
      .filter(
        (o) =>
          (!rangeFrom || o.date >= rangeFrom) &&
          (!rangeTo || o.date <= rangeTo),
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.refNo.localeCompare(a.refNo));

    const offlineRows: (string | number)[][] = periodOfflineSales.map((o) => [
      o.recipientType === "staff" ? "Office Staff" : "Staff Reference",
      o.recipientType === "staff"
        ? o.staffName || "—"
        : o.referenceName || o.staffName || "—",
      `${o.productName} (${o.category})`,
      `−${o.quantity.toLocaleString("en-IN")} pcs`,
      o.recipientType === "staff_reference"
        ? `৳${Math.round(Number(o.amount) || 0).toLocaleString("en-IN")}`
        : "—",
    ]);

    if (periodOfflineSales.length > 0) {
      const totalOfflinePcs = periodOfflineSales.reduce((sum, o) => sum + o.quantity, 0);
      const totalRefAmount = periodOfflineSales.reduce(
        (sum, o) => sum + (o.recipientType === "staff_reference" ? Number(o.amount) || 0 : 0),
        0,
      );
      offlineRows.push([
        "TOTAL",
        "",
        "",
        `−${totalOfflinePcs.toLocaleString("en-IN")} pcs`,
        `৳${Math.round(totalRefAmount).toLocaleString("en-IN")}`,
      ]);
    }

    exportToPDF({
      filename: `stock-overview-${reportSlug}`,
      title: `Stock Overview — ${reportLabel} Report`,
      subtitle: periodInfo.subtitle,
      tableTitle: "Product Movements",
      headers: [
        "Product Name",
        "Opening",
        "Stock In",
        "Stock Out",
        "Offline Sales",
        "Returned",
        "Damaged",
        "Current Stock",
        "Status",
      ],
      rows: productRows,
      extraTables: [
        {
          title: "Offline Sales",
          headers: ["Type", "Name", "Product", "Qty", "Amount"],
          rows: offlineRows,
        },
      ],
      company: state.company,
      orientation: "portrait",
      hideHeaderMeta: true,
      footerPeriodLabel: pdfPeriodLabel,
    });
    toast.success(`Opened ${pdfPeriodLabel} Stock Overview PDF`);
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl lg:text-3xl">
            Stock Overview
          </h1>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{periodInfo.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="date"
                aria-label="Filter dashboard by date"
                value={selectedDate}
                onChange={(e) => onSelectDate(e.target.value)}
                className="h-9 w-[172px] rounded-full border bg-card/90 pl-8 pr-3 text-xs font-medium text-foreground shadow-xs outline-none transition hover:bg-card focus:border-primary sm:h-10 sm:text-sm"
              />
            </div>
            {selectedDate && (
              <button
                type="button"
                onClick={() => onSelectDate("")}
                title="Clear date filter"
                className="inline-flex h-9 items-center gap-1 rounded-full border bg-card/80 px-2.5 text-xs font-medium text-muted-foreground transition hover:bg-card hover:text-foreground sm:h-10"
              >
                <X className="size-3.5" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            )}
          </div>
          {canAccessPage(role, "reports") && (
            <button
              onClick={() => onNavigate("reports")}
              className="rounded-full border bg-card/80 px-3.5 py-2 text-xs font-medium transition hover:bg-card sm:px-4 sm:py-2.5 sm:text-sm"
            >
              All reports
            </button>
          )}
          <button
            onClick={handleExportReport}
            className="rounded-full bg-card px-4 py-2 text-xs font-medium shadow-sm transition hover:bg-accent sm:px-5 sm:py-2.5 sm:text-sm"
          >
            Export PDF
          </button>
        </div>
      </div>

      {/* KPI strip */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-6 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
        {kpiCards.map((k) => (
          <div key={k.label} className="card-surface min-w-0 p-3.5 sm:p-4 2xl:p-5">
            <p className="truncate text-[11px] text-muted-foreground sm:text-xs 2xl:text-sm">
              {k.label}
            </p>
            <div className="mt-1.5 flex flex-col gap-1 sm:mt-2">
              <p className="truncate text-base font-semibold tracking-tight tabular-nums sm:text-xl 2xl:text-2xl">
                {k.value}
              </p>
              <span
                className={`flex items-center gap-0.5 text-[11px] font-medium sm:text-xs ${
                  k.positive ? "text-success" : "text-peach"
                }`}
              >
                {k.positive ? (
                  <TrendingUp className="size-3 shrink-0 sm:size-3.5" />
                ) : (
                  <TrendingDown className="size-3 shrink-0 sm:size-3.5" />
                )}
                <span className="truncate">{k.delta}</span>
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Row 2: Stock In, Stock Out & Stock Mix by Category */}
      <div className="mt-4 grid gap-4 sm:mt-5 sm:gap-5 xl:grid-cols-[1.15fr_1.15fr_1fr]">
        <ProductMovementBarCard
          title="Stock In"
          items={stockInByType}
          totalPcs={totalStockInPcs}
          maxUnits={maxStockIn}
          period={period}
          emptyHint="Add products or record a Stock In to see per-product stock in quantities."
        />
        <ProductMovementBarCard
          title="Stock Out"
          items={stockOutByType}
          totalPcs={totalTopMovingPcs}
          maxUnits={maxTopMoving}
          period={period}
          emptyHint="Add products or record a Stock Out to see per-product stock out quantities."
        />

        {/* Stock Mix by Category Donut */}
        <section className="card-surface flex min-w-0 flex-col p-4 sm:p-6">
          <h2 className="text-base font-semibold tracking-tight sm:text-lg">
            Stock Mix by Category
          </h2>
          <div className="mt-5 flex flex-1 flex-col items-center gap-5 sm:mt-6 sm:flex-row sm:flex-wrap sm:gap-6">
            <CategoryDonut categories={categoryMix} totalStock={stockTotals.currentStock} />
            <ul className="w-full flex-1 space-y-3 sm:space-y-4">
              {categoryMix.map((c) => (
                <li key={c.name} className="flex items-center gap-2.5 text-xs sm:gap-3 sm:text-sm">
                  <span className={`size-2 shrink-0 rounded-full ${c.color}`} />
                  <div className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{c.name}</span>
                    <span className="block text-[11px] tabular-nums text-muted-foreground">
                      {c.pcs.toLocaleString("en-IN")} pcs
                    </span>
                  </div>
                  <span className="font-semibold tabular-nums">{c.pct}%</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-5 border-t pt-4 sm:mt-6 sm:pt-5">
            <button
              onClick={() => onNavigate("stock")}
              className="rounded-xl border px-4 py-2 text-xs font-medium shadow-sm transition hover:bg-accent sm:px-5 sm:text-sm"
            >
              View Stock Ledger
            </button>
          </div>
        </section>
      </div>

      {/* Row 2b: Booking Payments (Paid vs Due) */}
      <section className="card-surface mt-4 p-4 sm:mt-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight sm:text-lg">
            Booking Payments
          </h2>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-medium tabular-nums sm:px-3 sm:text-sm">
              Total {bookingSummary.total.toLocaleString("en-IN")} booking
              {bookingSummary.total === 1 ? "" : "s"}
            </span>
            {canAccessPage(role, "products") && (
              <button
                type="button"
                onClick={() => onNavigate("products")}
                className="rounded-full border bg-card px-3 py-1 text-xs font-medium shadow-2xs transition hover:bg-accent sm:px-3.5 sm:py-1.5 sm:text-sm"
              >
                Manage in Products
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          <div className="rounded-2xl bg-secondary/30 p-3.5 sm:p-4">
            <p className="text-xs font-medium text-muted-foreground">Total Bookings</p>
            <p className="mt-1.5 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
              {bookingSummary.total.toLocaleString("en-IN")}
            </p>
          </div>

          <div className="rounded-2xl bg-lime-soft/50 p-3.5 sm:p-4">
            <p className="text-xs font-medium text-success">Booking Paid</p>
            <p className="mt-1.5 text-xl font-semibold tracking-tight tabular-nums text-success sm:text-2xl">
              {bookingSummary.paidCount.toLocaleString("en-IN")}
            </p>
          </div>

          <div className="rounded-2xl bg-peach-soft/60 p-3.5 sm:p-4">
            <p className="text-xs font-medium text-peach">Booking Due</p>
            <p className="mt-1.5 text-xl font-semibold tracking-tight tabular-nums text-peach sm:text-2xl">
              {bookingSummary.dueCount.toLocaleString("en-IN")}
            </p>
          </div>
        </div>

        {bookingSummary.total > 0 && (
          <div className="mt-4">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-peach-soft">
              <div
                className="h-full rounded-full bg-success transition-all duration-500"
                style={{ width: `${bookingSummary.paidPct}%` }}
              />
            </div>
          </div>
        )}

        {bookingSummary.dueItems.length > 0 && (
          <div className="mt-4 border-t border-border/60 pt-3.5">
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              Upcoming / Due Bookings
            </p>
            <div className="flex flex-wrap gap-2">
              {bookingSummary.dueItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate("products")}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-peach/30 bg-peach-soft/40 px-3 py-1 text-xs transition hover:bg-peach-soft/70"
                >
                  <span className="font-mono font-semibold text-foreground">{item.code}</span>
                  <span className="text-foreground">{item.name}</span>
                  {item.bookingDate && (
                    <span className="text-muted-foreground">
                      · {formatDate(item.bookingDate)}
                    </span>
                  )}
                  <span className="rounded-full bg-peach/15 px-1.5 py-0.5 text-[10px] font-semibold text-peach">
                    Due
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Row 2c: Damaged, Product Return Graph, Exchange Graph (directly below Stock Out) */}
      <div className="mt-4 grid gap-4 sm:mt-5 sm:gap-5 lg:grid-cols-3">
        <ProductProgressCard
          title="Damaged"
          badge={`${totalProductDamages.toLocaleString("en-IN")} pcs`}
          onBadgeClick={canAccessPage(role, "damages") ? () => onNavigate("damages") : undefined}
          rows={productDamageRows}
          emptyText="No damaged stock recorded"
        />
        <ProductProgressCard
          title="Product Return"
          badge={`${totalProductReturns.toLocaleString("en-IN")} pcs`}
          onBadgeClick={canAccessPage(role, "returns") ? () => onNavigate("returns") : undefined}
          rows={productReturnRows}
          emptyText="No product returns recorded"
        />
        <ProductProgressCard
          title="Exchange"
          badge={`${totalProductExchanges.toLocaleString("en-IN")} pcs`}
          onBadgeClick={canAccessPage(role, "exchanges") ? () => onNavigate("exchanges") : undefined}
          rows={productExchangeRows}
          emptyText="No product exchanges recorded"
        />
      </div>

      {/* Row 3: Stock movement, Weekly Stock Out, Monthly Stock In */}
      <div className="mt-4 grid gap-4 sm:mt-5 sm:gap-5 lg:grid-cols-3">
        {/* Stock movement by product */}
        <section className="card-surface p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight sm:text-lg">Stock movement</h2>
            <button
              onClick={() => onNavigate("stock")}
              className="shrink-0 text-right text-lg font-semibold tracking-tight tabular-nums text-foreground transition hover:opacity-75 sm:text-2xl"
            >
              {stockTotals.currentStock.toLocaleString("en-IN")} in hand
            </button>
          </div>
          {productStockMovement.length === 0 ? (
            <div className="mt-4 flex h-40 flex-col items-center justify-center rounded-2xl bg-muted/60 p-4 text-center sm:mt-5">
              <p className="text-sm font-medium">No products in stock</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Add products to track per-product stock movement.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5 sm:mt-5 sm:space-y-3">
              {productStockMovement.map((item, idx) => {
                const tooltip = [
                  item.name,
                  `Opening: ${item.opening.toLocaleString("en-IN")} pcs`,
                  `Stock In: +${item.stockIn.toLocaleString("en-IN")} pcs`,
                  `Stock Out: −${item.stockOut.toLocaleString("en-IN")} pcs`,
                  `Returned: +${item.returned.toLocaleString("en-IN")} pcs`,
                  `Damaged: −${item.damaged.toLocaleString("en-IN")} pcs`,
                  `Current Stock: ${item.currentStock.toLocaleString("en-IN")} pcs`,
                ].join(" · ");
                const barWidth =
                  item.currentStock <= 0
                    ? 24
                    : Math.min(100, Math.max((item.currentStock / maxProductStock) * 100, 26));
                const BAR_PALETTE = [
                  "linear-gradient(90deg, #1b6b50 0%, #2b8a68 100%)",
                  "linear-gradient(90deg, #1e3a5f 0%, #2c5282 100%)",
                  "linear-gradient(90deg, #0f766e 0%, #14968c 100%)",
                  "linear-gradient(90deg, #3730a3 0%, #4f46e5 100%)",
                  "linear-gradient(90deg, #4d6b2a 0%, #6d913f 100%)",
                  "linear-gradient(90deg, #9a5b25 0%, #c07a3e 100%)",
                  "linear-gradient(90deg, #334155 0%, #475569 100%)",
                  "linear-gradient(90deg, #5b3e70 0%, #785593 100%)",
                ];
                const barBackground = item.isOut
                  ? "linear-gradient(90deg, #c2410c 0%, #ea580c 100%)"
                  : item.isLow
                    ? "linear-gradient(90deg, #d97706 0%, #f59e0b 100%)"
                    : (BAR_PALETTE[idx % BAR_PALETTE.length] ?? BAR_PALETTE[0]!);
                const stockLabel = `${item.currentStock.toLocaleString("en-IN")} pcs`;

                return (
                  <div key={item.name} title={tooltip}>
                    <div className="mb-1 flex items-baseline justify-between gap-2 text-xs sm:text-sm">
                      <span className="truncate font-medium text-foreground">{item.name}</span>
                      {(item.isOut || item.isLow) && (
                        <span className="shrink-0 text-[11px] font-semibold text-peach">
                          {item.isOut ? "Out of stock" : "Low stock"}
                        </span>
                      )}
                    </div>
                    <div className="h-6 overflow-hidden rounded-lg bg-muted/80">
                      <div
                        className="animate-bar-x flex h-full items-center justify-end rounded-lg px-2.5 text-[11px] font-semibold tabular-nums text-white shadow-xs transition-all duration-700"
                        style={{
                          width: `${barWidth}%`,
                          background: barBackground,
                          animationDelay: `${idx * 55}ms`,
                        }}
                      >
                        <span className="truncate">{stockLabel}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <LineCard
          title="Weekly Stock Out (pcs)"
          big={`${weeklyStockOut.total.toLocaleString("en-IN")} pcs`}
          delta={weeklyStockOut.delta.text}
          positive={weeklyStockOut.delta.positive}
          tone="lime"
          data={weeklyStockOut.values}
          labels={weeklyStockOut.labels}
          max={weeklyStockOut.maxVal}
          ticks={weeklyStockOut.ticks}
          footer={
            <div className="grid grid-cols-3 divide-x">
              {[
                [`${weeklyStockOut.lowest.val} pcs`, `Min · ${weeklyStockOut.lowest.label}`],
                [`${weeklyStockOut.average} pcs`, weeklyStockOut.avgLabel],
                [`${weeklyStockOut.highest.val} pcs`, `Peak · ${weeklyStockOut.highest.label}`],
              ].map(([val, meta]) => (
                <div key={meta} className="min-w-0 px-1.5 first:pl-0 sm:px-3">
                  <p className="truncate text-sm font-semibold tabular-nums sm:text-lg">{val}</p>
                  <p className="truncate text-[11px] text-muted-foreground sm:text-xs">{meta}</p>
                </div>
              ))}
            </div>
          }
        />

        <LineCard
          title="Monthly Stock In (pcs)"
          big={`${monthlyStockIn.latest.toLocaleString("en-IN")} pcs`}
          delta={monthlyStockIn.delta.text}
          positive={monthlyStockIn.delta.positive}
          tone="peach"
          data={monthlyStockIn.values}
          labels={monthlyStockIn.labels}
          max={monthlyStockIn.maxVal}
          ticks={monthlyStockIn.ticks}
          footer={
            <div className="grid grid-cols-2 divide-x">
              <div className="min-w-0 pr-3">
                <p className="truncate text-sm font-semibold tabular-nums sm:text-lg">
                  {monthlyStockIn.total.toLocaleString("en-IN")} pcs
                </p>
                <p className="truncate text-[11px] text-muted-foreground sm:text-xs">
                  {monthlyStockIn.footerLabel}
                </p>
              </div>
              <div className="min-w-0 pl-3">
                <p className="truncate text-sm font-semibold tabular-nums sm:text-lg">
                  {stockTotals.lowStockCount} items
                </p>
                <p className="truncate text-[11px] text-muted-foreground sm:text-xs">
                  Below reorder limit
                </p>
              </div>
            </div>
          }
        />
      </div>
    </div>
  );
}

const PROGRESS_BAR_PALETTE = [
  "linear-gradient(90deg, #1b6b50 0%, #2b8a68 100%)",
  "linear-gradient(90deg, #1e3a5f 0%, #2c5282 100%)",
  "linear-gradient(90deg, #0f766e 0%, #14968c 100%)",
  "linear-gradient(90deg, #3730a3 0%, #4f46e5 100%)",
  "linear-gradient(90deg, #4d6b2a 0%, #6d913f 100%)",
  "linear-gradient(90deg, #9a5b25 0%, #c07a3e 100%)",
  "linear-gradient(90deg, #334155 0%, #475569 100%)",
  "linear-gradient(90deg, #5b3e70 0%, #785593 100%)",
];

function ProductProgressCard({
  title,
  badge,
  onBadgeClick,
  rows,
  emptyText,
}: {
  title: string;
  badge: string;
  onBadgeClick?: (() => void) | undefined;
  rows: Array<{ name: string; value: number; alertLabel?: string | undefined }>;
  emptyText: string;
}) {
  const maxVal = Math.max(1, ...rows.map((r) => r.value));

  return (
    <section className="card-surface p-4 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold tracking-tight sm:text-lg">{title}</h2>
        {onBadgeClick ? (
          <button
            type="button"
            onClick={onBadgeClick}
            className="shrink-0 text-right text-lg font-semibold tracking-tight tabular-nums text-foreground transition hover:opacity-75 sm:text-2xl"
          >
            {badge}
          </button>
        ) : (
          <span className="shrink-0 text-right text-lg font-semibold tracking-tight tabular-nums text-foreground sm:text-2xl">
            {badge}
          </span>
        )}
      </div>
      {rows.length === 0 ? (
        <div className="mt-4 flex h-40 flex-col items-center justify-center rounded-2xl bg-muted/60 p-4 text-center sm:mt-5">
          <p className="text-sm font-medium">{emptyText}</p>
        </div>
      ) : (
        <div className="mt-4 space-y-2.5 sm:mt-5 sm:space-y-3">
          {rows.map((row, idx) => {
            const barWidth =
              row.value <= 0 ? 22 : Math.min(100, Math.max((row.value / maxVal) * 100, 26));
            const bg =
              row.alertLabel === "Out of stock"
                ? "linear-gradient(90deg, #c2410c 0%, #ea580c 100%)"
                : row.alertLabel === "Low stock"
                  ? "linear-gradient(90deg, #d97706 0%, #f59e0b 100%)"
                  : (PROGRESS_BAR_PALETTE[idx % PROGRESS_BAR_PALETTE.length] ??
                    PROGRESS_BAR_PALETTE[0]!);
            return (
              <div key={row.name} title={`${row.name}: ${row.value.toLocaleString("en-IN")} pcs`}>
                <div className="mb-1 flex items-baseline justify-between gap-2 text-xs sm:text-sm">
                  <span className="truncate font-medium text-foreground">{row.name}</span>
                  {row.alertLabel && (
                    <span className="shrink-0 text-[11px] font-semibold text-peach">
                      {row.alertLabel}
                    </span>
                  )}
                </div>
                <div className="h-6 overflow-hidden rounded-lg bg-muted/80">
                  <div
                    className="animate-bar-x flex h-full items-center justify-end rounded-lg px-2.5 text-[11px] font-semibold tabular-nums text-white shadow-xs transition-all duration-700"
                    style={{
                      width: `${barWidth}%`,
                      background: bg,
                      animationDelay: `${idx * 55}ms`,
                    }}
                  >
                    <span className="truncate">{row.value.toLocaleString("en-IN")} pcs</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function CategoryDonut({
  categories,
  totalStock,
}: {
  categories: Array<{ name: string; pct: number; stroke: string }>;
  totalStock: number;
}) {
  const r = 70;
  const c = 2 * Math.PI * r;
  let off = 0;

  return (
    <div className="relative size-36 shrink-0 sm:size-44">
      <svg viewBox="0 0 180 180" className="animate-donut-reveal -rotate-90">
        {categories.map((cat) => {
          const len = (cat.pct / 100) * c;
          const dash = Math.max(0, len - 2);
          const el = (
            <circle
              key={cat.name}
              cx="90"
              cy="90"
              r={r}
              fill="none"
              stroke={cat.stroke}
              strokeWidth="26"
              strokeDasharray={`${dash} ${c}`}
              strokeDashoffset={-off}
              className="transition-all duration-700 ease-out"
            />
          );
          off += len;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="text-lg font-semibold tracking-tight tabular-nums sm:text-2xl">
            {totalStock.toLocaleString("en-IN")}
          </p>
          <p className="text-[9px] uppercase tracking-[0.18em] text-muted-foreground sm:text-[10px]">
            Total pcs
          </p>
        </div>
      </div>
    </div>
  );
}

function LineCard({
  title,
  big,
  delta,
  positive,
  tone,
  data,
  labels,
  max,
  ticks,
  footer,
}: {
  title: string;
  big: string;
  delta: string;
  positive: boolean;
  tone: "lime" | "peach";
  data: number[];
  labels: string[];
  max: number;
  ticks: number[];
  footer: React.ReactNode;
}) {
  const W = 300;
  const H = 180;
  const safeMax = Math.max(1, max);
  const pts = data.map(
    (v, i) =>
      [
        20 + (i * (W - 40)) / Math.max(1, data.length - 1),
        H - Math.min(1, Math.max(0, v / safeMax)) * H,
      ] as const,
  );
  let d = `M${pts[0]![0]},${pts[0]![1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]!;
    const [x1, y1] = pts[i]!;
    const mx = (x0 + x1) / 2;
    d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
  }
  const area = `${d} L${pts[pts.length - 1]![0]},${H} L${pts[0]![0]},${H} Z`;
  const stroke = tone === "lime" ? "var(--sage)" : "var(--peach)";
  const fill = tone === "lime" ? "var(--lime)" : "var(--peach)";
  const id = `g-${tone}-${title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase()}`;

  return (
    <section className="card-surface flex min-w-0 flex-col p-4 sm:p-6">
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold tracking-tight sm:text-lg">{title}</h2>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-lg font-semibold tracking-tight tabular-nums sm:text-2xl">{big}</p>
          <p
            className={`flex items-center justify-end gap-0.5 text-xs font-medium sm:text-sm ${
              positive ? "text-success" : "text-peach"
            }`}
          >
            {positive ? (
              <ArrowUp className="size-3 sm:size-3.5" />
            ) : (
              <ArrowDown className="size-3 sm:size-3.5" />
            )}
            {delta}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-1 gap-2 sm:mt-5">
        <div className="flex flex-col-reverse justify-between pb-6 text-[10px] tabular-nums text-muted-foreground sm:text-xs">
          {ticks.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="min-h-[180px] w-full flex-1 overflow-visible"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={fill} stopOpacity="0.35" />
                <stop offset="1" stopColor={fill} stopOpacity="0" />
              </linearGradient>
            </defs>
            {ticks.map((t) => (
              <line
                key={t}
                x1="0"
                x2={W}
                y1={H - (t / safeMax) * H}
                y2={H - (t / safeMax) * H}
                stroke="var(--border)"
                strokeDasharray="3 3"
              />
            ))}
            <path d={area} fill={`url(#${id})`} className="animate-area-fade" />
            <path
              d={d}
              fill="none"
              stroke={stroke}
              strokeWidth="1.8"
              pathLength={1}
              className="animate-line-draw"
            />
            {pts.map(([x, y], i) => (
              <circle
                key={i}
                cx={x}
                cy={y}
                r="3.5"
                fill="var(--card)"
                stroke={stroke}
                strokeWidth="1.5"
                className="animate-dot-pop transition-transform duration-200 hover:scale-150"
                style={{ animationDelay: `${260 + i * 90}ms` }}
              />
            ))}
          </svg>
          <div className="mt-2 flex justify-between px-1 text-[10px] text-muted-foreground sm:px-2 sm:text-xs">
            {labels.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-4 border-t pt-4 sm:pt-5">{footer}</div>
    </section>
  );
}
