# MEDGUARDIAN AI
### Intelligent Medication Adherence System — Elder-first

A production-ready **Progressive Web App** for hackathon demo and real-world use.  
Built with **Next.js 14 · TypeScript · TailwindCSS · Firebase · Groq · Roboflow · Twilio**

---

## Table of Contents
1. [Features](#features)
2. [Tech Stack](#tech-stack)
3. [Quick Start (Local)](#quick-start-local)
4. [Environment Variables](#environment-variables)
5. [Firebase Setup](#firebase-setup)
6. [Firestore Security Rules](#firestore-security-rules)
7. [Deploy to Vercel](#deploy-to-vercel)
8. [PWA & Icons](#pwa--icons)
9. [Demo Mode](#demo-mode)
10. [Judge Demo Script](#judge-demo-script)
11. [Architecture Overview](#architecture-overview)
12. [Escalation Logic](#escalation-logic)

---

## Features

| Module | Description |
|--------|-------------|
| **Mission Control Dashboard** | Real-time today's doses, adherence meter, AI risk prediction, calendar heatmap |
| **Medications CRUD** | Add/edit/delete with flexible schedules (daily, weekly, custom) |
| **Camera Pill Verification** | 5-minute continuous Roboflow detection via webcam — no images stored |
| **AI Assistant** | Groq-powered chat with schedule context, Web Speech API (STT + TTS) |
| **Escalation Engine** | Automated 4-stage escalation: User → Emergency → Nurse → Doctor |
| **Event Timeline** | Real-time log of all reminders, escalations, and confirmations |
| **Demo Admin** | One-click seed, scheduler trigger, and judge demo controls |
| **Accessibility Mode** | Larger text, higher contrast, simplified UI |
| **PWA** | Installable, offline-capable, mobile-first |

---

## Tech Stack

- **Frontend**: Next.js 14 App Router, React 18, TypeScript 5
- **Styling**: TailwindCSS 3 with custom `guardian` palette, Framer Motion
- **Database**: Firebase Firestore (client + admin SDK)
- **Auth**: Firebase Authentication (email/password)
- **AI**: Groq API (`llama3-8b-8192`)
- **Vision**: Roboflow hosted inference API
- **Notifications**: Twilio SMS + Voice Calls (TwiML)
- **Cron**: Vercel Cron Jobs (every minute)
- **PWA**: next-pwa

---

## Quick Start (Local)

```bash
# 1. Clone / unzip the project
cd medguardian-ai

# 2. Install dependencies
npm install

# 3. Copy and fill in env vars
cp .env.example .env.local
# Edit .env.local with your keys (see section below)

# 4. Run the dev server
npm run dev
# Open http://localhost:3000
```

> **No keys yet?** Enable **Demo Mode** by setting `DEMO_MODE=true` in `.env.local`.  
> All Twilio, Roboflow, and Groq calls will be simulated.

---

## Environment Variables

Copy `.env.example` to `.env.local` and fill in the values:

```env
# ─── Firebase (Client) ─────────────────────────────────────────────────────────
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=

# ─── Firebase Admin (Server) ───────────────────────────────────────────────────
# Option A: paste the entire service-account JSON as a single-line string
FIREBASE_SERVICE_ACCOUNT_JSON=

# Option B: individual fields
FIREBASE_ADMIN_PROJECT_ID=
FIREBASE_ADMIN_CLIENT_EMAIL=
FIREBASE_ADMIN_PRIVATE_KEY=

# ─── Groq ──────────────────────────────────────────────────────────────────────
GROQ_API_KEY=
GROQ_MODEL=llama3-8b-8192

# ─── Roboflow ──────────────────────────────────────────────────────────────────
ROBOFLOW_API_KEY=
ROBOFLOW_MODEL=pill-detection     # your model slug
ROBOFLOW_VERSION=1

# ─── Twilio ────────────────────────────────────────────────────────────────────
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=+1XXXXXXXXXX   # Your Twilio number

# ─── App ───────────────────────────────────────────────────────────────────────
NEXT_PUBLIC_APP_URL=http://localhost:3000
CRON_SECRET=your-secret-token     # Used to secure /api/cron/run
DEMO_MODE=false                   # Set to true to simulate all external calls
```

---

## Firebase Setup

1. Go to [Firebase Console](https://console.firebase.google.com) → Create project
2. Enable **Authentication** → Sign-in method → **Email/Password**
3. Enable **Firestore Database** → Start in **production mode**
4. Add a **Web App** → copy the config keys into `.env.local`
5. Generate a **Service Account** key:
   - Project Settings → Service Accounts → Generate new private key
   - Paste the JSON as `FIREBASE_SERVICE_ACCOUNT_JSON` (minified, no newlines)  
     Or extract `project_id`, `client_email`, `private_key` individually

---

## Firestore Security Rules

Paste these rules in **Firestore → Rules**:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // Users can only read/write their own profile
    match /users/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }

    // Medications belong to the authenticated user
    match /medications/{docId} {
      allow read, write: if request.auth != null
        && request.auth.uid == resource.data.uid;
      allow create: if request.auth != null
        && request.auth.uid == request.resource.data.uid;
    }

    // Doses belong to the authenticated user
    match /doses/{docId} {
      allow read, write: if request.auth != null
        && request.auth.uid == resource.data.uid;
      allow create: if request.auth != null
        && request.auth.uid == request.resource.data.uid;
    }

    // Events belong to the authenticated user
    match /events/{docId} {
      allow read, write: if request.auth != null
        && request.auth.uid == resource.data.uid;
      allow create: if request.auth != null
        && request.auth.uid == request.resource.data.uid;
    }
  }
}
```

> The **Admin SDK** (used in API routes) bypasses these rules — it has full access.

---

## Deploy to Vercel

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel --prod
```

1. Add all `.env.local` variables in **Vercel → Project → Settings → Environment Variables**
2. `vercel.json` already configures a **cron job** to run `/api/cron/run` every minute
3. Add `CRON_SECRET` to Vercel env vars — the cron endpoint validates the `x-cron-secret` header or uses Vercel's built-in `x-vercel-cron` header

**Required Vercel Plan:** Cron jobs require the **Pro plan** or higher.  
For hackathon purposes you can manually trigger `/api/cron/run` from the Demo Admin page.

---

## PWA & Icons

The app is PWA-installable. To generate proper icons:

```bash
# Quick SVG → PNG conversion (requires sharp or imagemagick)
# Place a 512×512 icon at public/icons/icon-512x512.png
# Or use any online PWA icon generator with the source logo
```

Placeholder icon paths expected by `public/manifest.json`:
- `public/icons/icon-72x72.png`
- `public/icons/icon-96x96.png`
- `public/icons/icon-128x128.png`
- `public/icons/icon-144x144.png`
- `public/icons/icon-152x152.png`
- `public/icons/icon-192x192.png`
- `public/icons/icon-384x384.png`
- `public/icons/icon-512x512.png`

The app works fine without icons during demo — the manifest just won't show a custom icon.

---

## Demo Mode

Set `DEMO_MODE=true` in `.env.local` **or** toggle via the UI (Top Bar → "Demo" button).

In demo mode:
- All **Twilio** SMS and calls are simulated (logged to console + Firestore)
- All **Groq** AI responses are pre-written heuristic replies
- All **Roboflow** detections are randomly simulated (70% detection rate)
- A full `DEMO_*` prefix SID is returned for all simulated sends

This allows a **full end-to-end demo** with zero API keys.

---

## Judge Demo Script

Navigate to **Demo Admin** (`/demo-admin`) for an interactive step-by-step guide.  
Summary of the 10-step script:

| Step | Action |
|------|--------|
| 1 | Click "Seed Demo Patient" — creates Margaret Johnson with 3 meds |
| 2 | Open Dashboard → see today's 3 doses scheduled |
| 3 | Click "Camera" on a dose → Verify Pill page → hold pill to camera |
| 4 | Dose auto-marked as taken, green on calendar |
| 5 | Click "Create Dose Due NOW" in Demo Admin → dose appears overdue |
| 6 | Click "Run Scheduler Now" → Stage 1 reminder fires |
| 7 | Wait 10 min (or adjust `ESCALATION_WINDOW_MINUTES`) → Emergency contact notified |
| 8 | Open AI Assistant → ask "What medications does Margaret take?" |
| 9 | Open Timeline → see full event history with color codes |
| 10 | Toggle Accessibility Mode → UI reflows to elder-friendly layout |

---

## Architecture Overview

```
app/
├── (auth)/          # Login + Signup (unauthenticated)
├── (app)/           # Protected routes (auth-guarded)
│   ├── dashboard/   # Mission Control
│   ├── medications/ # CRUD list
│   ├── verify/      # Camera pill detection
│   ├── assistant/   # Groq AI chat
│   ├── timeline/    # Event log
│   ├── profile/     # User + preferences
│   └── demo-admin/  # Hackathon demo panel
├── api/
│   ├── cron/run/    # POST — triggers scheduler
│   ├── notify/sms/  # POST — Twilio SMS
│   ├── notify/call/ # POST — Twilio Voice Call
│   ├── vision/detect/ # POST — Roboflow inference
│   └── ai/chat/     # POST — Groq LLM
lib/
├── firebase/        # client.ts, admin.ts, firestore.ts
├── scheduler.ts     # 4-stage escalation engine
├── adherence.ts     # Stats + AdherenceTwin AI heuristics
└── utils.ts         # Helpers
contexts/
├── AuthContext.tsx
└── AccessibilityContext.tsx
types/index.ts       # All shared TypeScript interfaces
```

---

## Escalation Logic

The scheduler runs every minute via Vercel Cron.  
For each **pending** dose past its `scheduledAt` time:

| Stage | Trigger | Action |
|-------|---------|--------|
| 0 | Dose scheduled | — |
| 1 | +0 min overdue | Reminder to **patient** (per preferences: SMS, call, or push) |
| 2 | +10 min | SMS **+** Call to all **emergency contacts** |
| 3 | +20 min | SMS **+** Call to **nurse** (if configured) |
| 4 | +30 min | SMS **+** Call to **doctor** (if configured) |

The scheduler is **idempotent** — it checks `reminderSentAt` and `escalationStage` before firing to prevent duplicate notifications.

---

## License

MIT — Free for hackathon use, demos, and educational purposes.
