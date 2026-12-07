import { useEffect, useState } from "react";
import {
  Building2,
  Check,
  Download,
  ImagePlus,
  RotateCcw,
  Save,
  Shield,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { exportToPDF, todayISO } from "@/lib/format";
import { changeAdminCredentials, getAdminUsername } from "@/lib/auth";
import { getRoleMeta } from "@/lib/rbac";
import { useErp } from "@/store/erp-store";

export function SettingsPage() {
  const { state, updateCompany, resetDemoData, resetAllData } = useErp();

  const [name, setName] = useState(state.company.name);
  const [tagline, setTagline] = useState(state.company.tagline);
  const [logoText, setLogoText] = useState(state.company.logoText);
  const [logoDataUrl, setLogoDataUrl] = useState<string | undefined>(state.company.logoDataUrl);
  const [address, setAddress] = useState(state.company.address);
  const [phone, setPhone] = useState(state.company.phone);

  useEffect(() => {
    setName(state.company.name);
    setTagline(state.company.tagline);
    setLogoText(state.company.logoText);
    setLogoDataUrl(state.company.logoDataUrl);
    setAddress(state.company.address);
    setPhone(state.company.phone);
  }, [state.company]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      toast.error("Please choose an image smaller than 1.5 MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLogoDataUrl(reader.result);
        toast.success("Logo preview loaded â€” click Save Changes to apply");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCompany = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Company name is required");
      return;
    }
    updateCompany({
      name: name.trim(),
      tagline: tagline.trim(),
      logoText: logoText.trim().slice(0, 4).toUpperCase() || "SR",
      logoDataUrl,
      address: address.trim(),
      phone: phone.trim(),
    });
    toast.success("Company setup saved");
  };

  const handleResetDemo = () => {
    resetDemoData();
    toast.success("Demo data restored to initial state");
  };

  const handleResetAll = () => {
    resetAllData();
    toast.success("All inventory data has been reset to zero");
  };

  const [credUsername, setCredUsername] = useState("");
  const [credCurrent, setCredCurrent] = useState("");
  const [credNew, setCredNew] = useState("");

  useEffect(() => {
    setCredUsername(getAdminUsername());
  }, []);

  const handleChangeCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await changeAdminCredentials({
      currentPassword: credCurrent,
      newUsername: credUsername,
      newPassword: credNew,
    });
    if (result.ok) {
      setCredCurrent("");
      setCredNew("");
      toast.success("Admin login updated");
    } else {
      toast.error(result.error);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl lg:text-3xl">
            Settings
          </h1>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Company identity, branding, and Owner (Admin) access.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            exportToPDF({
              filename: `company-profile-rbac-${todayISO()}`,
              title: "Company Setup & Role Access Policy",
              subtitle: "Organization identity and inventory permission matrix",
              headers: ["Setting / Field", "Value"],
              rows: [
                ["Company Name", state.company.name],
                ["Tagline", state.company.tagline],
                ["Address", state.company.address],
                ["Phone", state.company.phone],
                ["Active Role", getRoleMeta(state.currentRole).label],
                ["Owner Access", getRoleMeta("owner").description],
              ],
              company: state.company,
              orientation: "portrait",
            });
            toast.success("Opened Company Setup & Access Policy PDF");
          }}
          className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3.5 py-2 text-xs font-medium shadow-sm transition hover:bg-accent sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm"
        >
          <Download className="size-3.5 sm:size-4" />
          Export PDF
        </button>
      </div>

      {/* Section 1: Company Setup */}
      <form onSubmit={handleSaveCompany} className="card-surface p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <div className="flex items-center gap-3">
            <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-lime-soft sm:size-10">
              <Building2 className="size-4 text-foreground sm:size-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold sm:text-lg">Company Setup</h2>
              <p className="text-xs text-muted-foreground">
                Shown in sidebar branding, dispatch slips, and PDF reports
              </p>
            </div>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90 sm:gap-2 sm:px-5 sm:py-2.5 sm:text-sm"
          >
            <Save className="size-3.5 sm:size-4" />
            Save Changes
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[240px_1fr]">
          {/* Logo Preview & Upload */}
          <div className="flex flex-col items-center justify-center rounded-2xl border bg-muted/40 p-4 text-center sm:p-5">
            {logoDataUrl ? (
              <div className="relative">
                <img
                  src={logoDataUrl}
                  alt="Company logo preview"
                  className="size-20 object-contain"
                />
                <button
                  type="button"
                  onClick={() => setLogoDataUrl(undefined)}
                  aria-label="Remove logo"
                  className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-destructive text-destructive-foreground shadow"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ) : (
              <div className="grid size-20 place-items-center rounded-2xl bar-dark shadow-md">
                <span className="text-2xl font-bold text-lime">
                  {(logoText || "SR").slice(0, 2)}
                </span>
              </div>
            )}
            <p className="mt-3 text-xs font-medium">{name || "Company Name"}</p>
            <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border bg-card px-3 py-1.5 text-xs font-medium shadow-sm transition hover:bg-accent">
              <ImagePlus className="size-3.5" />
              Upload Logo
              <input
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
              />
            </label>
          </div>

          {/* Fields */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Company Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="mt-1.5 w-full rounded-xl border bg-background px-3.5 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Tagline</label>
              <input
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="mt-1.5 w-full rounded-xl border bg-background px-3.5 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">
                Logo Initials (fallback)
              </label>
              <input
                value={logoText}
                onChange={(e) => setLogoText(e.target.value)}
                maxLength={4}
                className="mt-1.5 w-full rounded-xl border bg-background px-3.5 py-2 text-sm uppercase outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Phone</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1.5 w-full rounded-xl border bg-background px-3.5 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-muted-foreground">Shop / Warehouse Address</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1.5 w-full rounded-xl border bg-background px-3.5 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>
        </div>
      </form>

      {/* Section 2: Owner (Admin) Access */}
      <section className="card-surface p-4 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-peach-soft sm:size-10">
            <Shield className="size-4 text-peach sm:size-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold sm:text-lg">Owner (Admin) Access</h2>
            <p className="text-xs text-muted-foreground">{getRoleMeta(state.currentRole).description}</p>
          </div>
          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
            <Check className="size-3" /> Active
          </span>
        </div>

        <form onSubmit={handleChangeCredentials} className="mt-5 grid gap-3 border-t pt-4 sm:grid-cols-4">
          <input
            value={credUsername}
            onChange={(e) => setCredUsername(e.target.value)}
            placeholder="Admin username"
            autoComplete="username"
            required
            className="w-full rounded-xl border bg-background px-3.5 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
          <input
            type="password"
            value={credCurrent}
            onChange={(e) => setCredCurrent(e.target.value)}
            placeholder="Current password"
            autoComplete="current-password"
            required
            className="w-full rounded-xl border bg-background px-3.5 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
          <input
            type="password"
            value={credNew}
            onChange={(e) => setCredNew(e.target.value)}
            placeholder="New password (min 8)"
            autoComplete="new-password"
            required
            className="w-full rounded-xl border bg-background px-3.5 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
          <button
            type="submit"
            className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
          >
            Update login
          </button>
        </form>
      </section>

      {/* Section 3: Data Reset Controls */}
      <section className="card-surface flex flex-wrap items-center justify-between gap-4 p-4 sm:p-6">
        <div className="min-w-0">
          <h3 className="text-base font-semibold">Reset Inventory Data</h3>
          <p className="text-xs text-muted-foreground sm:text-sm">
            Clear all products, stock in/out, returns, exchanges, and damages, or restore the
            default Salma Rahman Trading House demo dataset.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-full border border-destructive bg-destructive px-4 py-2 text-xs font-medium text-destructive-foreground transition hover:bg-destructive/90 sm:px-5 sm:py-2.5 sm:text-sm"
              >
                <Trash2 className="size-3.5 sm:size-4" />
                Reset All Data
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent className="w-[calc(100vw-1.5rem)] max-w-md rounded-2xl">
              <AlertDialogHeader>
                <AlertDialogTitle>Reset all business data to zero?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will permanently clear all products, stock in, stock out, returns, exchanges,
                  and damaged records so you can start completely fresh. Company setup and login
                  credentials are kept. This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleResetAll}>
                  Yes, reset all data
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-full border border-destructive/30 bg-destructive/10 px-4 py-2 text-xs font-medium text-destructive transition hover:bg-destructive/20 sm:px-5 sm:py-2.5 sm:text-sm"
              >
                <RotateCcw className="size-3.5 sm:size-4" />
                Reset Demo Data
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent className="w-[calc(100vw-1.5rem)] max-w-md rounded-2xl">
              <AlertDialogHeader>
                <AlertDialogTitle>Reset all stock data to demo defaults?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will overwrite all local changes you made to products, stock movements,
                  returns, damages, and company settings. This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleResetDemo}>
                  Yes, restore demo data
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </section>
    </div>
  );
}
