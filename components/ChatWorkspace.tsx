"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookMarked,
  Bot,
  ChevronDown,
  ChevronUp,
  FileText,
  Lock,
  PlusCircle,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import type {
  AuthUser,
  ChatHistoryTurn,
  ChatResponseBody,
  ChatSourceReference,
} from "@/types/chat";
import type { AccessMode, DocumentCategory } from "@/types/knowledge";

interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode: AccessMode;
  sources?: ChatSourceReference[];
  found?: boolean;
  timestamp: string;
}

interface ChatWorkspaceProps {
  user: AuthUser;
  hasEmbeddings: boolean;
  publishedCount: number;
  indexGeneratedAt: string;
}

const PUBLIC_PROMPTS = [
  "Apa saja persyaratan pembuatan KTP-el dan KK baru?",
  "Berapa biaya dan estimasi waktu layanan perizinan usaha?",
  "Bagaimana alur pengaduan pelayanan publik dan kontak instansi?",
];

const INTERNAL_PROMPTS = [
  "Bagaimana prosedur dan batas waktu pengajuan cuti tahunan ASN?",
  "Apa aturan pertanggungjawaban biaya perjalanan dinas dalam negeri?",
  "Bagaimana format struktur Nota Dinas sesuai tata naskah dinas?",
];

const STORAGE_KEY = "praja_temp_chat_v1";

export function ChatWorkspace({
  user,
  hasEmbeddings,
  publishedCount,
  indexGeneratedAt,
}: ChatWorkspaceProps) {
  const canInternal = user.role === "ASN" || user.role === "ADMIN";

  const [mode, setMode] = useState<AccessMode>(canInternal ? "INTERNAL" : "PUBLIC");
  const [category, setCategory] = useState<DocumentCategory | "all">("all");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as UiMessage[];
        if (Array.isArray(parsed)) {
          // Jangan tampilkan riwayat mode INTERNAL jika user saat ini tidak terautentikasi
          const filtered = canInternal
            ? parsed
            : parsed.filter((m) => m.mode === "PUBLIC");
          setMessages(filtered.slice(-16));
        }
      }
    } catch {
      // Abaikan storage corrupt
    }
  }, [canInternal]);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-16)));
    } catch {
      // Abaikan quota error
    }
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function handleModeSwitch(nextMode: AccessMode) {
    if (nextMode === "INTERNAL" && !canInternal) {
      setErrorMsg(
        "Mode Internal ASN hanya tersedia setelah Anda masuk menggunakan akun ASN atau Admin."
      );
      return;
    }
    setErrorMsg(null);
    setMode(nextMode);
    setCategory("all");
  }

  function handleNewConversation() {
    setMessages([]);
    setErrorMsg(null);
    setExpandedSources({});
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  function toggleSourcePanel(msgId: string) {
    setExpandedSources((prev) => ({
      ...prev,
      [msgId]: !(prev[msgId] ?? true),
    }));
  }

  async function submitQuestion(textToSend?: string) {
    const cleanText = (textToSend ?? question).trim();
    if (!cleanText || loading) return;

    if (mode === "INTERNAL" && !canInternal) {
      setErrorMsg("Silakan masuk sebagai ASN/Admin untuk menggunakan mode Internal.");
      return;
    }

    setErrorMsg(null);
    const userMsg: UiMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: cleanText,
      mode,
      timestamp: new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    const historyPayload: ChatHistoryTurn[] = messages
      .filter((m) => m.mode === mode)
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev.slice(-14), userMsg]);
    if (!textToSend) setQuestion("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: cleanText,
          mode,
          category,
          history: historyPayload,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Gagal memproses pertanyaan.");
        return;
      }

      const payload = data as ChatResponseBody;
      const assistantMsg: UiMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: payload.answer,
        mode: payload.mode,
        sources: payload.sources,
        found: payload.found,
        timestamp: new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };

      setMessages((prev) => [...prev.slice(-14), assistantMsg]);
      setExpandedSources((prev) => ({ ...prev, [assistantMsg.id]: true }));
    } catch {
      setErrorMsg("Koneksi ke server PRAJA terputus. Periksa jaringan Anda lalu coba kembali.");
    } finally {
      setLoading(false);
    }
  }

  const starterPrompts = mode === "INTERNAL" ? INTERNAL_PROMPTS : PUBLIC_PROMPTS;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 py-5 sm:px-6">
      {/* Control Bar */}
      <section className="rounded-2xl border border-praja-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-praja-700">
              Mode Asisten:
            </span>
            <div className="inline-flex rounded-xl border border-praja-300 bg-praja-100 p-1">
              <button
                type="button"
                onClick={() => handleModeSwitch("PUBLIC")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  mode === "PUBLIC"
                    ? "bg-praja-600 text-white shadow-sm"
                    : "text-praja-800 hover:bg-praja-200"
                }`}
              >
                Pelayanan Publik
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch("INTERNAL")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  mode === "INTERNAL"
                    ? "bg-praja-600 text-white shadow-sm"
                    : "text-praja-800 hover:bg-praja-200"
                }`}
              >
                {!canInternal && <Lock className="h-3.5 w-3.5" />}
                <span>Internal ASN</span>
              </button>
            </div>

            <select
              aria-label="Filter kategori dokumen"
              value={category}
              onChange={(e) => setCategory(e.target.value as DocumentCategory | "all")}
              className="rounded-xl border border-praja-300 bg-praja-50 px-3 py-1.5 text-xs font-medium text-praja-900 focus:border-praja-600 focus:outline-none"
            >
              <option value="all">Semua Kategori</option>
              {mode === "PUBLIC" ? (
                <>
                  <option value="pelayanan">Pelayanan</option>
                  <option value="regulasi">Regulasi</option>
                  <option value="faq">FAQ</option>
                </>
              ) : (
                <>
                  <option value="sop">SOP</option>
                  <option value="regulasi">Regulasi</option>
                  <option value="administrasi">Administrasi</option>
                  <option value="template">Template</option>
                  <option value="pelayanan">Pelayanan</option>
                </>
              )}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="text-xs text-praja-700">
              Basis Pengetahuan:{" "}
              <span className="font-semibold text-praja-900">
                {publishedCount} dokumen aktif
              </span>{" "}
              <span className="hidden sm:inline text-praja-600">
                (Index:{" "}
                {new Date(indexGeneratedAt).toLocaleDateString("id-ID", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
                )
              </span>
            </div>

            <button
              type="button"
              onClick={handleNewConversation}
              className="inline-flex items-center gap-1.5 rounded-xl border border-praja-300 bg-praja-200/70 px-3 py-1.5 text-xs font-semibold text-praja-900 transition hover:bg-praja-300"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Percakapan Baru</span>
            </button>
          </div>
        </div>

        {!hasEmbeddings && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              Indeks vektor embedding belum terbentuk pada{" "}
              <code className="font-mono">src/generated/kb-index.json</code>. Jalankan{" "}
              <code className="font-mono">npm run kb:build</code> dengan{" "}
              <code className="font-mono">GEMINI_API_KEY</code> agar pencarian semantik dan
              chat RAG aktif penuh.
            </div>
          </div>
        )}
      </section>

      {/* Error Alert */}
      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-700" />
            <span>{errorMsg}</span>
          </div>
          {!canInternal && errorMsg.includes("Internal") ? (
            <Link
              href="/login"
              className="shrink-0 rounded-lg bg-red-700 px-3 py-1 text-xs font-semibold text-white hover:bg-red-800"
            >
              Masuk Sekarang
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-xs font-semibold underline"
            >
              Tutup
            </button>
          )}
        </div>
      )}

      {/* Conversation Area */}
      <section className="flex min-h-[440px] flex-1 flex-col justify-between rounded-2xl border border-praja-200 bg-white shadow-sm">
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {messages.length === 0 ? (
            <div className="mx-auto flex max-w-2xl flex-col items-center justify-center py-8 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-praja-300 bg-praja-200/80 text-praja-800">
                <Sparkles className="h-7 w-7" />
              </div>
              <h1 className="text-xl font-bold text-praja-900">
                {mode === "INTERNAL"
                  ? "PRAJA — Asisten Kerja Internal ASN"
                  : "PRAJA — Layanan Informasi Publik"}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-praja-700">
                {mode === "INTERNAL"
                  ? "Tanyakan prosedur SOP, aturan kepegawaian, perjalanan dinas, penyusunan laporan, atau template administrasi berdasarkan dokumen resmi instansi."
                  : "Tanyakan persyaratan layanan, alur pengurusan, estimasi waktu, biaya resmi, dan informasi kontak instansi."}
              </p>

              <div className="mt-6 grid w-full gap-2.5 sm:grid-cols-3">
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => submitQuestion(prompt)}
                    className="rounded-xl border border-praja-200 bg-praja-50 p-3 text-left text-xs font-medium leading-relaxed text-praja-800 transition hover:border-praja-400 hover:bg-praja-100"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === "user";
              const isExpanded = expandedSources[msg.id] ?? true;

              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
                >
                  {!isUser && (
                    <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-praja-300 bg-praja-200 text-praja-900">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-3xl rounded-2xl px-4 py-3 ${
                      isUser
                        ? "bg-praja-600 text-white"
                        : "border border-praja-200 bg-praja-50/70 text-praja-900"
                    }`}
                  >
                    <div className="mb-1 flex items-center gap-2 text-[11px] opacity-80">
                      <span className="font-semibold">
                        {isUser ? "Anda" : "PRAJA"}
                      </span>
                      <span>•</span>
                      <span>{msg.mode}</span>
                      <span>•</span>
                      <span>{msg.timestamp}</span>
                    </div>

                    <div className="whitespace-pre-wrap text-sm leading-relaxed">
                      {msg.content}
                    </div>

                    {!isUser && msg.sources && msg.sources.length > 0 && (
                      <div className="mt-3 border-t border-praja-200 pt-2.5">
                        <button
                          type="button"
                          onClick={() => toggleSourcePanel(msg.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-praja-700 hover:text-praja-900"
                        >
                          <BookMarked className="h-3.5 w-3.5" />
                          <span>Referensi Sumber ({msg.sources.length})</span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>

                        {isExpanded && (
                          <div className="mt-2 grid gap-2">
                            {msg.sources.map((src) => (
                              <div
                                key={src.chunkId}
                                className="rounded-xl border border-praja-200 bg-white p-2.5 text-xs"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <Link
                                    href={`/kb/${src.documentId}`}
                                    className="inline-flex items-center gap-1 font-semibold text-praja-700 hover:text-praja-900 hover:underline"
                                  >
                                    <FileText className="h-3.5 w-3.5" />
                                    <span>{src.title}</span>
                                  </Link>
                                  <span className="rounded-full bg-praja-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-praja-800">
                                    Skor {(src.similarityScore * 100).toFixed(1)}%
                                  </span>
                                </div>
                                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-praja-700">
                                  <span>No: {src.documentNumber}</span>
                                  <span>v{src.version}</span>
                                  <span>
                                    {src.pageNumber !== null
                                      ? `Hal. ${src.pageNumber}`
                                      : "Dokumen digital"}
                                  </span>
                                  <span>Bagian: {src.section}</span>
                                  <span className="rounded bg-praja-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-praja-900">
                                    {src.accessMode}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {isUser && (
                    <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-praja-700 text-white">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}

          {loading && (
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-praja-300 bg-praja-200 text-praja-900">
                <Bot className="h-4 w-4 animate-pulse" />
              </div>
              <div className="rounded-2xl border border-praja-200 bg-praja-50 px-4 py-3 text-xs font-medium text-praja-700">
                PRAJA sedang menelusuri dokumen resmi dan menyusun jawaban...
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion();
          }}
          className="border-t border-praja-200 bg-praja-100/50 p-3 sm:p-4"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <textarea
                rows={2}
                maxLength={1500}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    submitQuestion();
                  }
                }}
                placeholder={
                  mode === "INTERNAL"
                    ? "Tulis pertanyaan administrasi ASN, SOP, atau regulasi internal..."
                    : "Tulis pertanyaan informasi pelayanan publik, syarat, atau alur layanan..."
                }
                className="w-full resize-none rounded-xl border border-praja-300 bg-white px-3.5 py-2.5 text-sm text-praja-900 placeholder:text-praja-500 focus:border-praja-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading || question.trim().length < 2}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-praja-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-praja-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>{loading ? "Mengirim..." : "Kirim"}</span>
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-praja-600">
            Riwayat percakapan bersifat sementara di sesi browser Anda dan tidak disimpan ke database eksternal.
          </p>
        </form>
      </section>
    </div>
  );
}
