# PRAJA — Smart Assistant ASN & Pelayanan Publik

**PRAJA** adalah aplikasi chatbot berbasis pengetahuan resmi (*Retrieval-Augmented Generation / RAG*) yang dibangun dengan **Next.js App Router**, **TypeScript**, **Tailwind CSS**, dan **Google Gemini API (`@google/genai`)** tanpa database eksternal. Seluruh indeks pengetahuan disimpan sebagai file JSON terstruktur (`src/generated/kb-index.json`) yang diproses secara lokal sebelum deployment ke **Vercel**.

---

## Arsitektur Utama

1. **Chat Engine (`lib/chat/engine.ts`)**: Memvalidasi hak akses mode (`PUBLIC` vs `INTERNAL`), membatasi riwayat percakapan sementara, membuat embedding pertanyaan, memanggil retrieval engine, dan menyusun respons tergrounding dari Gemini.
2. **Knowledge Engine (`lib/knowledge/`)**:
   - `manifest.ts`: Validasi metadata manifest & pencegahan path traversal.
   - `parser.ts`: Ekstraksi & cleaning dokumen `.md`, `.txt`, `.pdf`, `.docx`, dan `.xlsx` (beserta dukungan OCR offline untuk PDF scan).
   - `chunker.ts`: Pemecahan teks ~700 token dengan overlap ~100 token sambil mempertahankan nomor halaman dan bagian/pasal.
   - `similarity.ts` & `retrieval.ts`: Cosine similarity murni TypeScript, filter akses server-side (`Published` & `PUBLIC`/`INTERNAL`), maksimal 5 chunk terbaik.
   - `loader.ts`: Pemuat indeks `server-only` agar dokumen internal tidak pernah masuk bundle client.
3. **Knowledge Management (`app/kb/`, `app/api/kb/`)**: Dashboard inventaris, detail dokumen & chunk, serta status pemrosesan pipeline.
4. **Gemini Engine (`lib/gemini/`)**: Integrasi `gemini-embedding-001` (dimensi `768`) dan `gemini-2.5-flash` (dapat dikonfigurasi via `GEMINI_CHAT_MODEL`) beserta prompt pertahanan *prompt injection*.

---

## Struktur Folder

```text
├── app/
│   ├── api/
│   │   ├── auth/          # login, logout, me (HMAC HTTP-only cookie)
│   │   ├── chat/          # POST /api/chat (RAG pipeline server-side)
│   │   ├── health/        # GET /api/health
│   │   └── kb/            # GET /api/kb & /api/kb/[id] (RBAC-filtered)
│   ├── kb/                # Dashboard KB, Detail Dokumen, Status Pemrosesan
│   ├── login/             # Halaman masuk ASN / Admin
│   └── page.tsx           # Halaman utama Chatbot PRAJA
├── components/            # Navbar, ChatWorkspace, KbDashboardClient
├── knowledge-base/
│   ├── manifest.json
│   ├── internal/          # sop/, regulasi/, administrasi/, template/
│   └── public/            # pelayanan/, regulasi/, faq/
├── lib/
│   ├── auth/              # session.ts, rbac.ts
│   ├── chat/              # engine.ts
│   ├── gemini/            # client.ts, config.ts, embedding.ts, system-prompt.ts
│   ├── knowledge/         # manifest.ts, parser.ts, chunker.ts, similarity.ts, retrieval.ts, loader.ts
│   └── security/          # logger.ts, rate-limit.ts, validation.ts
├── scripts/
│   ├── extract-documents.ts
│   ├── validate-knowledge-base.ts
│   ├── build-knowledge-base.ts
│   └── run-tests.ts
├── src/generated/
│   └── kb-index.json      # Indeks vektor hasil build lokal
└── types/
    ├── chat.ts
    └── knowledge.ts
```

---

## Panduan Instalasi & Pengembangan Lokal

1. **Instal dependensi**:
   ```bash
   npm install
   ```

2. **Siapkan environment variables**:
   Salin `.env.example` menjadi `.env.local`,copy ite lalu isi nilai berikut:
   ```env
   GEMINI_API_KEY=isi_api_key_gemini_anda
   GEMINI_CHAT_MODEL=gemini-2.5-flash
   AUTH_SECRET=string_acak_minimal_32_karakter
   ADMIN_USERNAME=admin.praja
   ADMIN_PASSWORD=kata_sandi_admin_kuat
   ASN_USERNAME=asn.praja
   ASN_PASSWORD=kata_sandi_asn_kuat
   ```

3. **Validasi dan bangun indeks Knowledge Base**:
   ```bash
   npm run kb:validate
   npm run kb:build
   ```

4. **Jalankan verifikasi & server pengembangan**:
   ```bash
   npm run typecheck
   npm run lint
   npm run test:suite
   npm run build
   npm run dev
   ```

---

## Panduan Pengelolaan Dokumen

Seluruh pembaruan Knowledge Base dilakukan melalui Git (tidak ada fitur unggah dokumen palsu di runtime karena Vercel serverless tidak memiliki persistent disk):

1. Tambahkan file dokumen (`.md`, `.txt`, `.pdf`, `.docx`, atau `.xlsx`) ke subdirektori yang sesuai di `knowledge-base/internal/...` atau `knowledge-base/public/...`.
2. Daftarkan metadata dokumen pada `knowledge-base/manifest.json` (`documentId`, `title`, `category`, `accessMode`, `documentNumber`, `version`, `effectiveDate`, `status`, `unitKerja`, `sourcePath`, `format`).
3. Gunakan status `Published` agar dokumen diindeks ke RAG aktif. Dokumen berstatus `Draft` atau `Archived` akan dilewati secara otomatis.
4. Untuk PDF hasil scan, jalankan ekstraksi dengan OCR offline:
   ```bash
   npm run kb:extract -- --ocr
   npm run kb:build -- --ocr
   ```
   *(Catatan: OCR PDF scan offline menggunakan `pdftoppm` dari Poppler + `tesseract.js`. Jika utilitas `pdftoppm` belum terpasang di mesin lokal, konversi PDF scan ke teks/Markdown atau pasang Poppler terlebih dahulu.)*
5. Validasi dan bangun ulang `src/generated/kb-index.json`:
   ```bash
   npm run kb:validate
   npm run kb:build
   ```
6. Commit perubahan (`knowledge-base/` dan `src/generated/kb-index.json`) ke Git lalu deploy ulang.

---

## Panduan Deployment Vercel

1. Hubungkan repository Git ini ke proyek Vercel.
2. Konfigurasikan Environment Variables di **Vercel Project Settings -> Environment Variables**:
   - `GEMINI_API_KEY`
   - `GEMINI_CHAT_MODEL` (opsional, default `gemini-2.5-flash`)
   - `AUTH_SECRET` (wajib, minimal 32 karakter acak)
   - `ADMIN_USERNAME`, `ADMIN_PASSWORD`
   - `ASN_USERNAME`, `ASN_PASSWORD`
   - **JANGAN** gunakan prefix `NEXT_PUBLIC_` untuk variabel rahasia apa pun.
3. `.vercelignore` dan `outputFileTracingExcludes` di `next.config.ts` sudah dikonfigurasi agar dokumen mentah `knowledge-base/internal/` tidak ikut terekspos atau terbawa ke bundle publik.
4. Runtime menggunakan Node.js (`export const runtime = "nodejs"`).

---

## Catatan Transparansi Teknis

- **Embedding Lokal Wajib API Key**: Perintah `npm run kb:build` memanggil Gemini API (`gemini-embedding-001`, 768 dimensi) secara nyata dan membutuhkan `GEMINI_API_KEY` yang valid.
- **Rate Limiting Tanpa Database**: Rate limiter di `lib/security/rate-limit.ts` menggunakan *in-memory sliding window* per instance serverless. Untuk proteksi terdistribusi lintas edge/region di produksi, padukan dengan Vercel Firewall / WAF Rate Limiting.
- **Autentikasi Tanpa Database**: Kredensial `ADMIN` dan `ASN` diverifikasi menggunakan environment variables dan cookie sesi HMAC-SHA256 `HttpOnly`.
