import { useMemo } from "react";
import { ArrowDown, ArrowUp, TrendingDown, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { calcBestMovingProducts, calcStockPeriodSummary } from "@/lib/calculations";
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

export function DashboardPage({
  period,
  onNavigate,
}: {
  period: "Today" | "Month" | "Year";
  onNavigate: (page: PageId) => void;
}) {
  const { state, stockTotals, stockByProductId } = useErp();
  const role = state.currentRole;

  const refDate = useMemo(() => todayISO(), []);
  const periodInfo = useMemo(() => getPeriodRange(period, refDate), [period, refDate]);

  const periodSummary = useMemo(
    () => calcStockPeriodSummary(state, periodInfo.current),
    [state, periodInfo.current],
  );
  const prevSummary = useMemo(
    () => calcStockPeriodSummary(state, periodInfo.previous),
    [state, periodInfo.previous],
  );

  const topMoving = useMemo(() => {
    return calcBestMovingProducts(state, periodInfo.current).slice(0, 8);
  }, [state, periodInfo.current]);

  const totalTopMovingPcs = useMemo(
    () => topMoving.reduce((sum, item) => sum + item.netUnitsOut, 0),
    [topMoving],
  );
  const maxTopMoving = useMemo(
    () => Math.max(1, ...topMoving.map((b) => b.netUnitsOut)),
    [topMoving],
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

  // Weekly Stock Out trend (last 6 weeks up to refDate, pure pcs)
  const weeklyStockOut = useMemo(() => {
    const [yStr, mStr, dStr] = refDate.split("-");
    const end = new Date(Number(yStr) || 2026, (Number(mStr) || 11) - 1, Number(dStr) || 25);
    const buckets: Array<{ label: string; from: string; to: string; value: number }> = [];

    for (let i = 5; i >= 0; i--) {
      const bEnd = new Date(end);
      bEnd.setDate(end.getDate() - i * 7);
      const bStart = new Date(bEnd);
      bStart.setDate(bEnd.getDate() - 6);
      const fmt = (dt: Date) =>
        `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
      buckets.push({
        label: `W${6 - i}`,
        from: fmt(bStart),
        to: fmt(bEnd),
        value: 0,
      });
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
    const avgVal = Math.round(total / buckets.length);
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
      highest: { val: peakVal, label: buckets[peakIdx]?.label ?? "W6" },
      delta,
    };
  }, [state.sales, refDate]);

  // Monthly Stock In trend (last 6 months ending at refDate's month, pure pcs)
  const monthlyStockIn = useMemo(() => {
    const [yStr, mStr] = refDate.split("-");
    const baseYear = Number(yStr) || 2026;
    const baseMonth = (Number(mStr) || 11) - 1;

    const months: Array<{ key: string; label: string; value: number }> = [];
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(baseYear, baseMonth - i, 1);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
      months.push({ key, label: SHORT_MONTHS[dt.getMonth()] ?? key, value: 0 });
    }

    for (const pur of state.purchases) {
      const ym = pur.date.slice(0, 7);
      const bucket = months.find((m) => m.key === ym);
      if (bucket) bucket.value += pur.quantity;
    }

    const total = months.reduce((s, m) => s + m.value, 0);
    const values = months.map((m) => m.value);
    const maxVal = Math.max(30, Math.ceil(Math.max(...values, 1) / 30) * 30);
    const latest = months[months.length - 1]?.value ?? 0;
    const prev = months[months.length - 2]?.value ?? 0;
    const delta = formatDeltaPct(latest, prev);

    return {
      total,
      latest,
      values,
      labels: months.map((m) => m.label),
      maxVal,
      ticks: [0, Math.round(maxVal / 3), Math.round((maxVal * 2) / 3), maxVal],
      delta,
    };
  }, [state.purchases, refDate]);

  const productStockMovement = useMemo(() => {
    const byName = new Map<
      string,
      {
        name: string;
        opening: number;
        currentStock: number;
        stockIn: number;
        stockOut: number;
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
      const stockOut = summary?.sold ?? 0;
      const returned = summary?.salesReturned ?? 0;
      const damaged = summary?.damaged ?? 0;

      const existing = byName.get(key);
      if (existing) {
        existing.opening += opening;
        existing.currentStock += currentStock;
        existing.stockIn += stockIn;
        existing.stockOut += stockOut;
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
  }, [state.products, stockByProductId]);

  const maxProductStock = useMemo(
    () => Math.max(1, ...productStockMovement.map((p) => Math.max(0, p.currentStock))),
    [productStockMovement],
  );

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
        value: `+${periodSummary.customerReturns.toLocaleString("en-IN")} pcs`,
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
  }, [stockTotals, periodSummary, prevSummary]);

  const handleExportReport = () => {
    const rows: (string | number)[][] = [
      ["Period", period],
      ["Date Range", `${periodInfo.current.from ?? ""} to ${periodInfo.current.to ?? ""}`],
      ["Total Products", stockTotals.totalSkus],
      ["Current Stock in Hand", `${stockTotals.currentStock.toLocaleString("en-IN")} pcs`],
      ["Period Stock In", `${periodSummary.stockIn.toLocaleString("en-IN")} pcs`],
      ["Period Stock Out", `${periodSummary.stockOut.toLocaleString("en-IN")} pcs`],
      ["Period Customer Returns", `${periodSummary.customerReturns.toLocaleString("en-IN")} pcs`],
      ["Period Supplier Returns", `${periodSummary.supplierReturns.toLocaleString("en-IN")} pcs`],
      ["Period Damaged / Lost", `${periodSummary.damaged.toLocaleString("en-IN")} pcs`],
      ["Period Net Movement", `${periodSummary.netMovement >= 0 ? "+" : ""}${periodSummary.netMovement.toLocaleString("en-IN")} pcs`],
      ["Low-Stock Products", stockTotals.lowStockCount],
      ["Out-of-Stock Products", stockTotals.outOfStockCount],
    ];

    exportToPDF({
      filename: `stock-overview-${period.toLowerCase()}-${refDate}`,
      title: `Stock Overview — ${period} Summary`,
      subtitle: periodInfo.subtitle,
      headers: ["Inventory Metric", "Quantity"],
      rows,
      company: state.company,
      summary: kpiCards.map((k) => ({ label: k.label, value: k.value })),
      orientation: "portrait",
    });
    toast.success(`Opened ${period} Stock Overview PDF`);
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
      <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-6 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5">
        {kpiCards.map((k) => (
          <div key={k.label} className="card-surface min-w-0 p-3.5 sm:p-5">
            <p className="truncate text-[11px] text-muted-foreground sm:text-sm">{k.label}</p>
            <div className="mt-1.5 flex flex-col gap-1 sm:mt-2 sm:flex-row sm:items-end sm:justify-between">
              <p className="truncate text-base font-semibold tracking-tight tabular-nums sm:text-2xl">
                {k.value}
              </p>
              <span
                className={`flex items-center gap-0.5 text-[11px] font-medium sm:text-sm ${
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

      {/* Row 2: Top Moving Products & Stock Mix by Category */}
      <div className="mt-4 grid gap-4 sm:mt-5 sm:gap-5 xl:grid-cols-[1.7fr_1fr]">
        {/* Bar chart */}
        <section className="card-surface min-w-0 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight sm:text-lg">
              Top Moving Products
            </h2>
            <span className="rounded-full bg-lime-soft px-2.5 py-1 text-xs font-medium tabular-nums sm:px-3 sm:text-sm">
              Total {totalTopMovingPcs.toLocaleString("en-IN")} pcs
            </span>
          </div>

          {topMoving.length === 0 ? (
            <div className="mt-5 flex h-48 flex-col items-center justify-center rounded-2xl bg-muted/60 p-6 text-center sm:mt-6 sm:h-56">
              <p className="text-sm font-medium">No stock dispatched for this period</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Switch to Month or Year, or record a Stock Out to see live product movement.
              </p>
            </div>
          ) : (
            <>
              <div
                className="mt-5 grid h-44 items-end gap-1 sm:mt-6 sm:h-64 sm:gap-4"
                style={{ gridTemplateColumns: `repeat(${topMoving.length}, minmax(0, 1fr))` }}
              >
                {topMoving.map((p, i) => {
                  const pct = Math.max(12, Math.round((p.netUnitsOut / maxTopMoving) * 85));
                  return (
                    <div
                      key={p.productId}
                      className="flex h-full flex-col items-center justify-end"
                      title={`${p.name} (${p.code}) — ${p.netUnitsOut} pcs net out`}
                    >
                      <span className="mb-1 text-[10px] tabular-nums text-muted-foreground sm:mb-1.5 sm:text-[11px]">
                        {p.netUnitsOut}
                      </span>
                      <div
                        key={`${period}-${p.productId}-bar`}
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
                className="mt-2.5 grid gap-1 sm:mt-4 sm:gap-4"
                style={{ gridTemplateColumns: `repeat(${topMoving.length}, minmax(0, 1fr))` }}
              >
                {topMoving.map((p, i) => (
                  <div key={p.productId} className="flex min-w-0 flex-col items-center gap-1">
                    <span
                      title={`${p.name} (${p.code})`}
                      className={`rounded-md px-1 py-0.5 text-[9px] font-semibold sm:px-1.5 sm:py-1 sm:text-[10px] ${
                        AVATAR_TONES[i % AVATAR_TONES.length]
                      }`}
                    >
                      {getShortCode(p.code, p.name)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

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

      {/* Row 3: Stock movement, Weekly Stock Out, Monthly Stock In */}
      <div className="mt-4 grid gap-4 sm:mt-5 sm:gap-5 lg:grid-cols-3">
        {/* Stock movement by product */}
        <section className="card-surface p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight sm:text-lg">Stock movement</h2>
            <button
              onClick={() => onNavigate("stock")}
              className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium tabular-nums transition hover:bg-accent sm:px-3 sm:text-xs"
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
                const movementParts = [
                  `In +${item.stockIn.toLocaleString("en-IN")}`,
                  `Out −${item.stockOut.toLocaleString("en-IN")}`,
                ];
                if (item.returned > 0) {
                  movementParts.push(`Ret +${item.returned.toLocaleString("en-IN")}`);
                }
                if (item.damaged > 0) {
                  movementParts.push(`Dmg −${item.damaged.toLocaleString("en-IN")}`);
                }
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
                    ? 6
                    : Math.min(100, Math.max((item.currentStock / maxProductStock) * 100, 12));

                return (
                  <div key={item.name} title={tooltip}>
                    <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs sm:text-sm">
                      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                        <span className="truncate font-medium">{item.name}</span>
                        <span className="text-[11px] tabular-nums text-muted-foreground">
                          {movementParts.join(" · ")}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 text-xs tabular-nums ${
                          item.isOut || item.isLow
                            ? "font-medium text-peach"
                            : "text-muted-foreground"
                        }`}
                      >
                        {item.currentStock.toLocaleString("en-IN")} pcs
                        {item.isOut ? " · Out" : item.isLow ? " · Low" : ""}
                      </span>
                    </div>
                    <div className="h-5 overflow-hidden rounded-lg bg-muted">
                      <div
                        className={`animate-bar-x h-full rounded-lg transition-all duration-700 ${
                          item.isOut ? "bg-peach" : item.isLow ? "bar-lime" : "bar-dark"
                        }`}
                        style={{
                          width: `${barWidth}%`,
                          animationDelay: `${idx * 55}ms`,
                        }}
                      />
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
                [`${weeklyStockOut.average} pcs`, "Avg / week"],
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
                  6-month received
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
      <div className="mt-4 flex gap-2 sm:mt-5">
        <div className="flex h-[150px] flex-col-reverse justify-between text-[10px] tabular-nums text-muted-foreground sm:h-[180px] sm:text-xs">
          {ticks.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-[150px] w-full overflow-visible sm:h-[180px]"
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
      <div className="mt-auto border-t pt-4 sm:pt-5">{footer}</div>
    </section>
  );
}
