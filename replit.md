# Vehicle Inspection Platform (الفحص الفني الدوري)

## Overview
A Next.js 13 web application for booking vehicle inspection appointments in Saudi Arabia. Arabic RTL interface with Firebase backend for data storage.

## Tech Stack
- **Framework**: Next.js 13.5.1 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS 3.3.3
- **UI Components**: Radix UI primitives + custom components
- **Animation**: Framer Motion 11.x (pinned for React 18.2 compatibility)
- **Backend**: Firebase (Firestore + Realtime Database)
- **Maps**: Leaflet (loaded via CDN)
- **Monitoring**: Sentry (via @sentry/nextjs v7)
- **Package Manager**: npm

## Project Structure
```
app/                    # Next.js App Router pages
  page.tsx              # Landing page (matches inspectiioncar design)
  application/          # Multi-step booking form: personal info → vehicle info → map → date/time
  booking/              # Legacy booking route
  payment/              # Payment form (credit card)
    atm-pin/            # ATM PIN entry
    otp/                # OTP verification
  verify-phone/         # Phone verification
  nafad/                # Nafad verification (teal-themed, confirmation code + OTP)
  stc/                  # STC service
  dashboard/            # Admin dashboard (tabbed layout, stat cards, real-time Firestore sync)
components/             # Shared components
  ui/                   # shadcn/ui base components
  saudi-plate-input.tsx # Saudi license plate input
  phone-verification-form.tsx # Phone verification with approval flow
  atm-pin-form.tsx      # ATM PIN entry
hooks/
  use-redirect-monitor.ts # Reusable Firestore-driven page redirect hook
lib/
  firebase.ts           # Firebase config and helpers
  utils.ts              # Utility functions
  validation.ts         # Form validation (Saudi phone, national ID)
  types.ts              # TypeScript types
  page-routes.ts        # Shared page routing map
```

## Running
- Dev: `npm run dev` (port 5000)
- Build: `npm run build`
- Start: `npm run start` (port 5000)

## Key Notes
- Firebase config is inline in `lib/firebase.ts` (no env vars needed)
- Static export mode (`output: "export"`) was removed for Replit compatibility
- framer-motion pinned to v11.x for React 18.2 compatibility
