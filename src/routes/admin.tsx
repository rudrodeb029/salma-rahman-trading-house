import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { AdminLogin } from "@/components/layout/AdminLogin";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin Panel — Salma Rahman Trading House" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminGate,
});

function AdminGate() {
  const { status, login, logout } = useAuth();

  // Same markup on server and first client render, then swap once the session is known.
  if (status === "loading") {
    return <div className="min-h-screen bg-background" aria-busy="true" />;
  }

  if (status === "out") {
    return <AdminLogin onLogin={login} />;
  }

  return (
    <AppShell
      onLogout={() => {
        logout();
        toast.success("Logged out");
      }}
    />
  );
}
