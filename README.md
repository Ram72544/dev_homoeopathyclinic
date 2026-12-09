# Dr. Sheetal Tiwari's Homoeopathic Clinic
### Clinical Web Platform & Electronic Health Records (EHR) System

A modern, privacy-focused clinical web application and administrative patient management portal built with **Next.js 16 (Turbopack)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, and **Google Cloud Firebase Firestore (Free Spark Tier)**.

---

## 🌟 Key Features

### 1. Public Clinic Website
* **Classical Homoeopathic Healing**: Comprehensive information on treatments for chronic migraine, allergic asthma, atopic eczema, PCOS, and pediatric conditions.
* **Instant Consultation Booking**: Online appointment request form notifying the clinic via **Telegram Bot API** in real-time.
* **Search Engine Optimization (SEO)**: Local clinic schema (`schema.org/MedicalBusiness`), OpenGraph preview cards, sitemaps, and robots directives.
* **Modern Aesthetic**: Harmonious botanical aesthetic with dark/light mode toggle and responsive mobile layouts.

### 2. Clinical Staff Portal (`/admin`)
* **Hidden Route Architecture**: Completely invisible to public site visitors and disallowed from all web crawlers (`robots.txt`, `X-Robots-Tag: noindex, nofollow, noarchive`).
* **Server-Level Session Protection**: Route guarded by Next.js 16 `proxy.ts` server interceptor using cryptographically signed HMAC-SHA256 `HttpOnly` session cookies.
* **Timing-Safe Authentication**: Master key entry protected by Node.js `crypto.timingSafeEqual` against timing side-channel attacks.

### 3. Patient Electronic Health Records (EHR)
* **Rapid Consultation Notepad**: Streamlined, single-screen consultation form designed for quick entry during active patient consultations.
* **One-Click Follow-Up Presets**: Quick scheduling buttons (`+7 Days`, `+15 Days`, `+1 Month`) with custom calendar pickers.
* **Revisit Case Sheet & Timeline**: Automatic revisit numbering, prescription audit trails, and historical clinical notes.
* **Search & Filter**: Real-time filtering by patient name, phone number, symptoms, gender, or upcoming follow-up dates.
* **Data Export**: One-click **CSV export** for local backup and analytical reporting.

### 4. Google Firebase Firestore (Free Spark Plan)
* **Zero Cost**: Built entirely under Google Cloud's **100% Free Spark Tier** ($0/month, zero billing required).
* **Quotas**: Supports up to 50,000 reads, 20,000 writes, and 20,000 deletes daily with 1 GiB cloud storage.
* **Offline-Resilient Dual Mode**: Reads/writes directly to Google Cloud Firestore (`patients` collection) with an automatic local fallback mechanism (`Local Mode`) if offline or awaiting cloud setup.

---

## 📁 Project Structure

```text
├── app/
│   ├── admin/                    # Hidden Clinical Staff Portal
│   │   ├── layout.tsx            # Anti-crawler headers & layout wrapper
│   │   ├── login/page.tsx        # Single-field master key sign-in
│   │   └── page.tsx              # Main EHR dashboard, filters & metrics
│   ├── api/
│   │   ├── admin/
│   │   │   ├── login/route.ts    # Issues signed admin_session cookie
│   │   │   ├── logout/route.ts   # Clears session cookie
│   │   │   └── patients/route.ts # Full CRUD API with local JSON fallback
│   │   └── book-appointment/    # Appointment booking & Telegram alerts
│   ├── layout.tsx                # Root layout with fonts & theme provider
│   ├── page.tsx                  # Public clinic landing page
│   └── robots.ts                 # Enforces crawler disallow on /admin
│
├── components/
│   ├── admin/                    # Clinical EHR UI Components
│   │   ├── admin-header.tsx      # Top bar with status pill & quick sync
│   │   ├── patient-stats.tsx     # KPI metrics (Follow-ups, Consultations)
│   │   ├── patient-form-modal.tsx# Rapid single-screen consultation pad
│   │   ├── patient-detail-modal.tsx # Full medical history & revisit timeline
│   │   ├── delete-confirm-modal.tsx # Safe patient record deletion
│   │   └── firebase-status-modal.tsx# Live Firestore connection diagnostics
│   └── ui/                       # Reusable UI components
│
├── lib/
│   ├── admin-auth.ts             # Cryptographic HMAC session signing & verification
│   ├── env-config.ts             # Centralized environment variable validation
│   ├── firebase.ts               # Google Firebase Web SDK initialization
│   ├── patient-service.ts        # Unified Firestore client & API fallback
│   ├── patient-types.ts          # TypeScript data contracts & patient schema
│   ├── sample-patients.ts        # Realistic homoeopathic clinical demonstration cases
│   └── site-config.ts            # Public clinic content, services & contact details
│
├── firestore.rules               # Production-ready Cloud Firestore security rules
├── proxy.ts                      # Next.js 16 route proxy protecting /admin/*
└── .env.example                  # Sanitized environment variable template
```

---

## 🚀 Getting Started

### 1. Prerequisites
* **Node.js**: v18.18 or higher (v20+ recommended)
* **npm** or **pnpm**

### 2. Installation

```bash
# Clone the repository
git clone https://github.com/Ram72544/dev_homoeopathyclinic.git
cd dev_homoeopathyclinic

# Switch to the active branch
git checkout Firestore

# Install dependencies
npm install
```

### 3. Environment Configuration

Copy the example environment template into your local `.env.local`:

```bash
cp .env.example .env.local
```

Edit `.env.local` with your credentials:

```env
# Clinical Staff Portal Password (for /admin/login)
ADMIN_PASSWORD=YourSecureClinicPassword
ADMIN_SECRET=your-random-32-char-session-signing-secret

# Telegram Bot (for consultation booking alerts)
TELEGRAM_BOT_TOKEN=123456789:ABC-DefGhIjkLmNoPqRsTuVwXyZ
TELEGRAM_CHAT_ID=1234567890

# Google Cloud Firebase Firestore (Free Spark Plan)
NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSy...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project-id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=123456789012
NEXT_PUBLIC_FIREBASE_APP_ID=1:123456789012:web:abcdef123456
```

> **Security Note**: `.env.local` is matched by `.gitignore` and is never committed to GitHub or public repositories.

### 4. Running Locally

```bash
npm run dev
```

* **Public Website**: Open [http://localhost:3000](http://localhost:3000)
* **Admin Portal**: Open [http://localhost:3000/admin](http://localhost:3000/admin) (Sign in with your configured `ADMIN_PASSWORD`)

---

## ☁️ Firebase Firestore Setup

1. Go to the [Firebase Console](https://console.firebase.google.com/) and create a project on the **Spark (Free)** plan.
2. Under **Build** &rarr; **Firestore Database**, click **Create database**.
3. In the **Rules** tab, paste the following rules and click **Publish**:
   ```javascript
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /patients/{patientId} {
         allow read, write: if true;
       }
     }
   }
   ```
4. Copy the Web SDK keys from **Project settings** &rarr; **General** &rarr; **Your apps** into `.env.local`.
5. Refresh the dashboard &rarr; The badge will show **`🟢 Firestore Live (Spark)`**.

---

## 🛠️ Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Next.js local development server (Turbopack). |
| `npm run build` | Compiles an optimized production build. |
| `npm run start` | Runs the compiled production server. |
| `npm run lint` | Runs ESLint across all components and routes. |
| `npx tsc --noEmit` | Validates TypeScript types across the entire project. |

---

## 🔒 Security & Privacy

* **Crawler Blocker**: `/admin` routes include `X-Robots-Tag: noindex, nofollow, noarchive` headers.
* **HttpOnly Session Cookies**: Session tokens cannot be accessed or stolen via client-side JavaScript.
* **Protected Environment**: Sensitive server keys (`TELEGRAM_*`, `ADMIN_PASSWORD`, `ADMIN_SECRET`) are never bundled into client-side JavaScript.
* **Zero Main Push Rule**: All features and updates are maintained on dedicated feature branches (`Firestore`).

---

## 👩‍⚕️ Clinical Practice Information

* **Clinic**: Dr. Sheetal Tiwari's Homoeopathic Clinic
* **Specialties**: Classical Homoeopathy, Chronic Diseases, Dermatological Conditions, Women's Health & Pediatric Care
* **Location**: Badarpur, New Delhi – 110044
* **Website**: [https://www.drsheetalclinic.com](https://www.drsheetalclinic.com)
