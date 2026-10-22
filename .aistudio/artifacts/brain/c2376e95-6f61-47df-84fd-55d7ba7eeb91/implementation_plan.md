# CyberAura Visual & Mobile Experience Overhaul

Comprehensive visual modernization and mobile layout fix for CyberAura Academy, elevating the platform into a dark-luxury cyberpunk cybersecurity learning experience with flawless mobile responsiveness, an interactive module preview system, and enhanced typography.

## User Review & Critical Decisions

> [!IMPORTANT]
> The mobile navigation issue where the hamburger menu ("3 lines option") was pushed off the right edge of the screen was caused by an oversized flex container in the header containing both the brand logo, a wide "Explore Course" button, and the hamburger button with rigid non-shrinking dimensions (`shrink-0`). On mobile viewports (<640px), the combined width exceeded the screen width. We will resolve this by prioritizing a clean, touch-friendly 44px hamburger button on mobile, hiding the redundant header button on extra-small screens, and eliminating all horizontal page overflow.

- **Confirmed Decision 1 (Mobile Navigation & Layout)**: Fix top navigation header layout so the 3-line hamburger menu stays comfortably within the viewport on all mobile devices with 44px touch hitbox and zero horizontal overflow.
- **Confirmed Decision 2 (Visual Aesthetic)**: Cyberpunk dark luxury theme with deep obsidian backgrounds (`#07070A`), refined burgundy (`#800020`), subtle cyber-gold accents (`#D4AF37`), cyan data telemetry highlights, and glassmorphic card surfaces.
- **Confirmed Decision 3 (Prioritized Upgrades)**: Modernize the Hero section, 15 core module cards, pricing checkout block, interactive module asset preview drawer/modal, and sample video chapter showcase.

---

## 1. Overview & Core Concept

- **What It Does**: CyberAura is a high-impact cybersecurity training academy offering a 15-module curriculum with 180 specialized digital assets (master videos, master audio, PDF cheat sheets, architecture breakdowns) and upcoming practical labs. This upgrade delivers an executive-grade aesthetic overhaul, fixes all mobile viewport clipping, and adds rich interactive preview capabilities.
- **Target Audience / Persona**: Aspiring and practicing cybersecurity analysts, SOC operators, penetration testers, and security engineers seeking structured curriculum and practical domain mastery.
- **Key Value**: A seamless, polished experience across mobile and desktop that builds immediate trust, clearly demonstrates the 180-asset curriculum depth, and provides a friction-free enrollment funnel.

---

## 2. User Experience & Visual Design

### Key User Flows
1. **Mobile Navigation Flow**: User opens the mobile site on any phone (360px–430px). The header presents the CyberAura brand lockup on the left and a prominent, clearly visible 3-line hamburger button on the right. Tapping the hamburger smoothly animates an open drawer with clear touch targets ($\ge 44\text{px}$), navigation links, instant currency switch, and direct enrollment button.
2. **Interactive Video Showcase Flow**: User scrolls to or taps "Watch Sample Lecture". The video player is framed in a modern glassmorphic terminal with interactive chapter buttons (00:00 Hacker Myth, 00:32 OSI vs TCP/IP, 01:35 Port Scanning & Nmap, 03:37 ARP Spoofing). Clicking any chapter dynamically seeks to the exact timestamp with visual feedback.
3. **Module Exploration & Deep-Dive Flow**: User views the 15 Curriculum Modules, filterable by domain category (Foundations, Operations & Defense, Offensive & Threat Intel, Governance & Cloud). Clicking "Inspect Module Assets" opens an interactive modal revealing the exact breakdown of the 12 assets in that module.
4. **Friction-Free Checkout Flow**: User selects their payment preference (International Card at $15 or Pakistan EasyPaisa/JazzCash at PKR 1,000) with dynamic price calculation, instant payment instructions, and direct checkout link.

### Visual Identity & Theme
- **Aesthetic Direction**: *Cyberpunk Dark Luxury* — deep obsidian void, brushed metallic borders, warm gold accents, rich burgundy brand presence, and high-visibility cyan data indicators.
- **Color Palette**:
  - Neutral Canvas: Obsidian Black (`#07070A`, `#0B0B11`)
  - Elevated Surfaces: Deep Slate Card (`#12121D`), Subtle Borders (`#1E1E2F`, `rgba(212, 175, 55, 0.15)`)
  - Primary Brand Accent: Rich Burgundy (`#800020`, Hover: `#9B1138`)
  - Luxury Brand Accent: Cyber Gold (`#D4AF37`, Light: `#F3E5AB`)
  - Data / Telemetry Accent: Electric Cyan (`#06B6D4`, Sky: `#38BDF8`)
- **Typography & Hierarchy**:
  - Display & Headlines: `Plus Jakarta Sans` in weights 700 & 800 with tight tracking and balanced wraps (`text-wrap: balance`).
  - Technical Data & Numerals: `JetBrains Mono` with `tabular-nums` for all stats, prices, and timestamps.
  - Body Copy: `Plus Jakarta Sans` (400/500) with generous line heights (`leading-relaxed`) and accessible contrast (WCAG AA).
- **Zero-Pill Discipline & Clean Metadata**:
  - Eliminate cluttered nested capsule badges.
  - Use clean unboxed metadata with subtle typographic separators (`·` or `/`).
  - Reserve rounded containers strictly for functional buttons and interactive filter tabs.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Responsive Header Layout & Mobile Button Visibility**
  - *Chosen Approach*: On extra-small screens (`< 640px`), hide the secondary "Explore Course" button from the header bar and allocate full breathing room between the brand wordmark and the 3-line hamburger menu button. Ensure the hamburger button has a minimum $44 \times 44\text{px}$ touch target with `min-w-[44px]` and right margin alignment.
  - *Why*: Eliminates header overflow that pushed the button off-screen while maintaining quick access to the enrollment CTA directly inside the mobile drawer and hero.
  - *Alternatives Considered*: Shrinking the logo and text down to illegible micro-sizes (rejected because it compromises brand legibility).
- **Decision 2: Elimination of Global Horizontal Scroll / Overflow**
  - *Chosen Approach*: Enforce `overflow-x-clip` or `overflow-x-hidden` on outer layout wrappers, set `max-w-full` on all flex child containers, and ensure all grid items have `min-w-0` so text wrapping functions correctly.
  - *Why*: Prevents mobile Safari and Chrome from panning sideways when wide elements expand.
- **Decision 3: Interactive Module Catalog with Category Filter Tabs**
  - *Chosen Approach*: Add interactive category filter tabs (All, Network & Systems, Threat Hunting & SIEM, Cloud & Advanced Defense) so students can explore the 15 modules comfortably without endless scrolling on mobile.
  - *Why*: Significantly improves information density and usability for mobile users while highlighting the comprehensive scope of the curriculum.

---

## 4. Technical Architecture & Data Strategy

### Technical Architecture Diagram

```
┌────────────────────────────────────────────────────────────────────────┐
│                        CyberAura Web Application                       │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│  [ Sticky Navigation Header ]                                          │
│  ├── Brand Lockup (CyberAura Logo + Wordmark)                          │
│  ├── Desktop Nav Links (Home, Modules, Labs, Webinars, About, Contact) │
│  └── Mobile Nav Trigger (44px Hitbox, Fixed Viewport Alignment)        │
│                                                                        │
│  [ Mobile Drawer Overlay ]                                             │
│  ├── Quick Nav Links + Category Jumpers                                │
│  ├── Currency Selector (USD $15 / PKR 1,000)                           │
│  └── Instant Checkout CTA Button                                       │
│                                                                        │
│  [ Hero Showcase ]                                                     │
│  ├── 2-Column Responsive Grid (Text Proposition + Emblem Card)         │
│  ├── Verified Curriculum Metrics (15 Modules · 180 Assets)             │
│  └── Dual Primary CTAs (Buy Mega-Bundle · Watch Sample Lecture)        │
│                                                                        │
│  [ Sample Lecture Video Studio ]                                       │
│  ├── Responsive 16:9 Embedded Video Player                             │
│  ├── Interactive Chapter Seek Scrubber (Timestamps + Highlights)       │
│  └── Syllabus Outcomes & Asset Breakdown                               │
│                                                                        │
│  [ 15 Core Modules Interactive Catalog ]                               │
│  ├── Category Filter Tabs (All / Network / SIEM / Cloud / Defense)     │
│  ├── 15 Responsive Domain Cards with Asset Count Badges                │
│  └── Interactive Modal: 180-Asset Vault Deep-Dive Inspector            │
│                                                                        │
│  [ Dynamic Currency & Checkout Engine ]                                │
│  ├── Real-time Switcher: Card USD ($15) vs PKR (₨ 1,000)               │
│  ├── EasyPaisa, JazzCash, & Local Pakistani Banking Guides             │
│  └── Verified Security & Instant Access Assurance                      │
│                                                                        │
└────────────────────────────────────────────────────────────────────────┘
```

### Component & State Mapping
- `toggleMobileMenu()`: Toggles the mobile navigation drawer with backdrop transition, switches hamburger icon to close icon, and locks body scroll when drawer is open.
- `setCurrency(currency)`: Dynamically updates the pricing display, Pakistani payment details (EasyPaisa/JazzCash), and checkout link text across the entire page.
- `filterModuleCategory(cat)`: Filters the 15 modules grid smoothly based on domain category (Foundations, Operations, Offensive, Cloud).
- `openModal(modalId)` / `closeModal(modalId)`: Controls the Asset Vault inspector modal, Contact modal, and Webinar registration modal with ESC key and backdrop click dismissal.
- `seekVideo(timestamp)`: Interactive chapter scrubber for the sample lecture.

---

## Verification & Acceptance Criteria
1. **Mobile Navigation Test**: On viewports 360px, 375px, 390px, and 414px, the hamburger button is 100% visible, comfortably inset from the right screen edge, and never pushed off-screen.
2. **Zero Horizontal Scroll**: Page width is strictly bounded to the viewport with no horizontal panning.
3. **Visual Aesthetics**: Clean luxury cyberpunk atmosphere with balanced typography, no AI slop, no awkward pill badges, and refined visual hierarchy.
4. **Interactive Handlers**: All buttons, currency switches, chapter scrubbers, and modals operate with working click handlers.
