import { useMemo, useState } from "react";
import { AlertTriangle, Download } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  calcBestMovingProducts,
  calcCourierSummary,
  calcDailyTotalsByDate,
  calcStockPeriodSummary,
} from "@/lib/calculations";
import { exportToPDF, formatDate, todayISO } from "@/lib/format";
import { useErp } from "@/store/erp-store";
import type { DailySectionTotals } from "@/types/erp";

type ReportTab =
  | "daily-movement"
  | "stock-report"
  | "top-moving"
  | "returns-damage"
  | "courier"
  | "offline-sales";

export function ReportsPage() {
  const { state, stockByProductId } = useErp();

  const [activeTab, setActiveTab] = useState<ReportTab>("daily-movement");
  const [selectedDate, setSelectedDate] = useState<string>(() => todayISO());
  const [movingPeriod, setMovingPeriod] = useState<"all" | "month" | "year">("all");
  const [courierFrom, setCourierFrom] = useState<string>("");
  const [courierTo, setCourierTo] = useState<string>("");
  const [selectedCourier, setSelectedCourier] = useState<string>("all");
  const [offlineFrom, setOfflineFrom] = useState<string>("");
  const [offlineTo, setOfflineTo] = useState<string>("");
  const [offlineType, setOfflineType] = useState<"all" | "staff" | "staff_reference">("all");

  const prodMap = useMemo(
    () => new Map(state.products.map((p) => [p.id, p])),
    [state.products],
  );

  // Latest activity date across stock in/out/returns/damages
  const latestActivityDate = useMemo(() => {
    const dates = [
      ...state.purchases.map((p) => p.date),
      ...state.sales.map((s) => s.date),
      ...(state.offlineSales ?? []).map((o) => o.date),
      ...state.returns.map((r) => r.date),
      ...state.damages.map((d) => d.date),
    ].sort();
    return dates[dates.length - 1] ?? todayISO();
  }, [state.purchases, state.sales, state.offlineSales, state.returns, state.damages]);

  // 1. Daily Stock Movement & All-Days Totals
  const dailyTotalsList = useMemo(() => calcDailyTotalsByDate(state), [state]);

  const closingStockOnSelectedDate = useMemo(() => {
    const exact = dailyTotalsList.find((d) => d.date === selectedDate);
    if (exact) return exact.closingStockOnDate;
    // dailyTotalsList is sorted newest first; find the latest date <= selectedDate
    const prior = dailyTotalsList.find((d) => d.date <= selectedDate);
    if (prior) return prior.closingStockOnDate;
    return state.products.reduce((sum, p) => sum + p.openingStock, 0);
  }, [dailyTotalsList, selectedDate, state.products]);

  const dailyGrandTotals = useMemo(() => {
    let stockInUnits = 0;
    let stockOutUnits = 0;
    let customerReturnsUnits = 0;
    let supplierReturnsUnits = 0;
    let damagedUnits = 0;
    let netMovement = 0;

    for (const row of dailyTotalsList) {
      stockInUnits += row.stockInUnits;
      stockOutUnits += row.stockOutUnits;
      customerReturnsUnits += row.customerReturnsUnits;
      supplierReturnsUnits += row.supplierReturnsUnits;
      damagedUnits += row.damagedUnits;
      netMovement += row.netMovement;
    }

    const latestClosing =
      dailyTotalsList[0]?.closingStockOnDate ??
      state.products.reduce((sum, p) => sum + p.openingStock, 0);

    return {
      stockInUnits,
      stockOutUnits,
      customerReturnsUnits,
      supplierReturnsUnits,
      damagedUnits,
      netMovement,
      latestClosing,
    };
  }, [dailyTotalsList, state.products]);

  const dailyData = useMemo(() => {
    const summary = calcStockPeriodSummary(state, { from: selectedDate, to: selectedDate });
    const stockInRows = state.purchases
      .filter((p) => p.date === selectedDate)
      .map((p) => ({
        ...p,
        productName: prodMap.get(p.productId)?.name ?? p.productId,
        productCode: prodMap.get(p.productId)?.code ?? "",
      }));
    const stockOutRows = state.sales
      .filter((s) => s.date === selectedDate)
      .map((s) => ({
        ...s,
        productName: prodMap.get(s.productId)?.name ?? s.productId,
        productCode: prodMap.get(s.productId)?.code ?? "",
      }));
    const returnRows = state.returns
      .filter((r) => r.date === selectedDate)
      .map((r) => ({
        ...r,
        productName: prodMap.get(r.productId)?.name ?? r.productId,
        productCode: prodMap.get(r.productId)?.code ?? "",
      }));
    const damageRows = state.damages
      .filter((d) => d.date === selectedDate)
      .map((d) => ({
        ...d,
        productName: prodMap.get(d.productId)?.name ?? d.productId,
        productCode: prodMap.get(d.productId)?.code ?? "",
      }));
    const offlineSalesRows = (state.offlineSales ?? []).filter((o) => o.date === selectedDate);

    return { summary, stockInRows, stockOutRows, returnRows, damageRows, offlineSalesRows };
  }, [state, selectedDate, prodMap]);

  // 2. Stock & Low Stock Report
  const stockReport = useMemo(() => {
    const rows = state.products.map((p) => {
      const st = stockByProductId[p.id];
      return {
        product: p,
        opening: st?.opening ?? p.openingStock,
        purchased: st?.purchased ?? 0,
        sold: st?.sold ?? 0,
        salesReturned: st?.salesReturned ?? 0,
        purchaseReturned: st?.purchaseReturned ?? 0,
        damaged: st?.damaged ?? 0,
        currentStock: st?.currentStock ?? p.openingStock,
        isLowStock: st?.isLowStock ?? false,
        isOutOfStock: st?.isOutOfStock ?? false,
      };
    });
    const totalUnits = rows.reduce((s, r) => s + r.currentStock, 0);
    const lowStockRows = rows.filter((r) => r.isLowStock);
    const outOfStockCount = rows.filter((r) => r.isOutOfStock).length;
    return { rows, totalUnits, lowStockRows, outOfStockCount };
  }, [state.products, stockByProductId]);

  // 3. Top Moving Products
  const topMovingData = useMemo(() => {
    const today = todayISO();
    const filter =
      movingPeriod === "month"
        ? { from: `${today.slice(0, 7)}-01`, to: `${today.slice(0, 7)}-31` }
        : movingPeriod === "year"
          ? { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` }
          : undefined;
    const ranked = calcBestMovingProducts(state, filter);

    const catMap = new Map<string, { category: string; unitsOut: number; netUnitsOut: number }>();
    for (const item of ranked) {
      const cur = catMap.get(item.category) ?? {
        category: item.category,
        unitsOut: 0,
        netUnitsOut: 0,
      };
      cur.unitsOut += item.unitsOut;
      cur.netUnitsOut += item.netUnitsOut;
      catMap.set(item.category, cur);
    }

    return {
      ranked,
      byCategory: Array.from(catMap.values()),
    };
  }, [state, movingPeriod]);

  // 4. Returns & Damage Loss Report
  const returnsDamageData = useMemo(() => {
    let returnPcs = 0;
    let damagedPcs = 0;

    const bySkuMap = new Map<
      string,
      {
        productId: string;
        code: string;
        name: string;
        returns: number;
        damaged: number;
      }
    >();

    const ensureSku = (productId: string) => {
      const existing = bySkuMap.get(productId);
      if (existing) return existing;
      const p = prodMap.get(productId);
      const entry = {
        productId,
        code: p?.code ?? productId,
        name: p ? p.name : productId,
        returns: 0,
        damaged: 0,
      };
      bySkuMap.set(productId, entry);
      return entry;
    };

    for (const r of state.returns) {
      if (r.type === "sales_return") {
        const row = ensureSku(r.productId);
        returnPcs += r.quantity;
        row.returns += r.quantity;
      }
    }

    for (const d of state.damages) {
      const row = ensureSku(d.productId);
      damagedPcs += d.quantity;
      row.damaged += d.quantity;
    }

    const bySku = Array.from(bySkuMap.values()).sort(
      (a, b) => b.damaged + b.returns - (a.damaged + a.returns),
    );

    const returnLogs = [...state.returns]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((r) => ({
        ...r,
        productName: prodMap.get(r.productId)?.name ?? r.productId,
        productCode: prodMap.get(r.productId)?.code ?? "",
      }));

    const damageLogs = [...state.damages]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((d) => ({
        ...d,
        productName: prodMap.get(d.productId)?.name ?? d.productId,
        productCode: prodMap.get(d.productId)?.code ?? "",
      }));

    return {
      returnPcs,
      damagedPcs,
      affectedSkus: bySku.length,
      bySku,
      returnLogs,
      damageLogs,
    };
  }, [state.returns, state.damages, prodMap]);

  // 5. Courier Dispatch Report
  const allCourierNames = useMemo(
    () => calcCourierSummary(state).byCourier.map((c) => c.courier),
    [state],
  );

  const courierData = useMemo(() => {
    const dateFilter =
      courierFrom || courierTo
        ? {
            from: courierFrom || undefined,
            to: courierTo || undefined,
          }
        : undefined;
    const raw = calcCourierSummary(state, dateFilter);
    const byCourier =
      selectedCourier === "all"
        ? raw.byCourier
        : raw.byCourier.filter((c) => c.courier === selectedCourier);
    const byDateAndCourier =
      selectedCourier === "all"
        ? raw.byDateAndCourier
        : raw.byDateAndCourier.filter((row) => row.courier === selectedCourier);

    const totalDispatchedUnits = byCourier.reduce((sum, c) => sum + c.totalUnits, 0);
    const totalDispatches = byCourier.reduce((sum, c) => sum + c.dispatchCount, 0);
    const topCourier = byCourier[0] ?? null;

    return {
      byCourier,
      byDateAndCourier,
      totalDispatchedUnits,
      totalDispatches,
      activeCouriers: byCourier.length,
      topCourier,
    };
  }, [state, courierFrom, courierTo, selectedCourier]);

  // 6. Offline Sales Report
  const offlineReportData = useMemo(() => {
    const all = (state.offlineSales ?? [])
      .filter((o) => {
        if (offlineFrom && o.date < offlineFrom) return false;
        if (offlineTo && o.date > offlineTo) return false;
        if (offlineType !== "all" && o.recipientType !== offlineType) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.refNo.localeCompare(a.refNo));

    let staffPcs = 0;
    let refPcs = 0;
    let refAmount = 0;
    for (const o of all) {
      if (o.recipientType === "staff") {
        staffPcs += o.quantity;
      } else {
        refPcs += o.quantity;
        refAmount += Number(o.amount) || 0;
      }
    }

    return {
      rows: all,
      totalPcs: staffPcs + refPcs,
      staffPcs,
      refPcs,
      refAmount,
    };
  }, [state.offlineSales, offlineFrom, offlineTo, offlineType]);

  const exportOfflineRowsPDF = (
    rowsToExport: typeof offlineReportData.rows,
    opts: { filename: string; title: string; subtitle: string; includeAmount: boolean },
  ) => {
    const totalPcs = rowsToExport.reduce((s, r) => s + r.quantity, 0);
    const totalRefAmount = rowsToExport.reduce(
      (s, r) => s + (r.recipientType === "staff_reference" ? Number(r.amount) || 0 : 0),
      0,
    );
    const headers = opts.includeAmount
      ? ["Date", "Ref No", "Type", "Name", "Product", "Qty (pcs)", "Amount", "Note"]
      : ["Date", "Ref No", "Office Staff", "Product", "Qty (pcs)", "Note"];

    const tableRows: (string | number)[][] =
      rowsToExport.length > 0
        ? rowsToExport.map((o) => {
            const person =
              o.recipientType === "staff"
                ? o.staffName || "—"
                : o.referenceName || o.staffName || "—";
            if (opts.includeAmount) {
              return [
                formatDate(o.date),
                o.refNo,
                o.recipientType === "staff" ? "Office Staff" : "Staff Reference",
                person,
                `${o.productName} (${o.category})`,
                `${o.quantity} pcs`,
                o.recipientType === "staff_reference"
                  ? `৳${Math.round(Number(o.amount) || 0).toLocaleString("en-IN")}`
                  : "—",
                o.note || "—",
              ];
            }
            return [
              formatDate(o.date),
              o.refNo,
              person,
              `${o.productName} (${o.category})`,
              `${o.quantity} pcs`,
              o.note || "—",
            ];
          })
        : [
            opts.includeAmount
              ? ["—", "No offline sales recorded", "", "", "", "0 pcs", "—", "—"]
              : ["—", "No office staff sales recorded", "", "", "0 pcs", "—"],
          ];

    tableRows.push(
      opts.includeAmount
        ? [
            "TOTAL",
            `${rowsToExport.length} record(s)`,
            "",
            "",
            "",
            `${totalPcs.toLocaleString("en-IN")} pcs`,
            `৳${Math.round(totalRefAmount).toLocaleString("en-IN")}`,
            "",
          ]
        : ["TOTAL", `${rowsToExport.length} record(s)`, "", "", `${totalPcs.toLocaleString("en-IN")} pcs`, ""],
    );

    const summary = opts.includeAmount
      ? [
          { label: "Total Records", value: String(rowsToExport.length) },
          { label: "Total Qty", value: `${totalPcs.toLocaleString("en-IN")} pcs` },
          {
            label: "Reference Amount",
            value: `৳${Math.round(totalRefAmount).toLocaleString("en-IN")}`,
            tone: "success" as const,
          },
        ]
      : [
          { label: "Total Records", value: String(rowsToExport.length) },
          { label: "Total Qty", value: `${totalPcs.toLocaleString("en-IN")} pcs` },
        ];

    exportToPDF({
      filename: opts.filename,
      title: opts.title,
      subtitle: opts.subtitle,
      headers,
      rows: tableRows,
      company: state.company,
      summary,
      orientation: "landscape",
    });
    toast.success(`Opened ${opts.title} PDF`);
  };

  const handleExportSelectedOfflineSalesPDF = () => {
    exportOfflineRowsPDF(dailyData.offlineSalesRows, {
      filename: `offline-sales-${selectedDate}`,
      title: `Offline Sales — ${formatDate(selectedDate)}`,
      subtitle: `${dailyData.offlineSalesRows.length} offline sale(s) recorded on ${formatDate(selectedDate)}`,
      includeAmount: true,
    });
  };

  const handleExportSelectedStockInPDF = () => {
    const totalQty = dailyData.stockInRows.reduce((s, r) => s + r.quantity, 0);
    exportToPDF({
      filename: `stock-in-${selectedDate}`,
      title: `Stock In — ${formatDate(selectedDate)}`,
      subtitle: `${dailyData.stockInRows.length} receipt(s) recorded on ${formatDate(selectedDate)}`,
      headers: ["Ref / Bill", "Product (CN Number)", "Quantity (pcs)", "Note"],
      rows: [
        ...(dailyData.stockInRows.length > 0
          ? dailyData.stockInRows.map((p) => [
              p.billNo,
              `${p.productName} (${p.productCode})`,
              `+${p.quantity}`,
              p.note ?? "—",
            ])
          : [["—", "No stock received on this date", "0", "—"]]),
        ["TOTAL", `${dailyData.stockInRows.length} receipt(s)`, `+${totalQty} pcs`, ""],
      ],
      company: state.company,
      summary: [
        { label: "Date", value: formatDate(selectedDate) },
        { label: "Receipts", value: String(dailyData.stockInRows.length) },
        { label: "Total Stock In", value: `+${totalQty} pcs`, tone: "success" },
      ],
      orientation: "landscape",
    });
    toast.success(`Opened Stock In PDF for ${formatDate(selectedDate)}`);
  };

  const handleExportSelectedStockOutPDF = () => {
    const totalQty = dailyData.stockOutRows.reduce((s, r) => s + r.quantity, 0);
    exportToPDF({
      filename: `stock-out-${selectedDate}`,
      title: `Stock Out — ${formatDate(selectedDate)}`,
      subtitle: `${dailyData.stockOutRows.length} dispatch(es) recorded on ${formatDate(selectedDate)}`,
      headers: ["Ref / Slip", "Product (CN Number)", "Courier", "Tracking ID", "Quantity (pcs)"],
      rows: [
        ...(dailyData.stockOutRows.length > 0
          ? dailyData.stockOutRows.map((s) => [
              s.invoiceNo,
              `${s.productName} (${s.productCode})`,
              s.courier?.trim() || "Direct Pickup",
              s.trackingNo?.trim() || "—",
              `-${s.quantity}`,
            ])
          : [["—", "No stock dispatched on this date", "—", "—", "0"]]),
        ["TOTAL", `${dailyData.stockOutRows.length} dispatch(es)`, "", "", `-${totalQty} pcs`],
      ],
      company: state.company,
      summary: [
        { label: "Date", value: formatDate(selectedDate) },
        { label: "Dispatches", value: String(dailyData.stockOutRows.length) },
        { label: "Total Stock Out", value: `-${totalQty} pcs` },
      ],
      orientation: "landscape",
    });
    toast.success(`Opened Stock Out PDF for ${formatDate(selectedDate)}`);
  };

  const handleExportSelectedReturnsPDF = () => {
    const returnIn = dailyData.returnRows
      .filter((r) => r.type === "sales_return")
      .reduce((s, r) => s + r.quantity, 0);
    const returnOut = dailyData.returnRows
      .filter((r) => r.type === "purchase_return")
      .reduce((s, r) => s + r.quantity, 0);
    const netRet = returnIn - returnOut;
    exportToPDF({
      filename: `returns-${selectedDate}`,
      title: `Returns — ${formatDate(selectedDate)}`,
      subtitle: `${dailyData.returnRows.length} return entry(s) recorded on ${formatDate(selectedDate)}`,
      headers: ["Type", "Original Ref", "Product (CN Number)", "Quantity (pcs)", "Reason"],
      rows: [
        ...(dailyData.returnRows.length > 0
          ? dailyData.returnRows.map((r) => [
              r.type === "sales_return" ? "Return In" : "Return Out",
              r.originalRef,
              `${r.productName} (${r.productCode})`,
              `${r.type === "sales_return" ? "+" : "-"}${r.quantity}`,
              r.reason,
            ])
          : [["—", "—", "No returns recorded on this date", "0", "—"]]),
        [
          "TOTAL",
          "",
          `${dailyData.returnRows.length} entry(s)`,
          `${netRet >= 0 ? "+" : ""}${netRet} pcs`,
          "",
        ],
      ],
      company: state.company,
      summary: [
        { label: "Date", value: formatDate(selectedDate) },
        { label: "Entries", value: String(dailyData.returnRows.length) },
        {
          label: "Net Returns",
          value: `${netRet >= 0 ? "+" : ""}${netRet} pcs`,
          tone: netRet >= 0 ? "success" : "default",
        },
      ],
      orientation: "landscape",
    });
    toast.success(`Opened Returns PDF for ${formatDate(selectedDate)}`);
  };

  const handleExportSelectedDamagedPDF = () => {
    const totalDmg = dailyData.damageRows.reduce((s, r) => s + r.quantity, 0);
    exportToPDF({
      filename: `damaged-${selectedDate}`,
      title: `Damaged / Lost Stock — ${formatDate(selectedDate)}`,
      subtitle: `${dailyData.damageRows.length} damage entry(s) recorded on ${formatDate(selectedDate)}`,
      headers: ["Date", "Product (CN Number)", "Quantity (pcs)", "Reason"],
      rows: [
        ...(dailyData.damageRows.length > 0
          ? dailyData.damageRows.map((d) => [
              formatDate(d.date),
              `${d.productName} (${d.productCode})`,
              `-${d.quantity}`,
              d.reason,
            ])
          : [[formatDate(selectedDate), "No damaged stock recorded on this date", "0", "—"]]),
        ["TOTAL", `${dailyData.damageRows.length} entry(s)`, `-${totalDmg} pcs`, ""],
      ],
      company: state.company,
      summary: [
        { label: "Date", value: formatDate(selectedDate) },
        { label: "Entries", value: String(dailyData.damageRows.length) },
        {
          label: "Total Damaged",
          value: `-${totalDmg} pcs`,
          tone: totalDmg > 0 ? "danger" : "default",
        },
      ],
      orientation: "portrait",
    });
    toast.success(`Opened Damaged / Lost PDF for ${formatDate(selectedDate)}`);
  };

  const handleExportSingleDayPDF = (day: DailySectionTotals) => {
    const dayPurchases = state.purchases.filter((p) => p.date === day.date);
    const daySales = state.sales.filter((s) => s.date === day.date);
    const dayReturns = state.returns.filter((r) => r.date === day.date);
    const dayDamages = state.damages.filter((d) => d.date === day.date);
    const netRet = day.customerReturnsUnits - day.supplierReturnsUnits;

    const rows: (string | number)[][] = [
      ...dayPurchases.map((p) => [
        "Stock In",
        p.billNo,
        `${prodMap.get(p.productId)?.name ?? p.productId} (${prodMap.get(p.productId)?.code ?? ""})`,
        `+${p.quantity} pcs`,
        p.note ?? "—",
      ]),
      ...daySales.map((s) => [
        "Stock Out",
        s.invoiceNo,
        `${prodMap.get(s.productId)?.name ?? s.productId} (${prodMap.get(s.productId)?.code ?? ""})`,
        `-${s.quantity} pcs`,
        s.courier?.trim() ? `${s.courier}${s.trackingNo ? ` (${s.trackingNo})` : ""}` : "Direct Pickup",
      ]),
      ...dayReturns.map((r) => [
        r.type === "sales_return" ? "Return In" : "Return Out",
        r.originalRef,
        `${prodMap.get(r.productId)?.name ?? r.productId} (${prodMap.get(r.productId)?.code ?? ""})`,
        `${r.type === "sales_return" ? "+" : "-"}${r.quantity} pcs`,
        r.reason,
      ]),
      ...dayDamages.map((d) => [
        "Damaged / Lost",
        "—",
        `${prodMap.get(d.productId)?.name ?? d.productId} (${prodMap.get(d.productId)?.code ?? ""})`,
        `-${d.quantity} pcs`,
        d.reason,
      ]),
      [
        "DAILY TOTAL",
        `In +${day.stockInUnits} / Out -${day.stockOutUnits}`,
        `Ret ${netRet >= 0 ? "+" : ""}${netRet} / Dmg -${day.damagedUnits}`,
        `${day.netMovement >= 0 ? "+" : ""}${day.netMovement} pcs`,
        `Closing: ${day.closingStockOnDate.toLocaleString("en-IN")} pcs`,
      ],
    ];

    exportToPDF({
      filename: `daily-totals-${day.date}`,
      title: `Daily Stock Totals — ${formatDate(day.date)}`,
      subtitle: "Complete per-section stock movement & closing balance in pcs",
      headers: ["Section", "Ref", "Product (CN Number)", "Qty", "Courier / Note"],
      rows,
      company: state.company,
      summary: [
        { label: "Stock In", value: `+${day.stockInUnits} pcs`, tone: "success" },
        { label: "Stock Out", value: `-${day.stockOutUnits} pcs` },
        { label: "Returns", value: `${netRet >= 0 ? "+" : ""}${netRet} pcs` },
        {
          label: "Damaged",
          value: `-${day.damagedUnits} pcs`,
          tone: day.damagedUnits > 0 ? "danger" : "default",
        },
        { label: "Closing Stock", value: `${day.closingStockOnDate.toLocaleString("en-IN")} pcs` },
      ],
      orientation: "landscape",
    });
    toast.success(`Opened Daily Totals PDF for ${formatDate(day.date)}`);
  };

  const handleExportCurrentPDF = () => {
    if (activeTab === "daily-movement") {
      const rows: (string | number)[][] = [
        ...dailyData.stockInRows.map((p) => [
          "Stock In",
          p.billNo,
          `${p.productName} (${p.productCode})`,
          `+${p.quantity} pcs`,
          p.note ?? "—",
        ]),
        ...dailyData.stockOutRows.map((s) => [
          "Stock Out",
          s.invoiceNo,
          `${s.productName} (${s.productCode})`,
          `-${s.quantity} pcs`,
          s.note ?? s.salesperson,
        ]),
        ...dailyData.returnRows.map((r) => [
          r.type === "sales_return" ? "Return In" : "Return Out",
          r.originalRef,
          `${r.productName} (${r.productCode})`,
          `${r.type === "sales_return" ? "+" : "-"}${r.quantity} pcs`,
          r.reason,
        ]),
        ...dailyData.damageRows.map((d) => [
          "Damaged",
          "—",
          `${d.productName} (${d.productCode})`,
          `-${d.quantity} pcs`,
          d.reason,
        ]),
      ];

      exportToPDF({
        filename: `daily-stock-movement-${selectedDate}`,
        title: `Daily Stock Movement — ${formatDate(selectedDate)}`,
        subtitle: "All stock in, stock out, returns, and damage quantities in pcs",
        headers: ["Type", "Ref / Bill", "Product (CN Number)", "Quantity", "Note / Reason"],
        rows: rows.length > 0 ? rows : [["No activity", "—", "—", "0 pcs", "—"]],
        company: state.company,
        summary: [
          { label: "Stock In", value: `+${dailyData.summary.stockIn} pcs`, tone: "success" },
          { label: "Stock Out", value: `-${dailyData.summary.stockOut} pcs` },
          {
            label: "Returns",
            value: `${dailyData.summary.customerReturns - dailyData.summary.supplierReturns >= 0 ? "+" : ""}${dailyData.summary.customerReturns - dailyData.summary.supplierReturns} pcs`,
          },
          {
            label: "Damaged",
            value: `${dailyData.summary.damaged} pcs`,
            tone: dailyData.summary.damaged > 0 ? "danger" : "default",
          },
        ],
        orientation: "landscape",
      });
      toast.success("Opened Daily Stock Movement PDF");
      return;
    }

    if (activeTab === "stock-report") {
      exportToPDF({
        filename: `stock-low-stock-report-${todayISO()}`,
        title: "Stock & Low Stock Report",
        subtitle: `${stockReport.rows.length} product(s) • ${stockReport.totalUnits.toLocaleString("en-IN")} total pcs in hand`,
        headers: [
          "CN Number",
          "Product",
          "Category",
          "Opening",
          "Stock In",
          "Stock Out",
          "Returns",
          "Damaged",
          "Current",
          "Limit",
          "Status",
        ],
        rows: stockReport.rows.map((r) => [
          r.product.code,
          r.product.name,
          r.product.category,
          r.opening,
          r.purchased,
          r.sold,
          r.salesReturned,
          r.damaged,
          r.currentStock,
          r.product.lowStockLimit,
          r.isOutOfStock ? "OUT OF STOCK" : r.isLowStock ? "LOW STOCK" : "OK",
        ]),
        company: state.company,
        summary: [
          { label: "Total Products", value: String(stockReport.rows.length) },
          { label: "Units in Hand", value: `${stockReport.totalUnits.toLocaleString("en-IN")} pcs` },
          {
            label: "Low Stock Products",
            value: String(stockReport.lowStockRows.length),
            tone: stockReport.lowStockRows.length > 0 ? "danger" : "success",
          },
        ],
        orientation: "landscape",
      });
      toast.success("Opened Stock & Low Stock PDF");
      return;
    }

    if (activeTab === "top-moving") {
      exportToPDF({
        filename: `top-moving-products-${movingPeriod}`,
        title: "Top Moving Products Report",
        subtitle: `Period: ${movingPeriod} • Ranked by net units dispatched (pcs)`,
        headers: [
          "Rank",
          "CN Number",
          "Product",
          "Category",
          "Units Out",
          "Returns",
          "Net Units Out",
        ],
        rows: topMovingData.ranked.map((item, idx) => [
          idx + 1,
          item.code,
          item.name,
          item.category,
          `${item.unitsOut} pcs`,
          `${item.unitsReturned} pcs`,
          `${item.netUnitsOut} pcs`,
        ]),
        company: state.company,
        orientation: "landscape",
      });
      toast.success("Opened Top Moving Products PDF");
      return;
    }

    if (activeTab === "courier") {
      const rangeSubtitle =
        courierFrom || courierTo
          ? `Date Range: ${courierFrom ? formatDate(courierFrom) : "Start"} to ${courierTo ? formatDate(courierTo) : "Latest"}`
          : "All recorded dates";
      const courierLabel = selectedCourier === "all" ? "All Couriers" : selectedCourier;

      exportToPDF({
        filename: `courier-dispatch-report-${todayISO()}`,
        title: "Courier Dispatch Report",
        subtitle: `${rangeSubtitle} • ${courierLabel} • Pure piece quantities`,
        headers: ["Date", "Courier", "Dispatches", "Products / CNs", "Total Qty Going (pcs)"],
        rows:
          courierData.byDateAndCourier.length > 0
            ? courierData.byDateAndCourier.map((r) => [
                formatDate(r.date),
                r.courier,
                r.dispatchCount,
                r.products.join(", "),
                `${r.totalUnits} pcs`,
              ])
            : [["—", "No dispatches in selected filter", 0, "—", "0 pcs"]],
        company: state.company,
        summary: [
          {
            label: "Total Dispatched",
            value: `${courierData.totalDispatchedUnits.toLocaleString("en-IN")} pcs`,
          },
          { label: "Total Dispatches", value: String(courierData.totalDispatches) },
          { label: "Active Couriers", value: String(courierData.activeCouriers) },
          {
            label: "Top Courier",
            value: courierData.topCourier
              ? `${courierData.topCourier.courier} (${courierData.topCourier.totalUnits} pcs)`
              : "—",
          },
        ],
        orientation: "landscape",
      });
      toast.success("Opened Courier Dispatch PDF");
      return;
    }

    if (activeTab === "offline-sales") {
      const rangeLabel =
        offlineFrom || offlineTo
          ? `${offlineFrom ? formatDate(offlineFrom) : "Start"} to ${offlineTo ? formatDate(offlineTo) : "Today"}`
          : "All recorded dates";
      exportOfflineRowsPDF(offlineReportData.rows, {
        filename: `offline-sales-report-${todayISO()}`,
        title: "Offline Sales Report",
        subtitle: `Office Staff & Reference sales • ${rangeLabel}`,
        includeAmount: offlineType !== "staff",
      });
      return;
    }

    exportToPDF({
      filename: `returns-damage-report-${todayISO()}`,
      title: "Returns & Damage Loss Report",
      subtitle: "Summary of returns and damaged pieces by CN Number",
      headers: ["CN Number", "Product", "Returns (pcs)", "Damaged (pcs)"],
      rows: returnsDamageData.bySku.map((r) => [
        r.code,
        r.name,
        r.returns,
        r.damaged,
      ]),
      company: state.company,
      summary: [
        { label: "Returns", value: `${returnsDamageData.returnPcs} pcs` },
        {
          label: "Damaged / Lost",
          value: `${returnsDamageData.damagedPcs} pcs`,
          tone: returnsDamageData.damagedPcs > 0 ? "danger" : "default",
        },
      ],
      orientation: "portrait",
    });
    toast.success("Opened Returns & Damage Loss PDF");
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl lg:text-3xl">
            Inventory Reports
          </h1>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Five pure stock, movement &amp; courier dispatch reports — all quantities in pieces, branded PDF ready.
          </p>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          <button
            onClick={handleExportCurrentPDF}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90 sm:gap-2 sm:px-5 sm:py-2.5 sm:text-sm"
          >
            <Download className="size-3.5 sm:size-4" />
            Export PDF
          </button>
        </div>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as ReportTab)}
        className="space-y-4 sm:space-y-5"
      >
        <div className="card-surface p-1.5 sm:p-2 print:hidden">
          <TabsList className="flex h-auto w-full flex-nowrap justify-start gap-1 overflow-x-auto bg-transparent p-0">
            <TabsTrigger
              value="daily-movement"
              className="shrink-0 rounded-xl px-3 py-2 text-xs sm:px-3.5 sm:text-sm"
            >
              1. Daily Stock Movement
            </TabsTrigger>
            <TabsTrigger
              value="stock-report"
              className="shrink-0 rounded-xl px-3 py-2 text-xs sm:px-3.5 sm:text-sm"
            >
              2. Stock &amp; Low Stock
            </TabsTrigger>
            <TabsTrigger
              value="top-moving"
              className="shrink-0 rounded-xl px-3 py-2 text-xs sm:px-3.5 sm:text-sm"
            >
              3. Top Moving Products
            </TabsTrigger>
            <TabsTrigger
              value="returns-damage"
              className="shrink-0 rounded-xl px-3 py-2 text-xs sm:px-3.5 sm:text-sm"
            >
              4. Returns &amp; Damage Loss
            </TabsTrigger>
            <TabsTrigger
              value="courier"
              className="shrink-0 rounded-xl px-3 py-2 text-xs sm:px-3.5 sm:text-sm"
            >
              5. Courier Dispatch
            </TabsTrigger>
            <TabsTrigger
              value="offline-sales"
              className="shrink-0 rounded-xl px-3 py-2 text-xs sm:px-3.5 sm:text-sm"
            >
              6. Offline Sales
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: DAILY STOCK MOVEMENT */}
        <TabsContent value="daily-movement" className="space-y-4 sm:space-y-5">
          <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
            <div>
              <h2 className="text-base font-semibold sm:text-lg">Daily Stock Movement</h2>
              <p className="text-xs text-muted-foreground sm:text-sm">
                Showing Stock In, Stock Out, Returns, and Damage for {formatDate(selectedDate)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="rounded-xl border bg-background px-3 py-2 text-xs outline-none sm:text-sm"
              />
              <button
                onClick={() => setSelectedDate(todayISO())}
                className="rounded-xl border bg-muted px-3 py-2 text-xs font-medium hover:bg-accent"
              >
                Today
              </button>
              {latestActivityDate !== selectedDate && (
                <button
                  onClick={() => setSelectedDate(latestActivityDate)}
                  className="rounded-xl bg-lime-soft px-3 py-2 text-xs font-medium hover:opacity-90"
                >
                  Latest ({formatDate(latestActivityDate)})
                </button>
              )}
            </div>
          </div>

          {/* 5-Card Selected-Day Totals Strip */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
            <div className="card-surface min-w-0 p-3.5 sm:p-5">
              <p className="truncate text-[11px] text-muted-foreground sm:text-xs">Stock In</p>
              <p className="mt-1.5 truncate text-lg font-semibold tabular-nums text-success sm:mt-2 sm:text-2xl">
                +{dailyData.summary.stockIn} pcs
              </p>
            </div>
            <div className="card-surface min-w-0 p-3.5 sm:p-5">
              <p className="truncate text-[11px] text-muted-foreground sm:text-xs">Stock Out</p>
              <p className="mt-1.5 truncate text-lg font-semibold tabular-nums sm:mt-2 sm:text-2xl">
                −{dailyData.summary.stockOut} pcs
              </p>
            </div>
            <div className="card-surface min-w-0 p-3.5 sm:p-5">
              <p className="truncate text-[11px] text-muted-foreground sm:text-xs">Returns</p>
              <p className="mt-1.5 truncate text-lg font-semibold tabular-nums text-success sm:mt-2 sm:text-2xl">
                {dailyData.summary.customerReturns - dailyData.summary.supplierReturns >= 0 ? "+" : "−"}
                {Math.abs(dailyData.summary.customerReturns - dailyData.summary.supplierReturns)} pcs
              </p>
            </div>
            <div className="card-surface min-w-0 p-3.5 sm:p-5">
              <p className="truncate text-[11px] text-muted-foreground sm:text-xs">Damaged</p>
              <p className="mt-1.5 truncate text-lg font-semibold tabular-nums text-destructive sm:mt-2 sm:text-2xl">
                −{dailyData.summary.damaged} pcs
              </p>
            </div>
            <div className="card-surface col-span-2 min-w-0 p-3.5 sm:p-5 lg:col-span-1">
              <p className="truncate text-[11px] text-muted-foreground sm:text-xs">Closing Stock</p>
              <p className="mt-1.5 truncate text-lg font-semibold tabular-nums sm:mt-2 sm:text-2xl">
                {closingStockOnSelectedDate.toLocaleString("en-IN")} pcs
              </p>
            </div>
          </div>

          {/* Selected-Day 4 Section Cards with Separate Export PDF Buttons */}
          <div className="grid gap-4 sm:gap-5 xl:grid-cols-2">
            {/* 1. Stock In on selectedDate */}
            <section className="card-surface overflow-hidden p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold sm:text-base">
                  Stock In on {formatDate(selectedDate)} ({dailyData.stockInRows.length})
                </h3>
                <button
                  type="button"
                  onClick={handleExportSelectedStockInPDF}
                  className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs font-medium shadow-sm transition hover:bg-accent print:hidden"
                >
                  <Download className="size-3.5" />
                  Export Stock In PDF
                </button>
              </div>
              {dailyData.stockInRows.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-muted/60 p-6 text-center text-xs text-muted-foreground sm:text-sm">
                  No stock received on {formatDate(selectedDate)}.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b text-[11px] uppercase text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-3">Ref</th>
                        <th className="py-2 px-3">Product</th>
                        <th className="py-2 pl-3 text-right">Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {dailyData.stockInRows.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2.5 pr-3 font-medium">{p.billNo}</td>
                          <td className="py-2.5 px-3">
                            {p.productName}{" "}
                            <span className="text-muted-foreground">({p.productCode})</span>
                          </td>
                          <td className="py-2.5 pl-3 text-right font-semibold tabular-nums text-success">
                            +{p.quantity} pcs
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t bg-muted/40 font-semibold">
                      <tr>
                        <td colSpan={2} className="py-2.5 pr-3">
                          Total Stock In
                        </td>
                        <td className="py-2.5 pl-3 text-right tabular-nums text-success">
                          +{dailyData.summary.stockIn} pcs
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </section>

            {/* 2. Stock Out on selectedDate */}
            <section className="card-surface overflow-hidden p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold sm:text-base">
                  Stock Out on {formatDate(selectedDate)} ({dailyData.stockOutRows.length})
                </h3>
                <button
                  type="button"
                  onClick={handleExportSelectedStockOutPDF}
                  className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs font-medium shadow-sm transition hover:bg-accent print:hidden"
                >
                  <Download className="size-3.5" />
                  Export Stock Out PDF
                </button>
              </div>
              {dailyData.stockOutRows.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-muted/60 p-6 text-center text-xs text-muted-foreground sm:text-sm">
                  No stock dispatched on {formatDate(selectedDate)}.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b text-[11px] uppercase text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-3">Ref</th>
                        <th className="py-2 px-2.5">Product</th>
                        <th className="py-2 px-2.5">Courier</th>
                        <th className="py-2 pl-2.5 text-right">Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {dailyData.stockOutRows.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2.5 pr-3 font-medium">{s.invoiceNo}</td>
                          <td className="py-2.5 px-2.5">
                            {s.productName}{" "}
                            <span className="text-muted-foreground">({s.productCode})</span>
                          </td>
                          <td className="py-2.5 px-2.5 text-muted-foreground">
                            {s.courier?.trim() || "Direct Pickup"}
                          </td>
                          <td className="py-2.5 pl-2.5 text-right font-semibold tabular-nums text-peach">
                            −{s.quantity} pcs
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t bg-muted/40 font-semibold">
                      <tr>
                        <td colSpan={3} className="py-2.5 pr-3">
                          Total Stock Out
                        </td>
                        <td className="py-2.5 pl-2.5 text-right tabular-nums text-peach">
                          −{dailyData.summary.stockOut} pcs
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </section>

            {/* 3. Returns on selectedDate */}
            <section className="card-surface overflow-hidden p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold sm:text-base">
                  Returns on {formatDate(selectedDate)} ({dailyData.returnRows.length})
                </h3>
                <button
                  type="button"
                  onClick={handleExportSelectedReturnsPDF}
                  className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs font-medium shadow-sm transition hover:bg-accent print:hidden"
                >
                  <Download className="size-3.5" />
                  Export Returns PDF
                </button>
              </div>
              {dailyData.returnRows.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-muted/60 p-6 text-center text-xs text-muted-foreground sm:text-sm">
                  No returns recorded on {formatDate(selectedDate)}.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b text-[11px] uppercase text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-3">Type</th>
                        <th className="py-2 px-3">Ref</th>
                        <th className="py-2 px-3">Product</th>
                        <th className="py-2 pl-3 text-right">Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {dailyData.returnRows.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2.5 pr-3 font-medium">
                            {r.type === "sales_return" ? "Return In" : "Return Out"}
                          </td>
                          <td className="py-2.5 px-3 text-muted-foreground">{r.originalRef}</td>
                          <td className="py-2.5 px-3">
                            {r.productName}{" "}
                            <span className="text-muted-foreground">({r.productCode})</span>
                          </td>
                          <td
                            className={`py-2.5 pl-3 text-right font-semibold tabular-nums ${
                              r.type === "sales_return" ? "text-success" : "text-peach"
                            }`}
                          >
                            {r.type === "sales_return" ? "+" : "−"}
                            {r.quantity} pcs
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t bg-muted/40 font-semibold">
                      <tr>
                        <td colSpan={3} className="py-2.5 pr-3">
                          Net Returns Impact
                        </td>
                        <td className="py-2.5 pl-3 text-right tabular-nums">
                          {dailyData.summary.customerReturns - dailyData.summary.supplierReturns >= 0
                            ? "+"
                            : "−"}
                          {Math.abs(
                            dailyData.summary.customerReturns - dailyData.summary.supplierReturns,
                          )}{" "}
                          pcs
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </section>

            {/* 4. Damaged / Lost on selectedDate */}
            <section className="card-surface overflow-hidden p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold sm:text-base">
                  Damaged / Lost on {formatDate(selectedDate)} ({dailyData.damageRows.length})
                </h3>
                <button
                  type="button"
                  onClick={handleExportSelectedDamagedPDF}
                  className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs font-medium shadow-sm transition hover:bg-accent print:hidden"
                >
                  <Download className="size-3.5" />
                  Export Damaged PDF
                </button>
              </div>
              {dailyData.damageRows.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-muted/60 p-6 text-center text-xs text-muted-foreground sm:text-sm">
                  No damaged or lost stock recorded on {formatDate(selectedDate)}.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b text-[11px] uppercase text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-3">Product</th>
                        <th className="py-2 px-3">Reason</th>
                        <th className="py-2 pl-3 text-right">Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {dailyData.damageRows.map((d) => (
                        <tr key={d.id}>
                          <td className="py-2.5 pr-3 font-medium">
                            {d.productName}{" "}
                            <span className="text-muted-foreground">({d.productCode})</span>
                          </td>
                          <td className="py-2.5 px-3 text-muted-foreground">{d.reason}</td>
                          <td className="py-2.5 pl-3 text-right font-semibold tabular-nums text-destructive">
                            −{d.quantity} pcs
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t bg-muted/40 font-semibold">
                      <tr>
                        <td colSpan={2} className="py-2.5 pr-3">
                          Total Damaged / Lost
                        </td>
                        <td className="py-2.5 pl-3 text-right tabular-nums text-destructive">
                          −{dailyData.summary.damaged} pcs
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </section>

            {/* 5. Offline Sales on selectedDate */}
            <section className="card-surface overflow-hidden p-4 sm:p-6 xl:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold sm:text-base">
                  Offline Sales on {formatDate(selectedDate)} ({dailyData.offlineSalesRows.length})
                </h3>
                <button
                  type="button"
                  onClick={handleExportSelectedOfflineSalesPDF}
                  className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs font-medium shadow-sm transition hover:bg-accent print:hidden"
                >
                  <Download className="size-3.5" />
                  Export Offline Sales PDF
                </button>
              </div>
              {dailyData.offlineSalesRows.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-muted/60 p-6 text-center text-xs text-muted-foreground sm:text-sm">
                  No offline sales recorded on {formatDate(selectedDate)}.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b text-[11px] uppercase text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-3">Ref No</th>
                        <th className="py-2 px-3">Type</th>
                        <th className="py-2 px-3">Name</th>
                        <th className="py-2 px-3">Product</th>
                        <th className="py-2 px-3 text-right">Qty</th>
                        <th className="py-2 pl-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {dailyData.offlineSalesRows.map((o) => (
                        <tr key={o.id}>
                          <td className="whitespace-nowrap py-2 pr-3 font-mono text-xs font-semibold">
                            {o.refNo}
                          </td>
                          <td className="whitespace-nowrap py-2 px-3">
                            {o.recipientType === "staff" ? "Office Staff" : "Staff Reference"}
                          </td>
                          <td className="whitespace-nowrap py-2 px-3 font-medium">
                            {o.recipientType === "staff"
                              ? o.staffName || "—"
                              : o.referenceName || o.staffName || "—"}
                          </td>
                          <td className="py-2 px-3">
                            {o.productName}{" "}
                            <span className="text-muted-foreground">({o.category})</span>
                          </td>
                          <td className="whitespace-nowrap py-2 px-3 text-right font-semibold tabular-nums">
                            {o.quantity} pcs
                          </td>
                          <td className="whitespace-nowrap py-2 pl-3 text-right font-semibold tabular-nums">
                            {o.recipientType === "staff_reference"
                              ? `৳${Math.round(Number(o.amount) || 0).toLocaleString("en-IN")}`
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* All Days Totals Summary Table */}
          <section className="card-surface overflow-hidden p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold">All Days Totals Summary</h3>
                <p className="text-xs text-muted-foreground">
                  Per-date stock totals across all recorded days with running closing stock
                </p>
              </div>
              <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium tabular-nums">
                {dailyTotalsList.length} active day(s)
              </span>
            </div>

            {dailyTotalsList.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-muted/60 p-6 text-center text-xs text-muted-foreground sm:text-sm">
                No stock movement dates recorded yet.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[740px] text-left text-xs sm:text-sm">
                  <thead className="border-b text-[11px] uppercase text-muted-foreground">
                    <tr>
                      <th className="py-2.5 pr-3">Date</th>
                      <th className="py-2.5 px-2.5 text-right">Stock In (+pcs)</th>
                      <th className="py-2.5 px-2.5 text-right">Stock Out (−pcs)</th>
                      <th className="py-2.5 px-2.5 text-right">Returns (±pcs)</th>
                      <th className="py-2.5 px-2.5 text-right">Damaged (−pcs)</th>
                      <th className="py-2.5 px-2.5 text-right">Net Change</th>
                      <th className="py-2.5 px-2.5 text-right">Closing Stock</th>
                      <th className="py-2.5 pl-2.5 text-right print:hidden">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y tabular-nums">
                    {dailyTotalsList.map((day) => {
                      const isSelected = day.date === selectedDate;
                      return (
                        <tr
                          key={day.date}
                          className={isSelected ? "bg-lime-soft/35" : "hover:bg-muted/40"}
                        >
                          <td className="whitespace-nowrap py-2.5 pr-3 font-medium">
                            {formatDate(day.date)}
                          </td>
                          <td className="py-2.5 px-2.5 text-right text-success">
                            {day.stockInUnits > 0 ? `+${day.stockInUnits}` : "—"}
                          </td>
                          <td className="py-2.5 px-2.5 text-right text-peach">
                            {day.stockOutUnits > 0 ? `−${day.stockOutUnits}` : "—"}
                          </td>
                          {(() => {
                            const netReturns = day.customerReturnsUnits - day.supplierReturnsUnits;
                            return (
                              <td
                                className={`py-2.5 px-2.5 text-right ${
                                  netReturns > 0
                                    ? "text-success"
                                    : netReturns < 0
                                      ? "text-peach"
                                      : "text-muted-foreground"
                                }`}
                              >
                                {netReturns > 0
                                  ? `+${netReturns}`
                                  : netReturns < 0
                                    ? `−${Math.abs(netReturns)}`
                                    : "—"}
                              </td>
                            );
                          })()}
                          <td className="py-2.5 px-2.5 text-right text-destructive">
                            {day.damagedUnits > 0 ? `−${day.damagedUnits}` : "—"}
                          </td>
                          <td
                            className={`py-2.5 px-2.5 text-right font-medium ${
                              day.netMovement > 0
                                ? "text-success"
                                : day.netMovement < 0
                                  ? "text-peach"
                                  : "text-muted-foreground"
                            }`}
                          >
                            {day.netMovement > 0
                              ? `+${day.netMovement}`
                              : day.netMovement < 0
                                ? `−${Math.abs(day.netMovement)}`
                                : "0"}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-semibold">
                            {day.closingStockOnDate.toLocaleString("en-IN")} pcs
                          </td>
                          <td className="whitespace-nowrap py-2.5 pl-2.5 text-right print:hidden">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedDate(day.date)}
                                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                                  isSelected
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "bg-card hover:bg-accent"
                                }`}
                              >
                                View
                              </button>
                              <button
                                type="button"
                                onClick={() => handleExportSingleDayPDF(day)}
                                className="inline-flex items-center gap-1 rounded-lg border bg-card px-2.5 py-1 text-[11px] font-medium transition hover:bg-accent"
                              >
                                <Download className="size-3" />
                                Export Day PDF
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="border-t-2 bg-muted/50 font-semibold tabular-nums">
                    <tr>
                      <td className="py-3 pr-3">Grand Totals</td>
                      <td className="py-3 px-2.5 text-right text-success">
                        +{dailyGrandTotals.stockInUnits.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-2.5 text-right text-peach">
                        −{dailyGrandTotals.stockOutUnits.toLocaleString("en-IN")}
                      </td>
                      {(() => {
                        const netGrandReturns =
                          dailyGrandTotals.customerReturnsUnits -
                          dailyGrandTotals.supplierReturnsUnits;
                        return (
                          <td
                            className={`py-3 px-2.5 text-right ${
                              netGrandReturns >= 0 ? "text-success" : "text-peach"
                            }`}
                          >
                            {netGrandReturns >= 0 ? "+" : "−"}
                            {Math.abs(netGrandReturns).toLocaleString("en-IN")}
                          </td>
                        );
                      })()}
                      <td className="py-3 px-2.5 text-right text-destructive">
                        −{dailyGrandTotals.damagedUnits.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-2.5 text-right">
                        {dailyGrandTotals.netMovement >= 0 ? "+" : "−"}
                        {Math.abs(dailyGrandTotals.netMovement).toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-2.5 text-right">
                        {dailyGrandTotals.latestClosing.toLocaleString("en-IN")} pcs
                      </td>
                      <td className="py-3 pl-2.5 print:hidden" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>
        </TabsContent>

        {/* TAB 2: STOCK & LOW STOCK REPORT */}
        <TabsContent value="stock-report" className="space-y-4 sm:space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <div className="card-surface p-3.5 sm:p-5">
              <p className="text-[11px] text-muted-foreground sm:text-xs">Total Products</p>
              <p className="mt-1.5 text-lg font-semibold tabular-nums sm:mt-2 sm:text-2xl">
                {stockReport.rows.length}
              </p>
            </div>
            <div className="card-surface p-3.5 sm:p-5">
              <p className="text-[11px] text-muted-foreground sm:text-xs">Total Units in Hand</p>
              <p className="mt-1.5 text-lg font-semibold tabular-nums sm:mt-2 sm:text-2xl">
                {stockReport.totalUnits.toLocaleString("en-IN")} pcs
              </p>
            </div>
            <div className="card-surface p-3.5 sm:p-5">
              <p className="text-[11px] text-muted-foreground sm:text-xs">Low-Stock Products</p>
              <p className="mt-1.5 text-lg font-semibold tabular-nums text-peach sm:mt-2 sm:text-2xl">
                {stockReport.lowStockRows.length}
              </p>
            </div>
            <div className="card-surface p-3.5 sm:p-5">
              <p className="text-[11px] text-muted-foreground sm:text-xs">Out-of-Stock Products</p>
              <p className="mt-1.5 text-lg font-semibold tabular-nums text-destructive sm:mt-2 sm:text-2xl">
                {stockReport.outOfStockCount}
              </p>
            </div>
          </div>

          {stockReport.lowStockRows.length > 0 && (
            <section className="card-surface border border-peach/30 bg-peach-soft/25 p-4 sm:p-6">
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-5 text-peach" />
                <h3 className="text-base font-semibold">Low-Stock Reorder List</h3>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {stockReport.lowStockRows.map((r) => (
                  <div key={r.product.id} className="rounded-2xl border bg-card p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-muted-foreground">
                        {r.product.code}
                      </span>
                      <span className="rounded-full bg-peach-soft px-2 py-0.5 text-[11px] font-semibold tabular-nums text-peach">
                        {r.currentStock} left (min {r.product.lowStockLimit})
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium">{r.product.name}</p>
                    <p className="text-xs text-muted-foreground">
                      Suggested restock: +
                      {Math.max(20, r.product.lowStockLimit * 2 - r.currentStock)} {r.product.unit}s
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="card-surface overflow-hidden p-4 sm:p-6">
            <h3 className="text-base font-semibold">Complete Product Stock Ledger</h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs sm:text-sm">
                <thead className="border-b text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2.5 pr-3">CN Number</th>
                    <th className="py-2.5 px-2.5">Product</th>
                    <th className="py-2.5 px-2.5">Category</th>
                    <th className="py-2.5 px-2 text-right">Opening</th>
                    <th className="py-2.5 px-2 text-right">In</th>
                    <th className="py-2.5 px-2 text-right">Out</th>
                    <th className="py-2.5 px-2 text-right">Returns</th>
                    <th className="py-2.5 px-2 text-right">Damaged</th>
                    <th className="py-2.5 px-2 text-right">Current</th>
                    <th className="py-2.5 px-2 text-right">Limit</th>
                    <th className="py-2.5 pl-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y tabular-nums">
                  {stockReport.rows.map((r) => (
                    <tr key={r.product.id}>
                      <td className="py-2.5 pr-3 font-mono text-xs">{r.product.code}</td>
                      <td className="py-2.5 px-2.5 font-medium">{r.product.name}</td>
                      <td className="py-2.5 px-2.5 text-muted-foreground">
                        {r.product.category}
                      </td>
                      <td className="py-2.5 px-2 text-right">{r.opening}</td>
                      <td className="py-2.5 px-2 text-right text-success">+{r.purchased}</td>
                      <td className="py-2.5 px-2 text-right text-peach">−{r.sold}</td>
                      <td className="py-2.5 px-2 text-right">
                        {r.salesReturned > 0 ? `+${r.salesReturned}` : "—"}
                      </td>
                      <td className="py-2.5 px-2 text-right text-destructive">
                        {r.damaged > 0 ? `−${r.damaged}` : "—"}
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold">{r.currentStock}</td>
                      <td className="py-2.5 px-2 text-right text-muted-foreground">
                        {r.product.lowStockLimit}
                      </td>
                      <td className="py-2.5 pl-2 text-right">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            r.isOutOfStock
                              ? "bg-destructive/15 text-destructive"
                              : r.isLowStock
                                ? "bg-peach-soft text-peach"
                                : "bg-lime-soft text-foreground"
                          }`}
                        >
                          {r.isOutOfStock ? "Out" : r.isLowStock ? "Low" : "OK"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </TabsContent>

        {/* TAB 3: TOP MOVING PRODUCTS */}
        <TabsContent value="top-moving" className="space-y-4 sm:space-y-5">
          <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
            <div>
              <h2 className="text-base font-semibold sm:text-lg">Top Moving Products</h2>
              <p className="text-xs text-muted-foreground sm:text-sm">
                Ranked by net units dispatched (Stock Out minus Returns)
              </p>
            </div>
            <div className="flex rounded-full bg-muted p-1 print:hidden">
              {(
                [
                  { id: "all", label: "All Time" },
                  { id: "month", label: "This Month" },
                  { id: "year", label: "This Year" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  onClick={() => setMovingPeriod(p.id)}
                  className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                    movingPeriod === p.id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:gap-5 xl:grid-cols-[1.5fr_1fr]">
            <section className="card-surface overflow-hidden p-4 sm:p-6">
              <h3 className="text-base font-semibold">Product Movement Ranking</h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="border-b text-[11px] uppercase text-muted-foreground">
                    <tr>
                      <th className="py-2.5 pr-2">#</th>
                      <th className="py-2.5 px-3">Product</th>
                      <th className="py-2.5 px-3">Category</th>
                      <th className="py-2.5 px-3 text-right">Units Out</th>
                      <th className="py-2.5 px-3 text-right">Returned</th>
                      <th className="py-2.5 pl-3 text-right">Net Out</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y tabular-nums">
                    {topMovingData.ranked.map((item, i) => (
                      <tr key={item.productId}>
                        <td className="py-2.5 pr-2 font-semibold text-muted-foreground">{i + 1}</td>
                        <td className="py-2.5 px-3">
                          <p className="font-medium">{item.name}</p>
                          <p className="text-xs text-muted-foreground">{item.code}</p>
                        </td>
                        <td className="py-2.5 px-3">{item.category}</td>
                        <td className="py-2.5 px-3 text-right">{item.unitsOut} pcs</td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground">
                          {item.unitsReturned > 0 ? `${item.unitsReturned} pcs` : "—"}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-semibold">
                          {item.netUnitsOut} pcs
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="card-surface flex flex-col p-4 sm:p-6">
              <h3 className="text-base font-semibold">Movement by Category (pcs)</h3>
              <div className="mt-4 h-56 w-full sm:h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topMovingData.byCategory}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(value: number) => `${value} pcs`} />
                    <Bar
                      dataKey="netUnitsOut"
                      name="Net Units Out"
                      fill="oklch(0.2 0.008 110)"
                      radius={[8, 8, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 divide-y border-t pt-3 text-xs sm:text-sm">
                {topMovingData.byCategory.map((c) => (
                  <div key={c.category} className="flex items-center justify-between py-2">
                    <span className="font-medium">{c.category}</span>
                    <span className="font-semibold tabular-nums">{c.netUnitsOut} pcs</span>
                  </div>
                ))}
              </div>
            </section>

            {/* 5. Offline Sales on selectedDate */}
            <section className="card-surface overflow-hidden p-4 sm:p-6 xl:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold sm:text-base">
                  Offline Sales on {formatDate(selectedDate)} ({dailyData.offlineSalesRows.length})
                </h3>
                <button
                  type="button"
                  onClick={handleExportSelectedOfflineSalesPDF}
                  className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs font-medium shadow-sm transition hover:bg-accent print:hidden"
                >
                  <Download className="size-3.5" />
                  Export Offline Sales PDF
                </button>
              </div>
              {dailyData.offlineSalesRows.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-muted/60 p-6 text-center text-xs text-muted-foreground sm:text-sm">
                  No offline sales recorded on {formatDate(selectedDate)}.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b text-[11px] uppercase text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-3">Ref No</th>
                        <th className="py-2 px-3">Type</th>
                        <th className="py-2 px-3">Name</th>
                        <th className="py-2 px-3">Product</th>
                        <th className="py-2 px-3 text-right">Qty</th>
                        <th className="py-2 pl-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {dailyData.offlineSalesRows.map((o) => (
                        <tr key={o.id}>
                          <td className="whitespace-nowrap py-2 pr-3 font-mono text-xs font-semibold">
                            {o.refNo}
                          </td>
                          <td className="whitespace-nowrap py-2 px-3">
                            {o.recipientType === "staff" ? "Office Staff" : "Staff Reference"}
                          </td>
                          <td className="whitespace-nowrap py-2 px-3 font-medium">
                            {o.recipientType === "staff"
                              ? o.staffName || "—"
                              : o.referenceName || o.staffName || "—"}
                          </td>
                          <td className="py-2 px-3">
                            {o.productName}{" "}
                            <span className="text-muted-foreground">({o.category})</span>
                          </td>
                          <td className="whitespace-nowrap py-2 px-3 text-right font-semibold tabular-nums">
                            {o.quantity} pcs
                          </td>
                          <td className="whitespace-nowrap py-2 pl-3 text-right font-semibold tabular-nums">
                            {o.recipientType === "staff_reference"
                              ? `৳${Math.round(Number(o.amount) || 0).toLocaleString("en-IN")}`
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </TabsContent>

        {/* TAB 4: RETURNS & DAMAGE LOSS REPORT */}
        <TabsContent value="returns-damage" className="space-y-4 sm:space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            <div className="card-surface p-3.5 sm:p-5">
              <p className="text-[11px] text-muted-foreground sm:text-xs">Returns</p>
              <p className="mt-1.5 text-lg font-semibold tabular-nums text-success sm:mt-2 sm:text-2xl">
                +{returnsDamageData.returnPcs} pcs
              </p>
            </div>
            <div className="card-surface p-3.5 sm:p-5">
              <p className="text-[11px] text-muted-foreground sm:text-xs">Damaged / Lost</p>
              <p className="mt-1.5 text-lg font-semibold tabular-nums text-destructive sm:mt-2 sm:text-2xl">
                −{returnsDamageData.damagedPcs} pcs
              </p>
            </div>
            <div className="card-surface col-span-2 p-3.5 sm:col-span-1 sm:p-5">
              <p className="text-[11px] text-muted-foreground sm:text-xs">Affected Products</p>
              <p className="mt-1.5 text-lg font-semibold tabular-nums sm:mt-2 sm:text-2xl">
                {returnsDamageData.affectedSkus}
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:gap-5 xl:grid-cols-2">
            {/* Recharts SKU Breakdown */}
            <section className="card-surface p-4 sm:p-6">
              <h3 className="text-base font-semibold">Returns &amp; Damage by CN Number (pcs)</h3>
              <div className="mt-4 h-56 w-full sm:h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={returnsDamageData.bySku.slice(0, 8)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="code" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(value: number) => `${value} pcs`} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar
                      dataKey="returns"
                      name="Returns"
                      fill="oklch(0.55 0.13 150)"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="damaged"
                      name="Damaged"
                      fill="oklch(0.6 0.2 27)"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* SKU Summary Table */}
            <section className="card-surface overflow-hidden p-4 sm:p-6">
              <h3 className="text-base font-semibold">Product Returns &amp; Damage Summary</h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="border-b text-[11px] uppercase text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 px-2 text-right">Returns</th>
                      <th className="py-2 pl-2 text-right">Damaged</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y tabular-nums">
                    {returnsDamageData.bySku.map((r) => (
                      <tr key={r.productId}>
                        <td className="py-2.5 pr-3">
                          <p className="font-medium">{r.name}</p>
                          <p className="font-mono text-[11px] text-muted-foreground">{r.code}</p>
                        </td>
                        <td className="py-2.5 px-2 text-right text-success">
                          {r.returns > 0 ? `+${r.returns}` : "—"}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-semibold text-destructive">
                          {r.damaged > 0 ? `−${r.damaged}` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 5. Offline Sales on selectedDate */}
            <section className="card-surface overflow-hidden p-4 sm:p-6 xl:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold sm:text-base">
                  Offline Sales on {formatDate(selectedDate)} ({dailyData.offlineSalesRows.length})
                </h3>
                <button
                  type="button"
                  onClick={handleExportSelectedOfflineSalesPDF}
                  className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs font-medium shadow-sm transition hover:bg-accent print:hidden"
                >
                  <Download className="size-3.5" />
                  Export Offline Sales PDF
                </button>
              </div>
              {dailyData.offlineSalesRows.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-muted/60 p-6 text-center text-xs text-muted-foreground sm:text-sm">
                  No offline sales recorded on {formatDate(selectedDate)}.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b text-[11px] uppercase text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-3">Ref No</th>
                        <th className="py-2 px-3">Type</th>
                        <th className="py-2 px-3">Name</th>
                        <th className="py-2 px-3">Product</th>
                        <th className="py-2 px-3 text-right">Qty</th>
                        <th className="py-2 pl-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {dailyData.offlineSalesRows.map((o) => (
                        <tr key={o.id}>
                          <td className="whitespace-nowrap py-2 pr-3 font-mono text-xs font-semibold">
                            {o.refNo}
                          </td>
                          <td className="whitespace-nowrap py-2 px-3">
                            {o.recipientType === "staff" ? "Office Staff" : "Staff Reference"}
                          </td>
                          <td className="whitespace-nowrap py-2 px-3 font-medium">
                            {o.recipientType === "staff"
                              ? o.staffName || "—"
                              : o.referenceName || o.staffName || "—"}
                          </td>
                          <td className="py-2 px-3">
                            {o.productName}{" "}
                            <span className="text-muted-foreground">({o.category})</span>
                          </td>
                          <td className="whitespace-nowrap py-2 px-3 text-right font-semibold tabular-nums">
                            {o.quantity} pcs
                          </td>
                          <td className="whitespace-nowrap py-2 pl-3 text-right font-semibold tabular-nums">
                            {o.recipientType === "staff_reference"
                              ? `৳${Math.round(Number(o.amount) || 0).toLocaleString("en-IN")}`
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </TabsContent>

        {/* TAB 5: COURIER DISPATCH */}
        <TabsContent value="courier" className="space-y-4 sm:space-y-5">
          {/* Filter bar */}
          <div className="card-surface flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-5 print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <label className="text-xs text-muted-foreground">From</label>
                <input
                  type="date"
                  value={courierFrom}
                  onChange={(e) => setCourierFrom(e.target.value)}
                  className="rounded-xl border bg-background px-2.5 py-1.5 text-xs outline-none sm:text-sm"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <label className="text-xs text-muted-foreground">To</label>
                <input
                  type="date"
                  value={courierTo}
                  onChange={(e) => setCourierTo(e.target.value)}
                  className="rounded-xl border bg-background px-2.5 py-1.5 text-xs outline-none sm:text-sm"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCourierFrom("");
                    setCourierTo("");
                  }}
                  className={`rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                    !courierFrom && !courierTo
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-muted hover:bg-accent"
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ym = todayISO().slice(0, 7);
                    setCourierFrom(`${ym}-01`);
                    setCourierTo(`${ym}-31`);
                  }}
                  className={`rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                    courierFrom === `${todayISO().slice(0, 7)}-01` &&
                    courierTo === `${todayISO().slice(0, 7)}-31`
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-muted hover:bg-accent"
                  }`}
                >
                  This Month
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const t = todayISO();
                    setCourierFrom(t);
                    setCourierTo(t);
                  }}
                  className={`rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                    courierFrom === todayISO() && courierTo === todayISO()
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-muted hover:bg-accent"
                  }`}
                >
                  Today
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs text-muted-foreground">Courier</label>
              <select
                value={selectedCourier}
                onChange={(e) => setSelectedCourier(e.target.value)}
                className="flex-1 rounded-xl border bg-background px-3 py-1.5 text-xs font-medium outline-none sm:flex-none sm:text-sm"
              >
                <option value="all">All Couriers</option>
                {allCourierNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 4 KPI Cards (clean, no bottom helper text) */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <div className="card-surface min-w-0 p-3.5 sm:p-5">
              <p className="truncate text-[11px] text-muted-foreground sm:text-xs">
                Total Products Dispatched
              </p>
              <p className="mt-1.5 truncate text-lg font-semibold tabular-nums sm:mt-2 sm:text-2xl">
                {courierData.totalDispatchedUnits.toLocaleString("en-IN")} pcs
              </p>
            </div>
            <div className="card-surface min-w-0 p-3.5 sm:p-5">
              <p className="truncate text-[11px] text-muted-foreground sm:text-xs">
                Total Dispatches
              </p>
              <p className="mt-1.5 truncate text-lg font-semibold tabular-nums sm:mt-2 sm:text-2xl">
                {courierData.totalDispatches}
              </p>
            </div>
            <div className="card-surface min-w-0 p-3.5 sm:p-5">
              <p className="truncate text-[11px] text-muted-foreground sm:text-xs">
                Active Couriers
              </p>
              <p className="mt-1.5 truncate text-lg font-semibold tabular-nums sm:mt-2 sm:text-2xl">
                {courierData.activeCouriers}
              </p>
            </div>
            <div className="card-surface min-w-0 p-3.5 sm:p-5">
              <p className="truncate text-[11px] text-muted-foreground sm:text-xs">Top Courier</p>
              <p className="mt-1.5 truncate text-base font-semibold tabular-nums sm:mt-2 sm:text-xl">
                {courierData.topCourier
                  ? `${courierData.topCourier.courier} (${courierData.topCourier.totalUnits} pcs)`
                  : "—"}
              </p>
            </div>
          </div>

          {/* Animated BarChart: Products Dispatched (pcs) by Courier */}
          <section className="card-surface p-4 sm:p-6">
            <h3 className="text-base font-semibold">Products Dispatched (pcs) by Courier</h3>
            {courierData.byCourier.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-muted/60 p-6 text-center text-xs text-muted-foreground sm:text-sm">
                No courier dispatches match the selected filter.
              </p>
            ) : (
              <div className="mt-4 h-56 w-full sm:h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={courierData.byCourier} layout="vertical" margin={{ left: 8, right: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="courier" width={125} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(value: number) => `${value} pcs`} />
                    <Bar
                      dataKey="totalUnits"
                      name="Dispatched (pcs)"
                      fill="oklch(0.2 0.008 110)"
                      radius={[0, 8, 8, 0]}
                      isAnimationActive
                      animationDuration={850}
                      animationEasing="ease-out"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Date-by-Date Courier Dispatch Table */}
          <section className="card-surface overflow-hidden p-4 sm:p-6">
            <h3 className="text-base font-semibold">Date-by-Date Courier Dispatch Log</h3>
            {courierData.byDateAndCourier.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-muted/60 p-6 text-center text-xs text-muted-foreground sm:text-sm">
                No courier dispatches recorded for this date range.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-xs sm:text-sm">
                  <thead className="border-b text-[11px] uppercase text-muted-foreground">
                    <tr>
                      <th className="py-2.5 pr-3">Date</th>
                      <th className="py-2.5 px-3">Courier</th>
                      <th className="py-2.5 px-3 text-right">Dispatches</th>
                      <th className="py-2.5 px-3">Products / CNs</th>
                      <th className="py-2.5 pl-3 text-right">Total Qty Going (pcs)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {courierData.byDateAndCourier.map((row) => (
                      <tr key={`${row.date}-${row.courier}`}>
                        <td className="whitespace-nowrap py-2.5 pr-3 font-medium">
                          {formatDate(row.date)}
                        </td>
                        <td className="whitespace-nowrap py-2.5 px-3 font-medium">{row.courier}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-muted-foreground">
                          {row.dispatchCount}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1">
                            {row.products.map((skuQty) => (
                              <span
                                key={skuQty}
                                className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] font-medium"
                              >
                                {skuQty}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="whitespace-nowrap py-2.5 pl-3 text-right font-semibold tabular-nums">
                          {row.totalUnits.toLocaleString("en-IN")} pcs
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </TabsContent>

        {/* TAB 6: OFFLINE SALES PDF REPORT */}
        <TabsContent value="offline-sales" className="space-y-4 sm:space-y-5">
          <div className="card-surface flex flex-col gap-3 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-base font-semibold sm:text-lg">Offline Sales Export PDF</h2>
              <p className="text-xs text-muted-foreground sm:text-sm">
                Export all Offline Sales, or export Office Staff and Reference Sales separately as PDF
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={() =>
                  exportOfflineRowsPDF(offlineReportData.rows, {
                    filename: `offline-sales-all-${todayISO()}`,
                    title: "Offline Sales Report (All)",
                    subtitle: `${offlineReportData.rows.length} record(s)`,
                    includeAmount: true,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90 sm:text-sm"
              >
                <Download className="size-3.5" />
                Export All PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  const staffOnly = offlineReportData.rows.filter(
                    (o) => o.recipientType === "staff",
                  );
                  exportOfflineRowsPDF(staffOnly, {
                    filename: `offline-sales-staff-${todayISO()}`,
                    title: "Office Staff Offline Sales Report",
                    subtitle: `${staffOnly.length} office staff record(s)`,
                    includeAmount: false,
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3.5 py-2 text-xs font-medium shadow-sm transition hover:bg-accent sm:text-sm"
              >
                <Download className="size-3.5" />
                Export Staff PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  const refOnly = offlineReportData.rows.filter(
                    (o) => o.recipientType === "staff_reference",
                  );
                  exportOfflineRowsPDF(refOnly, {
                    filename: `offline-sales-reference-${todayISO()}`,
                    title: "Reference Offline Sales Report",
                    subtitle: `${refOnly.length} reference record(s)`,
                    includeAmount: true,
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3.5 py-2 text-xs font-medium shadow-sm transition hover:bg-accent sm:text-sm"
              >
                <Download className="size-3.5" />
                Export Reference PDF
              </button>
            </div>
          </div>

          {/* Filters */}
          <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-3.5 sm:p-4 print:hidden">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: "All Types" },
                  { id: "staff", label: "Office Staff" },
                  { id: "staff_reference", label: "Staff Reference" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setOfflineType(t.id)}
                  className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    offlineType === t.id
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                aria-label="Offline sales from date"
                value={offlineFrom}
                onChange={(e) => setOfflineFrom(e.target.value)}
                className="rounded-xl border bg-background px-3 py-1.5 text-xs outline-none sm:text-sm"
              />
              <span className="text-xs text-muted-foreground">to</span>
              <input
                type="date"
                aria-label="Offline sales to date"
                value={offlineTo}
                onChange={(e) => setOfflineTo(e.target.value)}
                className="rounded-xl border bg-background px-3 py-1.5 text-xs outline-none sm:text-sm"
              />
              {(offlineFrom || offlineTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setOfflineFrom("");
                    setOfflineTo("");
                  }}
                  className="rounded-xl border bg-muted px-2.5 py-1.5 text-xs font-medium hover:bg-accent"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <div className="card-surface p-4">
              <p className="text-xs text-muted-foreground">Total Offline Qty</p>
              <p className="mt-1.5 text-xl font-semibold tabular-nums sm:text-2xl">
                {offlineReportData.totalPcs.toLocaleString("en-IN")} pcs
              </p>
            </div>
            <div className="card-surface p-4">
              <p className="text-xs text-muted-foreground">Office Staff Qty</p>
              <p className="mt-1.5 text-xl font-semibold tabular-nums sm:text-2xl">
                {offlineReportData.staffPcs.toLocaleString("en-IN")} pcs
              </p>
            </div>
            <div className="card-surface p-4">
              <p className="text-xs text-muted-foreground">Reference Qty</p>
              <p className="mt-1.5 text-xl font-semibold tabular-nums text-peach sm:text-2xl">
                {offlineReportData.refPcs.toLocaleString("en-IN")} pcs
              </p>
            </div>
            <div className="card-surface p-4">
              <p className="text-xs text-muted-foreground">Reference Amount</p>
              <p className="mt-1.5 text-xl font-semibold tabular-nums text-success sm:text-2xl">
                ৳{Math.round(offlineReportData.refAmount).toLocaleString("en-IN")}
              </p>
            </div>
          </div>

          {/* Preview Table */}
          <section className="card-surface overflow-hidden p-4 sm:p-6">
            <h3 className="text-base font-semibold">
              Offline Sales Records ({offlineReportData.rows.length})
            </h3>
            {offlineReportData.rows.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-muted/60 p-6 text-center text-xs text-muted-foreground sm:text-sm">
                No offline sales match the current filter.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-xs sm:text-sm">
                  <thead className="border-b text-[11px] uppercase text-muted-foreground">
                    <tr>
                      <th className="py-2.5 pr-3">Date</th>
                      <th className="py-2.5 px-3">Ref No</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Name</th>
                      <th className="py-2.5 px-3">Product</th>
                      <th className="py-2.5 px-3 text-right">Qty (pcs)</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 pl-3">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {offlineReportData.rows.map((o) => (
                      <tr key={o.id}>
                        <td className="whitespace-nowrap py-2.5 pr-3 text-muted-foreground">
                          {formatDate(o.date)}
                        </td>
                        <td className="whitespace-nowrap py-2.5 px-3 font-mono text-xs font-semibold">
                          {o.refNo}
                        </td>
                        <td className="whitespace-nowrap py-2.5 px-3">
                          {o.recipientType === "staff" ? "Office Staff" : "Staff Reference"}
                        </td>
                        <td className="whitespace-nowrap py-2.5 px-3 font-medium">
                          {o.recipientType === "staff"
                            ? o.staffName || "—"
                            : o.referenceName || o.staffName || "—"}
                        </td>
                        <td className="py-2.5 px-3">
                          {o.productName}{" "}
                          <span className="text-muted-foreground">({o.category})</span>
                        </td>
                        <td className="whitespace-nowrap py-2.5 px-3 text-right font-semibold tabular-nums">
                          {o.quantity} pcs
                        </td>
                        <td className="whitespace-nowrap py-2.5 px-3 text-right font-semibold tabular-nums">
                          {o.recipientType === "staff_reference"
                            ? `৳${Math.round(Number(o.amount) || 0).toLocaleString("en-IN")}`
                            : "—"}
                        </td>
                        <td className="py-2.5 pl-3 text-muted-foreground">{o.note || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </TabsContent>
      </Tabs>
    </div>
  );
}
