"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Bell,
  BookOpen,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileSearch,
  LayoutDashboard,
  Home,
  MessageSquare,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sliders,
  Sun,
  Users,
  Video,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { adminApi } from "@/lib/api/endpoints";
import type { AdminSessionMe } from "@/lib/api/types";
import { useAdminUi } from "@/components/providers/app-providers";
import { BrandEmblem, CelestialLotusWatermark } from "./brand-emblem";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: string;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, group: "Overview" },
  { href: "/users", label: "Users & Roles", icon: Users, group: "Management" },
  { href: "/courses", label: "Courses & Video", icon: BookOpen, group: "Management" },
  { href: "/live-classes", label: "Live Classes & Zoom", icon: Video, group: "Management" },
  { href: "/bookings", label: "Bookings & Calendar", icon: CalendarClock, group: "Management" },
  { href: "/commerce", label: "Commerce & Receipts", icon: CreditCard, group: "Management" },
  { href: "/payments", label: "Payments", icon: CreditCard, group: "Management" },
  { href: "/homepage", label: "Homepage Management", icon: Home, group: "Engagement" },
  { href: "/support-chat", label: "Student Support Chat", icon: MessageSquare, group: "Engagement" },
  { href: "/notifications", label: "Notifications", icon: Bell, group: "Engagement" },
  { href: "/customization", label: "App Customization", icon: Sliders, group: "Engagement" },
  { href: "/system-health", label: "System Health", icon: Activity, group: "Governance" },
  { href: "/audit-logs", label: "Audit Trail", icon: FileSearch, group: "Governance" },
];

const ROUTE_TITLES: Record<string, string> = {
  "/dashboard": "Platform Overview",
  "/users": "User Management",
  "/courses": "Courses & Video Studio",
  "/live-classes": "Live Classes & Zoom",
  "/bookings": "Consultation Bookings",
  "/payments": "Payments & Revenue",
  "/commerce": "Commerce & Receipts",
  "/homepage": "Homepage Management",
  "/support-chat": "Student Support Chat",
  "/notifications": "Notifications & Reminders",
  "/customization": "Application Customization",
  "/system-health": "System Health & Troubleshooting",
  "/audit-logs": "Immutable Audit Trail",
};

export function AdminShell({
  session,
  children,
}: {
  session: AdminSessionMe;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme, toast, triggerStepUp } = useAdminUi();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  const currentTitle =
    ROUTE_TITLES[pathname] ??
    NAV_ITEMS.find((item) => pathname.startsWith(item.href))?.label ??
    "Super Admin";

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await adminApi.logout();
      toast("Signed out securely.", "info");
      router.replace("/login?reason=SESSION_LOGGED_OUT");
      router.refresh();
    } catch {
      router.replace("/login");
    } finally {
      setSigningOut(false);
    }
  };

  const groups = ["Overview", "Management", "Engagement", "Governance"];

  const renderNavLinks = (isCollapsed: boolean) => (
    <nav aria-label="Super Admin navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {groups.map((group) => {
        const items = NAV_ITEMS.filter((i) => i.group === group);
        return (
          <div key={group}>
            {!isCollapsed && (
              <p className="mb-2 px-3 text-[10px] font-bold tracking-[0.18em] uppercase text-[var(--text-muted)]">
                {group}
              </p>
            )}
            <ul className="space-y-1">
              {items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      title={isCollapsed ? item.label : undefined}
                      className={cn(
                        "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-gold)]",
                        active
                          ? "bg-[#42144f] text-[#fff9ed] shadow-sm dark:bg-[#d8a83e] dark:text-[#24182a]"
                          : "text-[var(--text-primary)] hover:bg-[var(--bg-muted)]",
                        isCollapsed && "justify-center px-2",
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4.5 w-4.5 shrink-0",
                          active
                            ? "text-[#f6e7ba] dark:text-[#24182a]"
                            : "text-[#42144f] dark:text-[#d8a83e]",
                        )}
                        aria-hidden="true"
                      />
                      {!isCollapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] transition-all duration-200 lg:flex",
          collapsed ? "w-[78px]" : "w-[264px]",
        )}
      >
        <div
          className={cn(
            "relative flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-4 overflow-hidden",
            collapsed && "justify-center px-2",
          )}
        >
          <CelestialLotusWatermark className="absolute -right-8 -top-8 h-24 w-24 text-[#d8a83e]/15" />
          <Link href="/dashboard" className="relative z-10 flex items-center gap-3 min-w-0">
            <BrandEmblem size={collapsed ? 40 : 44} />
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate font-display text-base font-bold text-[var(--text-heading)]">
                  Coach Dr. Venktesh
                </p>
                <p className="truncate text-[11px] font-medium text-[var(--text-muted)]">
                  Spiritual Angel Healer
                </p>
              </div>
            )}
          </Link>
        </div>

        {renderNavLinks(collapsed)}

        <div className="border-t border-[var(--border-subtle)] p-3">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-heading)] cursor-pointer"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Collapse Sidebar</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile / Tablet Slide-over Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#14081d]/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-[var(--border-gold)] bg-[var(--bg-sidebar)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-4">
              <div className="flex items-center gap-2.5">
                <BrandEmblem size={40} />
                <div>
                  <p className="font-display text-sm font-bold text-[var(--text-heading)]">
                    Coach Dr. Venktesh
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">Super Admin Portal</p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
            {renderNavLinks(false)}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <nav aria-label="Breadcrumb" className="min-w-0">
              <ol className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <li>
                  <Link href="/dashboard" className="hover:text-[var(--text-heading)]">
                    Super Admin
                  </Link>
                </li>
                <li aria-hidden="true">/</li>
                <li className="truncate font-semibold text-[var(--text-heading)]">{currentTitle}</li>
              </ol>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void triggerStepUp()}
              title="Re-verify identity via OTP for sensitive actions"
              className="hidden sm:inline-flex"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#1f6e43] dark:text-[#4ade80]" aria-hidden="true" />
              <span>Verify OTP</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            <div className="hidden md:flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5">
              <div className="text-right">
                <p className="text-xs font-semibold text-[var(--text-heading)]">
                  {session.profile?.name || "Dr. Venktesh"}
                </p>
                <p className="text-[10px] text-[var(--text-muted)]">Authorized Session</p>
              </div>
              <StatusBadge status={session.user.role} />
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={signingOut}
              onClick={handleLogout}
              aria-label="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </header>

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto min-w-0 max-w-7xl animate-fade-up">{children}</div>
        </main>
      </div>
    </div>
  );
}
