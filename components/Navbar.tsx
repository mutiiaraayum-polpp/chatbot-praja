"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Activity,
  BookOpen,
  LogIn,
  LogOut,
  MessageSquare,
  ShieldCheck,
} from "lucide-react";
import type { AuthUser } from "@/types/chat";

interface NavbarProps {
  user: AuthUser;
}

export function Navbar({ user }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const navItems = [
    { href: "/", label: "Chatbot", icon: MessageSquare },
    { href: "/kb", label: "Knowledge Base", icon: BookOpen },
    { href: "/kb/status", label: "Status Pemrosesan", icon: Activity },
  ];

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.refresh();
      window.location.href = "/";
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-praja-200 bg-praja-100/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-praja-400 bg-praja-300 text-praja-900 shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-praja-900">
                PRAJA
              </span>
              <span className="rounded-full border border-praja-400 bg-praja-200 px-2 py-0.5 text-[11px] font-semibold text-praja-800">
                Smart Assistant
              </span>
            </div>
            <p className="text-xs text-praja-700">
              Dukungan ASN &amp; Informasi Pelayanan Publik
            </p>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : item.href === "/kb"
                  ? pathname === "/kb" || (pathname.startsWith("/kb/") && pathname !== "/kb/status")
                  : pathname === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-praja-600 text-white shadow-sm"
                    : "text-praja-800 hover:bg-praja-200/80"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-praja-300 bg-white px-2.5 py-1 text-xs font-semibold text-praja-800">
            <span
              className={`h-2 w-2 rounded-full ${
                user.role === "ADMIN"
                  ? "bg-emerald-600"
                  : user.role === "ASN"
                    ? "bg-praja-600"
                    : "bg-praja-400"
              }`}
            />
            {user.authenticated ? `${user.username} (${user.role})` : "Mode Publik"}
          </span>

          {user.authenticated ? (
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-praja-300 bg-white px-3 py-1.5 text-xs font-semibold text-praja-800 transition hover:bg-praja-200 disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
            </button>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-lg border border-praja-600 bg-praja-300/70 px-3 py-1.5 text-xs font-semibold text-praja-900 transition hover:bg-praja-300"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Masuk ASN / Admin</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
