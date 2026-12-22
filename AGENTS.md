# Ingatin.ai — Backend Implementation Guide (AdonisJS v6 + MongoDB + Baileys)

## 1. Context & Objective
Proyek **AdonisJS v6** ini sudah diinisialisasi. Tugas kamu adalah membangun backend lengkap untuk **Ingatin.ai**, sebuah asisten produktivitas AI yang terintegrasi dengan **WhatsApp (via Baileys)** dan **Web Dashboard (di-host di Vercel)**.

**Alur Utama:**
1. Pengguna mengirim pesan teks santai ke nomor WhatsApp Bot Ingatin.ai.
2. Backend (Baileys) menangkap pesan, mengecek *idempotency* & kuota harian, lalu mengirim teks + konteks waktu ke AI Orchestrator (LLM Structured Output).
3. AI mengembalikan JSON terstruktur (`note` dan/atau `reminders`).
4. Backend menyimpan data ke MongoDB, lalu membalas chat pengguna dengan konfirmasi rapi.
5. Scheduler (`node-cron`) berjalan setiap menit untuk mengirim pesan pengingat WhatsApp tepat waktu secara atomik.
6. Pengguna dapat login ke Web Dashboard tanpa password (menggunakan Magic Link / OTP yang dikirim via WhatsApp -> JWT).

---

## 2. Tech Stack & Dependencies
> **Catatan Penting:** Jangan menggunakan Lucid ORM. Proyek ini menggunakan **MongoDB + Mongoose**.

Langkah pertama, periksa `package.json` yang sudah ada, lalu install dependensi berikut jika belum terpasang:

```bash
npm install mongoose @whiskeysockets/baileys qrcode-terminal pino node-cron jsonwebtoken @google/genai luxon
npm install -D @types/jsonwebtoken @types/node-cron @types/luxon
```

---

## 3. Environment Variables
Tambahkan variabel berikut ke `.env`, `.env.example`, dan daftarkan validasinya di `start/env.ts`:

```env
PORT=3333
HOST=0.0.0.0
NODE_ENV=development
APP_KEY= # biarkan yang sudah di-generate

# Database
MONGODB_URI=mongodb://127.0.0.1:27017/ingatin_ai

# Auth & Frontend
JWT_SECRET=ganti_dengan_random_string_panjang
JWT_EXPIRES_IN=7d
FRONTEND_URL=http://localhost:3000

# AI Provider (Google Gemini)
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash

# WhatsApp Baileys
WA_SESSION_DIR=./storage/baileys_auth
ENABLE_WA_BOT=true
```

Pastikan `storage/baileys_auth` ditambahkan ke `.gitignore`.

---

## 4. Target Folder Structure (Idiomatic AdonisJS v6)
Gunakan *subpath imports* bawaan AdonisJS v6 (`#controllers/*`, `#services/*`, `#models/*`, `#middleware/*`).

```text
app/
├── controllers/
│   ├── auth_controller.ts        # Request OTP/Magic Link, verify token, /me
│   ├── notes_controller.ts       # CRUD catatan, filter kategori, search
│   ├── reminders_controller.ts   # CRUD & cancel pengingat
│   └── categories_controller.ts  # Kelola kategori milik user
├── middleware/
│   └── jwt_auth_middleware.ts    # Verifikasi Bearer JWT & inject ctx.authUser
├── models/
│   ├── user.ts
│   ├── note.ts
│   ├── reminder.ts
│   ├── auth_token.ts
│   └── message_log.ts
├── services/
│   ├── database_service.ts       # Koneksi & disconnect Mongoose
│   ├── whatsapp_service.ts       # Adapter Baileys (connect, sendMessage, handler)
│   ├── ai_orchestrator_service.ts# System prompt + Structured Output JSON Schema
│   ├── message_processor_service.ts # Orkestrasi pesan masuk WA -> AI -> DB -> Reply
│   └── reminder_scheduler_service.ts # Cron job 1 menit + atomic locking
└── validators/
    ├── auth_validator.ts
    ├── note_validator.ts
    └── reminder_validator.ts
providers/
└── app_provider.ts               # Boot & graceful shutdown DB, Baileys, Scheduler
start/
├── env.ts
├── kernel.ts
└── routes.ts
```

---

## 5. AdonisJS Lifecycle Rules (CRITICAL)
Konfigurasi `providers/app_provider.ts` dengan aturan ketat berikut:
1. **`ready()`:**
   - Hubungkan `DatabaseService.connect()`.
   - **WAJIB GUARD:** Hanya jalankan `WhatsAppService.init()` (jika `ENABLE_WA_BOT=true`) dan `ReminderSchedulerService.start()` jika `this.app.getEnvironment() === 'web'`. Jangan pernah menyalakan Baileys atau Cron saat menjalankan perintah CLI (`node ace`).
2. **`shutdown()`:**
   - Hentikan `ReminderSchedulerService.stop()`.
   - Tutup koneksi MongoDB dengan `DatabaseService.disconnect()`.

---

## 6. MongoDB Schemas (Mongoose Models)

### A. `app/models/user.ts`
- `phoneNumber`: String, required, unique, index (normalisasi format `628xxx`, tanpa `+` atau `@s.whatsapp.net`).
- `name`: String, default `''`.
- `timezone`: String, default `'Asia/Jakarta'`.
- `dailyAiLimit`: Number, default `20`.
- `categories`: Embedded array `{ name: String, colorHex: String }` (tanpa `_id`), default:
  - `{ name: 'Pekerjaan', colorHex: '#1F6E43' }`
  - `{ name: 'Keuangan', colorHex: '#C85A17' }`
  - `{ name: 'Pribadi', colorHex: '#3B82F6' }`
- `timestamps: true`

### B. `app/models/note.ts`
- `userId`: ObjectId (ref `'User'`), required.
- `title`: String, required, trim.
- `content`: String, required.
- `rawMessage`: String, default `''`.
- `category`: String, default `'Pribadi'`, index.
- `tags`: `[String]` (lowercase, trim).
- `source`: Enum `['whatsapp', 'web']`, default `'whatsapp'`.
- `isArchived`: Boolean, default `false`.
- `timestamps: true`
- **Indexes:** `{ userId: 1, createdAt: -1 }` dan Text Index `{ title: 'text', content: 'text' }`.

### C. `app/models/reminder.ts`
- `userId`: ObjectId (ref `'User'`), required.
- `noteId`: ObjectId (ref `'Note'`), default `null`.
- `message`: String, required.
- `remindAt`: Date, required.
- `status`: Enum `['pending', 'processing', 'sent', 'failed', 'cancelled']`, default `'pending'`.
- `retryCount`: Number, default `0`.
- `sentAt`: Date, default `null`.
- `timestamps: true`
- **Partial Index:** `{ status: 1, remindAt: 1 }` dengan `partialFilterExpression: { status: 'pending' }`.

### D. `app/models/auth_token.ts`
- `userId`: ObjectId (ref `'User'`), required.
- `tokenHash`: String, required, unique (SHA-256 hash dari OTP/Magic Token).
- `expiresAt`: Date, required.
- `usedAt`: Date, default `null`.
- `timestamps: true`
- **TTL Index:** `{ expiresAt: 1 }` dengan `expireAfterSeconds: 0`.

### E. `app/models/message_log.ts`
- `userId`: ObjectId (ref `'User'`), required.
- `waMessageId`: String, required, unique (untuk mencegah pemrosesan ganda saat Baileys reconnect).
- `direction`: Enum `['inbound', 'outbound']`, required.
- `rawText`: String, default `''`.
- `aiIntent`: Enum `['note', 'reminder', 'both', 'query', 'unknown']`, default `'unknown'`.
- `tokensUsed`: Number, default `0`.
- `createdAt`: Date, default `Date.now`.
- **Indexes:** `{ userId: 1, createdAt: -1 }` dan TTL Index `{ createdAt: 1 }` dengan `expireAfterSeconds: 2592000` (30 hari).

---

## 7. Core Services Specification

### A. `WhatsAppService` (Adapter Pattern — Baileys)
- Gunakan `useMultiFileAuthState(env.get('WA_SESSION_DIR'))`.
- Tampilkan QR Code di terminal menggunakan `qrcode-terminal` saat `connection.update` mengeluarkan `qr`.
- Implementasikan *auto-reconnect* otomatis jika koneksi terputus selain `DisconnectReason.loggedOut`.
- Saring pesan masuk pada event `messages.upsert` (`type === 'notify'`):
  - Abaikan pesan dari diri sendiri (`msg.key.fromMe === true`).
  - Abaikan pesan grup (`remoteJid.endsWith('@g.us')`) dan status broadcast (`status@broadcast`).
  - Ekstrak teks dari `conversation` atau `extendedTextMessage.text`.
- Sediakan method publik `sendMessage(phoneNumber: string, text: string)` yang otomatis mengubah `628xxx` menjadi `628xxx@s.whatsapp.net`.
- Teruskan pesan valid ke `MessageProcessorService.handleIncomingMessage(...)`.

### B. `MessageProcessorService`
Alur pemrosesan tiap pesan masuk:
1. **Idempotency Check:** Cek apakah `waMessageId` sudah ada di `MessageLog`. Jika sudah ada, langsung `return`.
2. **Auto-Onboarding:** Cari user berdasarkan `phoneNumber`. Jika belum ada, buat dokumen `User` baru otomatis.
3. **Shortcut Command:** Jika teks pesan adalah `"login"` atau `"/login"` (case-insensitive), generate Magic Link (`${FRONTEND_URL}/auth/verify?token=...`, berlaku 15 menit), simpan hash-nya di `AuthToken`, dan kirim link ke WhatsApp tanpa memanggil AI.
4. **Daily Rate Limit:** Hitung jumlah `MessageLog` (`direction: 'inbound'`) milik user sejak awal hari ini (berdasarkan `user.timezone`). Jika `>= user.dailyAiLimit`, balas dengan pesan batas harian tercapai.
5. **Call AI Orchestrator:** Kirim teks + waktu saat ini (`Luxon` dalam `user.timezone`) + daftar nama kategori user.
6. **Persist Data:**
   - Jika `result.note` tidak null -> simpan ke `Note`. Jika kategori baru belum ada di `user.categories`, tambahkan ke `user.categories`.
   - Jika `result.reminders.length > 0` -> simpan semua ke `Reminder` (kaitkan `noteId` jika ada).
   - Catat ke `MessageLog` (`waMessageId`, `aiIntent`, `tokensUsed`).
7. **Reply:** Kirim `result.replyMessage` kembali ke WhatsApp user.

### C. `AiOrchestratorService` (Gemini Structured Output)
- Gunakan `@google/genai` dengan `responseMimeType: 'application/json'` dan `responseSchema` berikut:
  - `intent`: `'note' | 'reminder' | 'both' | 'unknown'`
  - `note`: `{ title, content, category, tags[] } | null`
  - `reminders`: `Array<{ message: string, remindAt: string (ISO 8601 + offset) }>`
  - `replyMessage`: `string` (Bahasa Indonesia, ramah, singkat, rapi)
- Instruksi System Prompt wajib:
  - Sertakan waktu sekarang (ISO 8601 + nama hari) dan `timezone` user.
  - Konversi waktu relatif ("besok jam 2 siang", "2 jam lagi", "jumat depan") ke ISO 8601 lengkap dengan offset zona waktu.
  - Jika user hanya menyebut tanggal tanpa jam (misal "besok"), default ke `09:00` waktu lokal user.

### D. `ReminderSchedulerService`
- Jalankan `node-cron` setiap menit (`* * * * *`).
- Gunakan loop dengan **atomic lock** `Reminder.findOneAndUpdate({ status: 'pending', remindAt: { $lte: new Date() } }, {$set: { status: 'processing' } }, { new: true })` sampai tidak ada lagi dokumen yang jatuh tempo.
- Untuk tiap reminder:
  - Ambil `phoneNumber` user, kirim pesan via `WhatsAppService.sendMessage(...)`.
  - Jika sukses -> update `status: 'sent'`, `sentAt: new Date()`.
  - Jika gagal -> increment `retryCount`. Jika `retryCount >= 3`, ubah `status: 'failed'`, selain itu kembalikan `status: 'pending'` agar dicoba lagi di siklus berikutnya.

---

## 8. REST API Contract (`start/routes.ts`)
Semua endpoint diawali prefix `/api/v1`. Pastikan `@adonisjs/cors` dikonfigurasi agar mengizinkan `FRONTEND_URL`.

### Public Routes
- `GET /api/v1/health` — Cek status server, koneksi MongoDB, dan status koneksi Baileys.
- `POST /api/v1/auth/request-otp` — Body `{ phoneNumber }`. Generate 6-digit OTP (berlaku 10 menit), simpan hash di `AuthToken`, kirim ke WhatsApp user.
- `POST /api/v1/auth/verify` — Body `{ token }` (bisa berupa Magic Link token atau `{ phoneNumber, otp }`). Validasi, tandai `usedAt`, kembalikan `{ accessToken, user }`.

### Protected Routes (Gunakan `JwtAuthMiddleware`)
- `GET /api/v1/me` — Ambil profil user & kuota AI hari ini.
- `PATCH /api/v1/me` — Update `name` atau `timezone`.
- `GET /api/v1/notes` — Query params: `category`, `search`, `archived`, `page`, `limit`.
- `POST /api/v1/notes` — Buat catatan manual dari web (`source: 'web'`).
- `PATCH /api/v1/notes/:id` — Edit catatan atau archive/unarchive (pastikan milik `authUser`).
- `DELETE /api/v1/notes/:id` — Hapus catatan milik `authUser`.
- `GET /api/v1/reminders` — Query params: `status`, `upcoming=true`.
- `POST /api/v1/reminders` — Buat pengingat manual dari web.
- `PATCH /api/v1/reminders/:id` — Edit waktu/pesan atau ubah status ke `cancelled`.
- `DELETE /api/v1/reminders/:id` — Hapus pengingat milik `authUser`.
- `POST /api/v1/categories` & `DELETE /api/v1/categories/:name` — Tambah/hapus kategori user.

---

## 9. Step-by-Step Execution Order for AI Agent
Kerjakan secara berurutan dan pastikan tidak ada error TypeScript (`npm run typecheck`) di setiap akhir tahap:

1. **Step 1 — Setup & Config:** Install dependensi, perbarui `start/env.ts`, `.env.example`, dan konfigurasi CORS untuk `FRONTEND_URL`.
2. **Step 2 — Database & Models:** Buat `DatabaseService` dan kelima Mongoose models lengkap dengan index.
3. **Step 3 — AI Orchestrator:** Buat `AiOrchestratorService` dengan Gemini Structured Output dan *fallback error handling* jika API gagal.
4. **Step 4 — WhatsApp & Processor:** Buat `WhatsAppService` (Baileys) dan `MessageProcessorService` (idempotency, onboarding, shortcut `login`, rate limit, AI, simpan DB, reply).
5. **Step 5 — Reminder Scheduler:** Buat `ReminderSchedulerService` dengan atomic `findOneAndUpdate` dan mekanisme retry.
6. **Step 6 — Lifecycle Integration:** Daftarkan init & graceful shutdown di `providers/app_provider.ts` dengan guard `app.getEnvironment() === 'web'`.
7. **Step 7 — Auth & REST API:** Buat `JwtAuthMiddleware`, VineJS validators, controllers (`Auth`, `Notes`, `Reminders`, `Categories`), dan daftarkan routes di `start/routes.ts`.
8. **Step 8 — Verification:** Jalankan `npm run typecheck`, pastikan server bisa boot tanpa error, dan berikan ringkasan cara testing via `/api/v1/health` serta scan QR Baileys.

---

## 10. Coding Guardrails
- Selalu gunakan **VineJS** (`@vinejs/vine`) untuk memvalidasi input body/query di controller.
- Jangan pernah membocorkan `tokenHash`, `APP_KEY`, atau stack trace mentah di response API production.
- Pastikan setiap operasi baca/ubah/hapus pada `Note` dan `Reminder` selalu memfilter `{ _id: id, userId: authUser._id }` untuk mencegah IDOR.
- Gunakan `logger` bawaan AdonisJS (`@adonisjs/core/services/logger`), hindari `console.log` kecuali untuk mencetak QR code terminal.