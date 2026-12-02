"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ClipboardList,
  Database,
  FlaskConical,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Pill,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Stethoscope,
  Users,
  X,
} from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import BrandLogo from "@/components/common/BrandLogo";
import {
  getFirstAllowedHref,
  getNavKeyForPath,
  type NavPermissionKey,
} from "@/lib/permissions";
import { cn, getInitials } from "@/lib/utils";
import type { Patient } from "@/types";

interface NavItem {
  key: NavPermissionKey;
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeKey?: "pendingLabs" | "pendingPrescriptions" | "crisisVitals";
}

const COMMAND_NAV: NavItem[] = [
  { key: "overview", href: "/", label: "Command Center", icon: LayoutDashboard },
  { key: "patients", href: "/patients", label: "Patients", icon: Users },
  {
    key: "vitals",
    href: "/vitals",
    label: "Vitals & Triage",
    icon: Activity,
    badgeKey: "crisisVitals",
  },
  {
    key: "consultations",
    href: "/consultations",
    label: "Consultations",
    icon: Stethoscope,
  },
  {
    key: "labs",
    href: "/labs",
    label: "Laboratory",
    icon: FlaskConical,
    badgeKey: "pendingLabs",
  },
  {
    key: "pharmacy",
    href: "/pharmacy",
    label: "Pharmacy",
    icon: Pill,
    badgeKey: "pendingPrescriptions",
  },
];

const GOVERNANCE_NAV: NavItem[] = [
  { key: "users", href: "/users", label: "Staff & Roles", icon: ShieldCheck },
  {
    key: "audit",
    href: "/audit",
    label: "Audit & Records",
    icon: ClipboardList,
  },
  {
    key: "settings",
    href: "/settings",
    label: "System & Policy",
    icon: Settings,
  },
];

interface ShellMeta {
  badges: {
    pendingLabs: number;
    pendingPrescriptions: number;
    crisisVitals: number;
  };
  maintenanceMode: boolean;
  maintenanceMessage: string;
  dbLatencyMs: number;
}

export default function ControlShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isLoggedIn, isLoading, user, logout } = useAuthStore();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);

  useEffect(() => {
    if (!isLoading && !isLoggedIn) {
      router.replace("/login");
    }
  }, [isLoading, isLoggedIn, router]);

  const allowedNavs = useMemo(
    () => user?.allowedNavs ?? [],
    [user?.allowedNavs]
  );
  const currentNavKey = getNavKeyForPath(pathname);
  const isRouteAllowed =
    !currentNavKey || allowedNavs.includes(currentNavKey);

  // If landing on "/" without overview permission, auto-redirect to the user's first allowed module
  useEffect(() => {
    if (
      !isLoading &&
      isLoggedIn &&
      pathname === "/" &&
      !allowedNavs.includes("overview") &&
      allowedNavs.length > 0
    ) {
      router.replace(getFirstAllowedHref(allowedNavs));
    }
  }, [isLoading, isLoggedIn, pathname, allowedNavs, router]);

  const { data: meData } = useQuery<{ shellMeta?: ShellMeta }>({
    queryKey: ["shell-meta"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: isLoggedIn,
    refetchInterval: 45000,
  });

  const canSearchPatients = allowedNavs.includes("patients");

  const { data: searchPatients = [] } = useQuery<Patient[]>({
    queryKey: ["quick-patient-search", quickSearch],
    queryFn: async () => {
      if (!quickSearch.trim()) return [];
      const res = await fetch(
        `/api/patients?search=${encodeURIComponent(quickSearch.trim())}`
      );
      if (!res.ok) return [];
      return (await res.json()).data;
    },
    enabled: isLoggedIn && canSearchPatients && quickSearch.trim().length > 0,
  });

  if (isLoading || !isLoggedIn) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg">
        <div className="flex flex-col items-center gap-3">
          <BrandLogo size="lg" />
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <p className="font-mono text-xs text-ink-3">
            Verifying MediFlow Control session…
          </p>
        </div>
      </div>
    );
  }

  const shellMeta = meData?.shellMeta;
  const badges = shellMeta?.badges ?? {
    pendingLabs: 0,
    pendingPrescriptions: 0,
    crisisVitals: 0,
  };

  const visibleCommandNav = COMMAND_NAV.filter((n) =>
    allowedNavs.includes(n.key)
  );
  const visibleGovernanceNav = GOVERNANCE_NAV.filter((n) =>
    allowedNavs.includes(n.key)
  );

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleSignOut = async () => {
    await logout();
    router.replace("/login");
  };

  const renderNavSection = (label: string, items: NavItem[]) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-1">
        {!collapsed && (
          <div className="px-3 pt-2 pb-1 font-mono text-[10px] font-medium tracking-[0.14em] text-ink-4 uppercase">
            {label}
          </div>
        )}
        {items.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          const badgeCount = item.badgeKey
            ? Number(badges[item.badgeKey] ?? 0)
            : 0;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              title={collapsed ? item.label : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all",
                collapsed && "justify-center px-2",
                active
                  ? "bg-accent text-white shadow-sm"
                  : "text-ink-2 hover:bg-bg-2 hover:text-ink"
              )}
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0",
                  active ? "text-white" : "text-ink-3 group-hover:text-ink"
                )}
              />
              {!collapsed && (
                <span className="flex-1 truncate">{item.label}</span>
              )}
              {!collapsed && badgeCount > 0 && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 font-mono text-[10px] font-bold",
                    active
                      ? "bg-white/20 text-white"
                      : item.badgeKey === "crisisVitals"
                        ? "bg-status-crisis-bg text-status-crisis"
                        : "bg-accent/12 text-accent"
                  )}
                >
                  {badgeCount}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    );
  };

  const sidebarBody = (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          "flex h-16 shrink-0 items-center border-b border-border/70 px-3",
          collapsed ? "justify-center" : "justify-between"
        )}
      >
        {!collapsed && (
          <Link
            href={getFirstAllowedHref(allowedNavs)}
            className="flex items-center gap-2.5"
          >
            <BrandLogo size="sm" />
            <div>
              <div className="font-serif text-lg leading-none font-bold text-ink">
                MediFlow
              </div>
              <div className="mt-0.5 font-mono text-[10px] font-semibold tracking-widest text-accent uppercase">
                Control Tower
              </div>
            </div>
          </Link>
        )}
        {collapsed && <BrandLogo size="sm" />}

        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-bg-2 hover:text-ink lg:flex"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-3 hover:bg-bg-2 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
        {renderNavSection("Clinical Operations", visibleCommandNav)}
        {renderNavSection("System & Governance", visibleGovernanceNav)}
        {visibleCommandNav.length === 0 && visibleGovernanceNav.length === 0 && !collapsed && (
          <div className="rounded-xl border border-border/70 bg-bg/60 p-3 text-[11px] text-ink-3">
            No modules are assigned to your role yet.
          </div>
        )}
      </nav>

      <div className="shrink-0 space-y-2 border-t border-border/70 p-3">
        {!collapsed && (
          <div className="flex items-center justify-between rounded-xl border border-border/70 bg-bg/60 px-3 py-2">
            <div className="flex items-center gap-2">
              <Database className="h-3.5 w-3.5 text-status-normal" />
              <span className="font-mono text-[11px] font-medium text-ink-2">
                Neon DB
              </span>
            </div>
            <span className="font-mono text-[10px] font-semibold text-status-normal">
              {shellMeta?.dbLatencyMs
                ? `${shellMeta.dbLatencyMs}ms`
                : "Connected"}
            </span>
          </div>
        )}

        <div
          className={cn(
            "flex items-center rounded-xl border border-border/70 bg-bg/40 p-2",
            collapsed ? "justify-center" : "gap-2.5"
          )}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15 font-serif text-xs font-bold text-accent">
            {getInitials(user?.displayName || "Admin")}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold text-ink">
                {user?.displayName}
              </div>
              <div className="truncate font-mono text-[10px] text-ink-3 uppercase">
                {user?.role ?? "admin"} · @{user?.username}
              </div>
            </div>
          )}
          {!collapsed && (
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-status-high-bg hover:text-status-high"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-bg">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/35 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={cn(
          "fixed top-0 left-0 z-50 h-dvh w-64 border-r border-border bg-card shadow-lg transition-transform duration-200 lg:hidden",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {sidebarBody}
      </aside>

      <aside
        className={cn(
          "fixed top-0 left-0 z-40 hidden h-dvh border-r border-border bg-card transition-[width] duration-200 lg:block",
          collapsed ? "w-[72px]" : "w-[248px]"
        )}
      >
        {sidebarBody}
      </aside>

      <div
        className={cn(
          "flex min-h-screen min-w-0 flex-1 flex-col transition-[margin-left] duration-200",
          collapsed ? "lg:ml-[72px]" : "lg:ml-[248px]"
        )}
      >
        {shellMeta?.maintenanceMode && (
          <div className="border-b border-amber-300 bg-amber-50 px-6 py-2 text-xs font-semibold text-amber-900">
            Maintenance Mode Enabled: {shellMeta.maintenanceMessage}
          </div>
        )}

        <header className="sticky top-0 z-30 border-b border-border/80 bg-card/90 px-4 py-3 backdrop-blur-md sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-border bg-bg text-ink lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div>
                <h1 className="font-serif text-xl font-medium tracking-tight text-ink sm:text-2xl">
                  {title}
                </h1>
                {subtitle && <p className="text-xs text-ink-3">{subtitle}</p>}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {canSearchPatients && (
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-4" />
                  <input
                    type="text"
                    value={quickSearch}
                    onChange={(e) => setQuickSearch(e.target.value)}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                    placeholder="Jump to patient (name, OPD, phone)…"
                    className="w-56 rounded-xl border border-border bg-bg py-2 pr-3 pl-8 text-xs font-medium text-ink outline-none transition-all focus:w-72 focus:border-accent sm:w-64"
                  />
                  {searchFocused && quickSearch.trim().length > 0 && (
                    <div className="absolute right-0 left-0 z-50 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-border bg-card p-1.5 shadow-lg">
                      {searchPatients.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-ink-3">
                          No matching patient found
                        </div>
                      ) : (
                        searchPatients.slice(0, 8).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onMouseDown={() => {
                              setQuickSearch("");
                              router.push(`/patients/${p.id}`);
                            }}
                            className="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-bg-2"
                          >
                            <span className="font-bold text-ink">{p.name}</span>
                            <span className="font-mono text-[10px] text-ink-3">
                              {p.opdNumber || p.phone || "Chart"}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => queryClient.invalidateQueries()}
                title="Refresh live data"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-border bg-bg text-ink-2 transition-colors hover:bg-bg-2 hover:text-ink"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>

              {isRouteAllowed && actions}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {isRouteAllowed ? (
            children
          ) : (
            <div className="mx-auto mt-12 max-w-lg rounded-2xl border border-border bg-card p-8 text-center shadow-card">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-status-high-bg text-status-high">
                <Lock className="h-6 w-6" />
              </div>
              <h2 className="font-serif text-2xl font-medium text-ink">
                Access Restricted
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-ink-3">
                Your assigned role (
                <strong className="text-ink">{user?.role}</strong>) does not
                currently have permission to open{" "}
                <span className="font-mono">{pathname}</span>. Contact an
                administrator to update role permissions.
              </p>
              <div className="mt-6 flex justify-center gap-2.5">
                {allowedNavs.length > 0 && (
                  <Link
                    href={getFirstAllowedHref(allowedNavs)}
                    className="rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white hover:bg-accent-hover"
                  >
                    Go to Allowed Workspace
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="cursor-pointer rounded-xl border border-border px-4 py-2 text-xs font-bold text-ink-2 hover:bg-bg-2"
                >
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
