import { Link } from "@tanstack/react-router";
import { ArrowLeft, Eye, EyeOff, Lock, User } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useErp } from "@/store/erp-store";

export function AdminLogin({
  onLogin,
}: {
  onLogin: (username: string, password: string) => Promise<boolean>;
}) {
  const { state } = useErp();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const initials = (state.company.logoText || state.company.name.slice(0, 2) || "SR")
    .slice(0, 2)
    .toUpperCase();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const ok = await onLogin(username, password);
      if (!ok) setError("Incorrect username or password.");
    } catch {
      setError("Sign-in is unavailable in this browser. Please use a secure (https) connection.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="card-surface p-6 sm:p-8">
          <div className="flex flex-col items-center text-center">
            <img
              src={state.company.logoDataUrl || "/company-logo.png"}
              alt={state.company.name || initials}
              className="size-14 object-contain"
            />
            <h1 className="mt-4 text-xl font-semibold tracking-tight">Admin Panel</h1>
            <p className="mt-1 text-xs text-muted-foreground">{state.company.name}</p>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="admin-username">Username</Label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="admin-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  autoFocus
                  required
                  className="rounded-xl pl-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="admin-password">Password</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                  className="rounded-xl pl-9 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-xl bg-peach-soft px-3 py-2 text-xs text-peach">
                {error}
              </p>
            )}

            <Button type="submit" disabled={busy} className="w-full rounded-full">
              {busy ? "Signing in..." : "Sign in"}
            </Button>
          </form>
        </div>

        <Link
          to="/"
          className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Back to website
        </Link>
      </div>
    </div>
  );
}
