import { Link, createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  LogIn,
  MapPin,
  Package,
  Phone,
  Radio,
  Search,
  Sparkles,
  Truck,
} from "lucide-react";
import { formatDate } from "@/lib/format";
import { useErp } from "@/store/erp-store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Salma Rahman Trading House — Garments Wholesale & Retail" },
      {
        name: "description",
        content:
          "Salma Rahman Trading House — garments wholesale and retail, live courier tracking, and Dhaka showroom locations.",
      },
      { property: "og:title", content: "Salma Rahman Trading House" },
      {
        property: "og:description",
        content:
          "Salma Rahman Trading House — garments wholesale and retail, live courier tracking, and Dhaka showroom locations.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomePage,
});

const MARQUEE_ITEMS = [
  "T-Shirt Collection",
  "Drop Shoulder T-Shirt",
  "Polo Shirts",
  "Denim Pant",
  "Brand Pant",
  "Export Pant",
  "Local Pant",
  "Casual & Formal Shirts",
  "Sundarban Courier Dispatch",
  "Jononi Parcel Service",
  "Wholesale & Retail Garments",
  "Nationwide Delivery Across Bangladesh",
];

interface LocationSpot {
  id: string;
  name: string;
  badge: string;
  address: string;
  hours: string;
  phone: string;
  mapQuery: string;
  status: string;
}

function HomePage() {
  const { state } = useErp();
  const [trackingQuery, setTrackingQuery] = useState("");
  const [searchedQuery, setSearchedQuery] = useState("");
  const [activeLocationId, setActiveLocationId] = useState("showroom");

  const companyName = state.company.name || "Salma Rahman Trading House";
  const companyTagline =
    state.company.tagline || "Quality Garments Wholesale & Retail · Nationwide Dispatch";
  const companyAddress = state.company.address || "Gulistan & Islampur, Dhaka, Bangladesh";
  const companyPhone = state.company.phone || "+880 1700-000000";

  const locations = useMemo<LocationSpot[]>(
    () => [
      {
        id: "showroom",
        name: "Main Wholesale Showroom",
        badge: "Head Office",
        address: companyAddress,
        hours: "Sat – Thu · 10:00 AM – 8:30 PM",
        phone: companyPhone,
        mapQuery: companyAddress,
        status: "Live · Open for Wholesale & Retail",
      },
      {
        id: "dispatch",
        name: "Sundarban & Jononi Dispatch Hub",
        badge: "Courier Desk",
        address: "Motijheel & Gulistan Courier Point, Dhaka, Bangladesh",
        hours: "Daily · 11:00 AM – 9:00 PM",
        phone: companyPhone,
        mapQuery: "Gulistan, Dhaka, Bangladesh",
        status: "Live · Same-Day Parcel Booking",
      },
      {
        id: "warehouse",
        name: "Garment Stock & QC Warehouse",
        badge: "Inventory Hub",
        address: "Mirpur & Uttara Garment Zone, Dhaka, Bangladesh",
        hours: "Sat – Thu · 9:30 AM – 7:30 PM",
        phone: companyPhone,
        mapQuery: "Dhaka, Bangladesh",
        status: "Live · Quality Check & Packing",
      },
    ],
    [companyAddress, companyPhone],
  );

  const activeLocation: LocationSpot =
    locations.find((loc) => loc.id === activeLocationId) ?? locations[0]!;

  const recentRefs = useMemo(() => {
    return [...state.sales]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 4)
      .map((s) => s.invoiceNo);
  }, [state.sales]);

  const trackedSale = useMemo(() => {
    const q = searchedQuery.trim().toLowerCase();
    if (!q) return null;
    return (
      state.sales.find(
        (s) =>
          s.invoiceNo.toLowerCase() === q ||
          (s.trackingNo && s.trackingNo.toLowerCase() === q) ||
          s.invoiceNo.toLowerCase().includes(q),
      ) ?? null
    );
  }, [searchedQuery, state.sales]);

  const trackedProduct = useMemo(() => {
    if (!trackedSale) return null;
    return state.products.find((p) => p.id === trackedSale.productId) ?? null;
  }, [trackedSale, state.products]);

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchedQuery(trackingQuery.trim());
  };

  return (
    <div className="min-h-screen bg-[#0c0e0c] text-white selection:bg-lime selection:text-black">
      {/* Top Navbar */}
      <header className="fixed inset-x-0 top-0 z-50 border-b border-white/10 bg-black/45 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <a href="#top" className="flex items-center gap-3">
            <img
              src={state.company.logoDataUrl || "/company-logo.png"}
              alt={companyName}
              className="size-10 rounded-full border border-white/20 object-cover bg-white/95"
            />
            <div className="min-w-0 leading-tight">
              <p className="font-serif text-base font-semibold tracking-wide text-white sm:text-lg">
                {companyName}
              </p>
              <p className="hidden text-[11px] text-white/65 sm:block">
                Garments Wholesale &amp; Nationwide Dispatch
              </p>
            </div>
          </a>

          <nav className="hidden items-center gap-6 text-xs font-medium text-white/80 md:flex">
            <a href="#tracking" className="transition hover:text-lime">
              Live Tracking
            </a>
            <a href="#locations" className="transition hover:text-lime">
              Live Locations
            </a>
          </nav>

          <Link
            to="/admin"
            className="inline-flex items-center gap-2 rounded-full bg-lime px-4 py-2 text-xs font-semibold text-black shadow-sm transition hover:bg-lime/90 sm:px-5 sm:text-sm"
          >
            <LogIn className="size-3.5 sm:size-4" />
            Admin Login
          </Link>
        </div>
      </header>

      {/* Hero Section with Background Video + Sliding Text */}
      <section
        id="top"
        className="relative flex min-h-screen flex-col justify-between overflow-hidden pt-20"
      >
        {/* Full-bleed Background Video */}
        <div className="pointer-events-none absolute inset-0 z-0">
          <video
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            className="h-full w-full object-cover opacity-55"
          >
            <source
              src="https://videos.pexels.com/video-files/6069547/6069547-uhd_2560_1440_25fps.mp4"
              type="video/mp4"
            />
            <source
              src="https://videos.pexels.com/video-files/3205917/3205917-hd_1920_1080_25fps.mp4"
              type="video/mp4"
            />
          </video>
          {/* Ambient dark editorial gradient overlay */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/50 to-[#0c0e0c]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_25%,rgba(202,235,103,0.16),transparent_45%)]" />
        </div>

        {/* Hero Center Content */}
        <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col items-start justify-center px-4 py-16 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-lime/30 bg-lime/10 px-3.5 py-1.5 text-xs font-medium text-lime backdrop-blur-sm">
            <span className="relative flex size-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-lime" />
            </span>
            Live Dispatch &amp; Store Tracking Active · Dhaka, Bangladesh
          </div>

          <h1 className="mt-6 max-w-4xl font-serif text-4xl font-semibold leading-[1.08] tracking-tight text-white sm:text-6xl lg:text-7xl">
            {companyName}
          </h1>

          <p className="mt-5 max-w-2xl text-sm leading-relaxed text-white/75 sm:text-base lg:text-lg">
            {companyTagline}. Direct wholesale &amp; retail supply of T-Shirts, Drop Shoulder,
            Polo, Denim, Brand &amp; Export Pants, and Shirts with live Sundarban &amp; Jononi
            courier tracking across Bangladesh.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href="#tracking"
              className="inline-flex items-center gap-2 rounded-full bg-lime px-6 py-3 text-sm font-semibold text-black transition hover:bg-lime/90"
            >
              <Truck className="size-4" />
              Live Track Order
              <ArrowRight className="size-4" />
            </a>
            <a
              href="#locations"
              className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 py-3 text-sm font-medium text-white backdrop-blur-sm transition hover:bg-white/20"
            >
              <MapPin className="size-4 text-lime" />
              Live Locations
            </a>
          </div>
        </div>

        {/* Sliding Text Marquee */}
        <div className="relative z-10 border-y border-white/15 bg-black/60 py-3.5 backdrop-blur-md">
          <div className="overflow-hidden">
            <div className="animate-srth-marquee items-center gap-8">
              {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
                <div
                  key={`${item}-${idx}`}
                  className="flex shrink-0 items-center gap-3 text-xs font-medium uppercase tracking-[0.18em] text-white/90 sm:text-sm"
                >
                  <Sparkles className="size-3.5 text-lime" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Live Order & Courier Tracking Section */}
      <section id="tracking" className="relative z-10 mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur-sm sm:p-8 lg:p-10">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-lime">
                <Radio className="size-3.5" />
                Live Courier Tracking
              </div>
              <h2 className="mt-2 font-serif text-2xl font-semibold text-white sm:text-3xl lg:text-4xl">
                Track Your Shipment Live
              </h2>
              <p className="mt-1.5 max-w-xl text-xs text-white/65 sm:text-sm">
                Enter your Order Number or Courier Reference to check live dispatch status via
                Sundarban or Jononi Courier.
              </p>
            </div>
          </div>

          <form onSubmit={handleTrackSubmit} className="mt-6 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-white/50" />
              <input
                type="text"
                value={trackingQuery}
                onChange={(e) => setTrackingQuery(e.target.value)}
                placeholder="Enter Order Number (e.g., OUT-2026-001)..."
                className="h-12 w-full rounded-full border border-white/15 bg-black/50 pl-11 pr-4 text-sm text-white placeholder:text-white/40 outline-none transition focus:border-lime"
              />
            </div>
            <button
              type="submit"
              className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-lime px-7 text-sm font-semibold text-black transition hover:bg-lime/90"
            >
              <Truck className="size-4" />
              Track Now
            </button>
          </form>

          {recentRefs.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-white/60">
              <span>Quick test:</span>
              {recentRefs.map((ref) => (
                <button
                  key={ref}
                  type="button"
                  onClick={() => {
                    setTrackingQuery(ref);
                    setSearchedQuery(ref);
                  }}
                  className="cursor-pointer rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[11px] text-white/85 transition hover:border-lime/50 hover:text-lime"
                >
                  {ref}
                </button>
              ))}
            </div>
          )}

          {searchedQuery && (
            <div className="mt-6 rounded-2xl border border-white/10 bg-black/45 p-5">
              {trackedSale ? (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                    <div>
                      <p className="text-xs text-white/55">Order Reference</p>
                      <p className="font-mono text-lg font-semibold text-lime">
                        {trackedSale.invoiceNo}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-lime/15 px-3 py-1 text-xs font-semibold text-lime">
                        <CheckCircle2 className="size-3.5" />
                        Dispatched via {trackedSale.courier || "Sundarban"}
                      </span>
                      <span className="rounded-full border border-white/15 px-3 py-1 text-xs text-white/80">
                        {formatDate(trackedSale.date)}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                      <p className="text-[11px] uppercase tracking-wider text-white/50">Product</p>
                      <p className="mt-1 flex items-center gap-2 text-sm font-medium text-white">
                        <Package className="size-4 text-lime" />
                        {trackedProduct
                          ? `${trackedProduct.name} (${trackedProduct.code})`
                          : trackedSale.productId}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                      <p className="text-[11px] uppercase tracking-wider text-white/50">Quantity</p>
                      <p className="mt-1 text-sm font-semibold tabular-nums text-white">
                        {trackedSale.quantity} pcs
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                      <p className="text-[11px] uppercase tracking-wider text-white/50">
                        Courier / Tracking
                      </p>
                      <p className="mt-1 text-sm font-medium text-white">
                        {trackedSale.courier || "Sundarban"}
                        {trackedSale.trackingNo ? ` · ${trackedSale.trackingNo}` : ""}
                      </p>
                    </div>
                  </div>

                  {/* 4-Step Live Progress */}
                  <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-4">
                    {[
                      "Order Confirmed",
                      "QC & Packed",
                      `Handed to ${trackedSale.courier || "Courier"}`,
                      "Live In Transit",
                    ].map((step, index) => (
                      <div
                        key={step}
                        className="flex items-center gap-2 rounded-xl border border-lime/25 bg-lime/5 px-3 py-2 text-xs text-white/90"
                      >
                        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-lime text-[10px] font-bold text-black">
                          {index + 1}
                        </span>
                        <span className="truncate">{step}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-white/70">
                  No dispatch found matching{" "}
                  <span className="font-mono text-lime">{searchedQuery}</span>. Please check your
                  Order Number or call <span className="font-medium text-white">{companyPhone}</span>.
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Live Store & Warehouse Locations Section */}
      <section id="locations" className="relative z-10 mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-lime">
              <MapPin className="size-3.5" />
              Live Track Locations
            </div>
            <h2 className="mt-2 font-serif text-2xl font-semibold text-white sm:text-3xl lg:text-4xl">
              Showroom, Dispatch &amp; Warehouse Hubs
            </h2>
          </div>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(activeLocation.mapQuery)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-lime hover:underline sm:text-sm"
          >
            Open in Google Maps
            <ExternalLink className="size-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Location Cards */}
          <div className="space-y-3 lg:col-span-5">
            {locations.map((loc) => {
              const selected = loc.id === activeLocation.id;
              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => setActiveLocationId(loc.id)}
                  className={`w-full cursor-pointer rounded-2xl border p-5 text-left transition ${
                    selected
                      ? "border-lime bg-lime/10 shadow-lg shadow-lime/5"
                      : "border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-semibold text-white">{loc.name}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                        selected ? "bg-lime text-black" : "bg-white/10 text-white/75"
                      }`}
                    >
                      {loc.badge}
                    </span>
                  </div>
                  <p className="mt-2 flex items-start gap-2 text-xs text-white/75">
                    <MapPin className="mt-0.5 size-3.5 shrink-0 text-lime" />
                    <span>{loc.address}</span>
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/60">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="size-3 text-lime" />
                      {loc.hours}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="size-3 text-lime" />
                      {loc.phone}
                    </span>
                  </div>
                  <p className="mt-2.5 text-[11px] font-medium text-lime">{loc.status}</p>
                </button>
              );
            })}
          </div>

          {/* Live Map Preview */}
          <div className="overflow-hidden rounded-3xl border border-white/15 bg-black/50 lg:col-span-7">
            <iframe
              title={activeLocation.name}
              src={`https://maps.google.com/maps?q=${encodeURIComponent(activeLocation.mapQuery)}&t=&z=14&ie=UTF8&iwloc=&output=embed`}
              className="h-[340px] w-full border-0 lg:h-full lg:min-h-[420px]"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 bg-black/50">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-white/60 sm:flex-row sm:px-6 lg:px-8">
          <p>
            © {new Date().getFullYear()} {companyName}. All rights reserved.
          </p>
          <div className="flex items-center gap-5">
            <a href={`tel:${companyPhone}`} className="transition hover:text-white">
              {companyPhone}
            </a>
            <Link to="/admin" className="font-medium text-lime hover:underline">
              Admin Panel
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
