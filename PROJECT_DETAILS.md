# STScareQ — Detailed Project Explanation, Working Principles & Architecture

> **Smart Clinic Queue & Patient Token Management System** (Single-Clinic MVP · Target Region: AWS `ap-south-1`)

---

## 1. Executive Summary

**STScareQ** is a full-stack digital queue and token management platform built specifically for **multi-doctor clinics and outpatient departments (OPDs)**. It replaces handwritten paper tokens, verbal calling, and crowded reception desks with an organized, real-time workflow across four connected interfaces:

1. **Patient Mobile Web (QR Self-Registration & Live Tracker)** — Zero app download required.
2. **Receptionist Queue Console** — Front-desk command center for walk-ins, calling, holding, skipping, requeuing, and emergency priority handling.
3. **Doctor Consultation View** — Isolated per-doctor workspace showing only that doctor's queue, patient visit reason, clinical notes, break toggle, and PDF report export.
4. **Waiting Room TV Display & Admin Settings** — Live lobby screen for patients plus clinic/doctor configuration and clinic-wide PDF reporting.

---

## 2. Core Ideology (Why Every Design Choice Exists)

| Principle | Real-World Clinic Problem | How STScareQ Solves It |
| :--- | :--- | :--- |
| **Zero-Friction Patient Entry** | Patients refuse to download an app just for one clinic visit. | Scanning the clinic QR code opens a mobile browser flow directly. |
| **Doctor-Isolated Token Series** | A single shared token number (`1, 2, 3...`) creates confusion when Dr. A is fast and Dr. B is in a long consult. | Every doctor has a unique alphabet prefix (`A001`, `B001`, `Z001`), scoped per doctor per day, resetting to `001` the next morning. |
| **OTP Anti-Spam Without Blocking Care** | Open web forms attract fake/spam tokens, while strict "1 visit per day" rules block real patients returning with lab reports. | Mobile **OTP verification** blocks spam on QR registration, while **multiple visits on the same day are allowed**. |
| **Human-Flexible Queue Control** | Patients step out for the restroom or pharmacy and miss their call; strict systems force them to start over. | Receptionists can **Hold/Shift**, mark **Skip (No-Show)**, and **Requeue** a returning patient back into the line. |
| **Emergency Escalation** | Critical/senior patients shouldn't silently jump queues without front-desk awareness. | Priority flags alert and surface at the **Receptionist Console** so staff coordinate urgent calls cleanly. |
| **Lean, Zero-Bloat Cost Model** | Small/mid clinics need reliable software without heavy licensing fees. | Built on open-source stack (`NestJS`, `PostgreSQL 16`, `React`, `Nodemailer`) sized for **AWS Free Tier (`ap-south-1`)**. |

---

## 3. Detailed End-to-End Workflows

### A. Patient Journey (QR Scan → Token)
1. **Scan QR Code:** Patient scans the clinic's printed QR standee at reception/entrance.
2. **OTP Verification:** Patient enters their mobile number and verifies a one-time password (prevents fake/bot bookings).
3. **Select Doctor & Reason:** Patient selects their preferred doctor, enters basic details (name/age/reason for visit), and submits.
4. **Receive Doctor-Prefixed Token:** System issues the next sequence number for that specific doctor for today (e.g., `A004` for Dr. Kumar).
5. **Live Queue Tracking:** Patient sees their token status and how many patients are ahead, without crowding the reception desk.

### B. Receptionist Journey (`Queue Console`)
1. **Quick Walk-In Token (~10 seconds):** For elderly or walk-in patients without smartphones, the receptionist enters Name, Phone, Doctor, and an optional **Priority** toggle to issue a token immediately.
2. **Live Queue Table:** Displays all active tokens across doctors (with a doctor filter) and live stats (*Today's Tokens, Waiting Count, Avg Wait, Clinic Paused Status*).
3. **Queue Actions:**
   - **Call:** Calls the patient into consultation (`Waiting` → `In Consultation`).
   - **Hold / Shift:** Temporarily holds a patient who isn't ready yet (`On Hold`).
   - **Skip (No-Show):** Marks a patient who didn't respond when called (`Skipped`).
   - **Requeue:** Restores a skipped/no-show patient back into the active waiting queue when they return.
   - **Done:** Marks the visit completed.
4. **Emergency / Priority Alerts:** Priority walk-ins or urgent cases are visually badged and prioritized in the queue so receptionists can call them immediately.

### C. Doctor Journey (`Doctor View`)
1. **Embedded Doctor Login:** Clicking `Doctor View` opens an inline login prompt inside the tab so each doctor signs in with their Admin-created credentials.
2. **Strict Queue Isolation:** Once signed in, the doctor sees **only their own series** (e.g., *Dr. Kumar · D-Series Only*), never another doctor's patients.
3. **Consultation Workspace:**
   - **Current Patient Card:** Shows token number, patient name, age/gender, and **Reason for Visit**.
   - **Quick Clinical Note:** Optional note box for findings, treatment, or follow-up instructions.
   - **Complete & Call Next:** Saves the visit note, marks the current token `Done`, and automatically calls the next waiting patient.
   - **Pause Queue (Break):** One-click toggle when the doctor steps away; updates the clinic/lobby display status.
   - **Up Next in Queue:** Preview of the next waiting patients in that doctor's series.
4. **Doctor PDF Reports:** Doctors can export daily, monthly, or custom-range **PDF reports** containing only their attended patients, timestamps, and visit reasons.

### D. Clinic Admin Journey (`Admin Settings`)
1. **Clinic Profile & Hours:** Configure clinic name, location, working hours, and QR settings.
2. **Add New Doctor:** Create a doctor profile with specialty, cabin number, consultation hours, average consult duration, **unique token prefix** (`A`, `B`, etc.), and auto-generated login credentials.
3. **Clinic-Wide PDF Reports:** Export patient attendance PDFs partitioned by doctor across daily, monthly, or custom date ranges.

### E. Waiting Room TV Display (`/tv`)
- Full-screen lobby display showing **Now Serving** tokens, **Doctor & Cabin numbers**, **Up Next** tokens, and **Queue Paused** notices so patients stay informed visually.

---

## 4. Role-Based Access Control (RBAC)

The staff sidebar is intentionally streamlined to **4 core tabs** (`Queue Console`, `Doctor View`, `Admin Settings`, `TV Display`):

| Role | `Queue Console` | `Doctor View` | `Admin Settings` | `TV Display` |
| :--- | :---: | :---: | :---: | :---: |
| **Receptionist** | Yes | No | No | Yes |
| **Doctor** | Yes | Yes | No | Yes |
| **Clinic Admin** | Yes | Yes | Yes | Yes |

---

## 5. Technical Architecture & Security

### Repositories & Tech Stack
- **Backend (`STSCAREQ-BE`):**
  - **Framework:** NestJS + TypeScript
  - **Database & ORM:** PostgreSQL 16 + Prisma ORM
  - **Auth & Security:** Argon2id password hashing, JWT short-lived Access Tokens, HTTP-only Refresh Cookies, `@Roles()` / permission guards, global exception filter.
  - **Email & Recovery:** Nodemailer (uses real SMTP when configured in `.env`, or prints `[DEV EMAIL -> ...]` OTPs in the terminal during local development). Enforces strong passwords (`8+ chars, uppercase, lowercase, number, special character`) and **auto-logs in** the user upon successful OTP password reset.
- **Frontend (`STSCAREQ-FE`):**
  - **Framework:** React 19 + TypeScript + Vite
  - **Styling & Forms:** Tailwind CSS v4 (emerald-teal `#0F766E` + light slate `#EEF2F6` design system matching Figma), React Hook Form + Zod schema validation.

---

## 6. Project Status & Roadmap

| Phase / Module | Status | Summary |
| :--- | :--- | :--- |
| **Phase 1: Foundation** | Done | NestJS, Prisma, PostgreSQL 16 schema, React/Vite/Tailwind setup |
| **Phase 2: Auth & Recovery** | Done | Staff Login, Role Guards, Email OTP Forgot Password + Strong Password + Auto-Login |
| **Phase 3: Reception & Admin** | Done | Quick Walk-In, Live Queue Table (`Call/Hold/Skip/Requeue/Done`), Add Doctor, Admin PDF Reports |
| **Doctor View (`feat/doctor-view`)** | Done | Embedded Doctor Login, Isolated Queue Console, Clinical Notes, Pause Toggle, Doctor PDF Reports |
| **Waiting Room TV Display (`/tv`)** | Next | Full-screen live lobby display with cabin & pause indicators |
| **Phase 4: Patient QR PWA** | Next | Public `/c/:slug` QR scan → OTP verification → token booking → live tracker |
| **Production Deployment** | Planned | AWS Free Tier (`ap-south-1`), custom domain + HTTPS, live SMS & SMTP credentials |
