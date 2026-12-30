"use client";

import { useEffect, useState } from "react";
import { AdminLiveSync } from "@/components/providers/admin-live-sync";
import { useAppData } from "@/components/providers/app-data-provider";
import { Alert } from "@/components/ui/alert";
import { Button, buttonStyles } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { listHostMemberships } from "@/controllers/memberships-controller";
import { usePathname, useRouter } from "next/navigation";
import { AdminHeader } from "./admin-header";
import { AdminSidebar } from "./admin-sidebar";
import { MobileNavigation } from "./mobile-navigation";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const { error, workspaceAccessError, refreshSnapshotFromApi } = useAppData();
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (pathname.startsWith("/admin/platform")) return;
    if (workspaceAccessError) {
      router.replace("/auth/sign-up");
      return;
    }
    let cancelled = false;
    void listHostMemberships()
      .then((memberships) => {
        if (!cancelled && memberships.length === 0) {
          router.replace("/auth/sign-up");
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [workspaceAccessError, pathname, router]);

  useEffect(() => {
    document.documentElement.dataset.workspace = "host";
    return () => {
      delete document.documentElement.dataset.workspace;
    };
  }, []);

  return (
    <div data-workspace="host" className="min-h-screen">
      <AdminLiveSync />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-60 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:shadow-raised"
      >
        Skip to content
      </a>
      <aside
        className={
          sidebarOpen
            ? "fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-line transition-[width] duration-200 lg:flex lg:flex-col"
            : "fixed inset-y-0 left-0 z-30 hidden w-16 border-r border-line transition-[width] duration-200 lg:flex lg:flex-col"
        }
      >
        <AdminSidebar
          collapsed={!sidebarOpen}
          onToggleCollapse={() => setSidebarOpen((open) => !open)}
        />
      </aside>
      <MobileNavigation
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />
      <div
        className={
          sidebarOpen
            ? "transition-[padding] duration-200 lg:pl-60"
            : "transition-[padding] duration-200 lg:pl-16"
        }
      >
        <AdminHeader onOpenNavigation={() => setMobileOpen(true)} />
        <main
          id="main-content"
          tabIndex={-1}
          className="flex min-h-[calc(100vh-var(--m-header-height))] w-full flex-col"
        >
          {error ? (
            <div className="p-4 sm:px-6 lg:px-8">
              <Alert
                tone="danger"
                title="Could not sync workspace data"
                action={
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void refreshSnapshotFromApi().catch(() => {})
                    }
                  >
                    Retry
                  </Button>
                }
              >
                {error}
              </Alert>
            </div>
          ) : null}
          {workspaceAccessError ? (
            <div className="flex flex-1 items-center justify-center p-6 sm:p-10">
              <EmptyState
                icon={<ShieldAlert className="size-5" aria-hidden />}
                title={
                  workspaceAccessError.status === 403
                    ? "Workspace access denied"
                    : "Host workspace not found"
                }
                description={workspaceAccessError.message}
                action={
                  <Link
                    href="/auth/sign-up"
                    className={buttonStyles({
                      variant: "primary",
                      size: "sm",
                    })}
                  >
                    Become a host
                  </Link>
                }
              />
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
