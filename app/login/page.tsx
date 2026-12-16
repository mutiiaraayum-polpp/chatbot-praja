"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertCircle, ArrowLeft, Lock, ShieldCheck } from "lucide-react";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login gagal.");
        return;
      }

      window.location.href = "/";
    } catch {
      setError("Gagal terhubung ke server autentikasi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-praja-50 px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-praja-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-praja-400 bg-praja-300 text-praja-900">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-praja-900">Masuk ke PRAJA</h1>
            <p className="text-xs text-praja-700">
              Akses Mode Internal ASN &amp; Administrasi Knowledge Base
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-5 flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-700" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="username"
              className="block text-xs font-semibold text-praja-800"
            >
              Username ASN / Admin
            </label>
            <input
              id="username"
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Contoh: asn.praja atau admin.praja"
              className="mt-1.5 w-full rounded-xl border border-praja-300 bg-praja-50 px-3.5 py-2.5 text-sm text-praja-900 focus:border-praja-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-semibold text-praja-800"
            >
              Kata Sandi
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan kata sandi"
              className="mt-1.5 w-full rounded-xl border border-praja-300 bg-praja-50 px-3.5 py-2.5 text-sm text-praja-900 focus:border-praja-600 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-praja-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-praja-700 disabled:opacity-60"
          >
            <Lock className="h-4 w-4" />
            <span>{loading ? "Memverifikasi..." : "Masuk"}</span>
          </button>
        </form>

        <div className="mt-6 border-t border-praja-100 pt-4 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-praja-700 hover:text-praja-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke Layanan Publik</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
