# Competitive feature list: KidHub vs msphere vs Illumine

| | |
|---|---|
| **Purpose** | Know exactly where KidHub stands against the two Montessori-focused platforms Bright Star Children's Montessori is most likely to compare it with, and what to build next |
| **Researched** | December 11, 2026, from each company's own public website and App Store listing ([§8](#8-sources)). Third-party review figures are labeled as such. |
| **Related** | [PRD-MONTESSORI.md](PRD-MONTESSORI.md) (what we're building), [COMMERCIALIZATION.md](COMMERCIALIZATION.md) (roadmap), [PACKET-GENERATOR.md](PACKET-GENERATOR.md) |

> **How to read this.** Competitor columns reflect what each company **says on its own public pages**, not a hands-on test. Marketing pages can overstate, and features differ by plan. Book a demo with each before quoting any of this to a customer, and re-check every quarter. Never publish a comparison page from this without legal review (see COMMERCIALIZATION §7.4).

---

## Contents

1. [The short version](#1-the-short-version)
2. [The two competitors at a glance](#2-the-two-competitors-at-a-glance)
3. [Feature list](#3-feature-list)
4. [Where each one leads](#4-where-each-one-leads)
5. [What this means for KidHub](#5-what-this-means-for-kidhub)
6. [Pricing and packaging](#6-pricing-and-packaging)
7. [Questions to settle with demos](#7-questions-to-settle-with-demos)
8. [Sources](#8-sources)

---

## 1. The short version

- **Both competitors are "one Montessori platform for the whole school":** record keeping (the Presented/Working/Mastered progress matrix and observations), daily care, family app, admissions, tuition billing with online payments, forms, and native iOS/Android apps. Illumine markets it as "Replace 5 Tools with 1. Purpose-Built for Montessori."
- **KidHub matches them on daily operations**: attendance with approved-pickup checks, care logs, daily reports, messaging, billing records, staff, multi-school dashboards, security. **It does not yet have Montessori record keeping**: no curriculum library, no progress matrix, no progress or conference reports. That's PRD milestone M1–M2, and it's the gap that decides a Montessori sale.
- **Things I previously described as KidHub advantages are not unique.** Illumine lists **live video access** for parents and **multi-site dashboards**, and msphere supports **multiple campuses**. KidHub's real differences are narrower:
  - **Privacy controls enforced in the database:** per-room camera viewing windows, video approval per family member, expiring video links, two-step verification, and an audit log.
  - **Explainable safety alerts:** ratios, overdue care, missed check-outs, expired certifications.
  - **The Packet Generator:** a curiosity question becomes a printable, illustrated Montessori packet.
- **Curriculum content is the competitors' strongest asset.** msphere licenses materials from **Montessori Teacher Preparation of Washington (MTP)**, a Washington training center. Illumine ships **"AMI- and AMS-aligned lesson sets"** and partners with **The Montessori Foundation** and its president, Tim Seldin. KidHub has no licensed content, and the PRD forbids copying training albums.
- **msphere is local to Bright Star.** Its advisors and licensed materials come from MTP of Washington, and Bright Star is in Washington. If Bright Star's guides trained at MTP, msphere's materials will feel familiar to them. Ask about this early.
- **Price signal:** msphere publishes **$4.99 per active student per month**, flat. Illumine publishes no prices: plans are sized by number of centers, with monthly to annual contracts.

---

## 2. The two competitors at a glance

| | **msphere** | **Illumine** |
|---|---|---|
| What it is | "Montessori school software": record keeping plus school management, with an optional AI assistant ("Bloom") | A general childcare platform with a dedicated Montessori edition; positions itself as "AI-first" |
| Who it's for | Montessori and early-childhood schools | Single centers to large multi-site groups, with Montessori, preschool, daycare, kindergarten and enterprise editions |
| Montessori credentials | Advised by Sharron Reece (Program Director, MTP of Washington); licensed MTP materials in its library | Partnership with The Montessori Foundation; quotes from Tim Seldin (its President) and from Guidepost Montessori's SVP of Technology |
| Size and traction | Early stage: **1 rating** on the App Store | Claims **"4,000+ childcare centers"** on its Montessori page and "600+ centres" on its pricing page (inconsistent). Third-party: **4.4/5 from 106 reviews** on Capterra |
| Apps | Native iOS and Android apps for teachers and families, plus web | Parent app (iOS/Android), web; check-in by QR code and geofence |
| Pricing | **$4.99 per active student per month**, one flat rate, demo required (no self-serve trial) | Not published. Plans: **Essentials** (1–2 centers), **Growth + AI** (3–10), **Enterprise** (10+). Monthly, quarterly, semi-annual or annual contracts; per-center or per-student packages |
| Switching help | Not stated | "White-Glove Migration", "We switch you over in 4 hours"; a specific migration offer for Transparent Classroom users |
| Security claims | "Student data is encrypted at rest and in transit" | "We put child privacy & protection first" (no specifics on the pages read) |
| Other | Donates $1/day per school to early-childhood charity | Office addresses in Delaware (US), Singapore and Kuala Lumpur |

**Third-party caution on Illumine:** review-site summaries mention connection issues and describe its live stream as "poor and slow". These are individual reviews, not a test.

---

## 3. Feature list

**Legend:** ✅ offered · ◐ partial or limited · ❌ not offered · ? not stated on the pages read · **(plan)** only on some plans or as an add-on

### 3.1 Montessori record keeping

| Feature | KidHub | msphere | Illumine | KidHub plan |
|---|---|---|---|---|
| Curriculum library by Montessori area | ❌ | ✅ "the full Montessori scope", albums | ✅ "AMI- and AMS-aligned lesson sets", "loaded for you" | PRD F2 (M1) |
| Licensed curriculum content | ❌ | ✅ licensed MTP of Washington materials | ✅ AMI/AMS-aligned sets (licensing not stated) | **New:** content partnership ([§5](#5-what-this-means-for-kidhub)) |
| Progress statuses | ❌ | ✅ **Presented, Working, Mastered** | ✅ **planned, introduced, practiced, mastered** | PRD F1.4 + F3 (M1); add optional "Planned" |
| Progress matrix (children × materials) | ❌ | ✅ "tap-and-drag progress matrix" | ✅ "Progress grid" | PRD F3.3 (M1) |
| Observations from a phone | ◐ "Milestone" entries in the care log | ✅ quick note **or voice capture**, timestamped, attributed | ✅ | PRD F4 (M1); voice capture is new |
| Approval before families see observations | ◐ photo approval only | ✅ "on your school's terms" | ✅ "Approval flow for activities and observations" | PRD F4.2 |
| Follow-ups / next step per child | ❌ | ✅ "Action items" | ? | PRD F3.5 "Ready for next" |
| Lesson planning | ❌ | ? | ✅ lesson plans; AI "Lesson generator" **(plan)** | PRD F5 |
| Portfolios | ◐ Milestones page | ✅ | ? (records and reports) | PRD F6 (M2) |
| Conference / progress reports | ❌ | ✅ AI-drafted conference talking points (Bloom) | ✅ "Conference reports that fill themselves from records" | PRD F7, F8 (M2) |
| Circle Time | ❌ | ✅ | ? | **New** (small) |
| Classroom materials library / printables | ✅ **Packet Generator** (AI packet from a curiosity question, PDF) | ✅ licensed MTP worksheets and presentation guides | ? | Shipped; licensed library is new |
| Assessments | ❌ | ? | ✅ "Experience Assessments" **(add-on)** | Out of scope (no grading) |

### 3.2 Classroom and daily care

| Feature | KidHub | msphere | Illumine |
|---|---|---|---|
| Attendance | ✅ staff check-in/out | ✅ | ✅ |
| Approved-pickup check at checkout | ✅ server-enforced | ? | ? |
| Family self check-in | ❌ | ✅ **kiosk, geofence and parent** check-in | ✅ **QR + geofence** |
| Emergency roster | ◐ printable roster planned | ✅ | ? |
| Meals, naps, diapers, bottles, incidents | ✅ multi-child logging | ✅ | ✅ "daily updates" |
| Care timers (diaper/bottle overdue) | ✅ | ? | ? |
| Photos | ✅ with director approval | ✅ | ✅ |
| Videos in the family feed | ❌ | ✅ | ✅ |
| Volunteer coordination | ❌ | ✅ | ? |

### 3.3 Families

| Feature | KidHub | msphere | Illumine |
|---|---|---|---|
| Daily report / journal | ✅ daily report timeline | ✅ weekly journal | ✅ |
| Two-way messaging | ✅ realtime per-child thread | ✅ | ✅ |
| Message translation | ❌ | ? | ✅ **15–20+ languages** |
| Newsletters | ◐ announcements | ? | ✅ newsletters and campaigns |
| School calendar | ❌ | ✅ | ? |
| Forms and consents | ❌ | ✅ | ✅ enrollment packets with e-signature |
| Online tuition payments, autopay | ❌ (payments recorded manually) | ✅ **Stripe**, autopay | ✅ autopay, **automatic late fees** |
| Live classroom video | ✅ per-room, per-time windows, family approval, expiring links, view log | ❌ not mentioned | ✅ "Live Video Access" (controls not described) |
| Grandparent / video-only access | ✅ | ? | ? |

### 3.4 School operations

| Feature | KidHub | msphere | Illumine |
|---|---|---|---|
| Admissions: inquiries, tours, applications | ❌ | ✅ public interest page, tours, application review | ✅ inquiry CRM, tours, waitlist, automated follow-ups |
| Waitlist | ◐ child status only | ✅ (applicants kept off the roster) | ✅ |
| Tuition plans, split payers | ✅ recurring, split between parents | ✅ recurring tuition plans | ✅ incl. **subsidies, discounts, financial aid** |
| Year-end statements | ✅ | ? | ? |
| Staff time and ratios | ✅ clock-in by room, timesheet CSV, live ratio check | ◐ "staff coordination" | ✅ **staff scheduling**, timesheets, ratios |
| Health forms, immunizations with expiry | ❌ (staff certifications only) | ? | ✅ |
| Licensing compliance | ◐ ratio, check-out and certification alerts | ? | ✅ "Ratios and licensing compliance" |
| Leadership dashboards | ✅ multi-school "Today" + alerts | ✅ curriculum coverage heatmaps, logging cadence, "WOW scores", "at-risk student watchlists" | ✅ "50+ reports and multi-site dashboards", Enterprise command center |
| Multiple campuses | ✅ owner sees every school | ✅ per-campus roster, school-wide billing | ✅ |
| Data migration service | ◐ guide only ([MIGRATION.md](MIGRATION.md)) | ? | ✅ white-glove, "4 hours" |

### 3.5 AI

| Feature | KidHub | msphere ("Bloom", optional) | Illumine |
|---|---|---|---|
| Ask questions about school data | ✅ admin assistant (billing, ratios, attendance, certifications) | ✅ "Ask about a child, a material, or a follow-up" | ✅ "Agentic AI" (licensing insights, reports) |
| Drafts for families (messages, reports) | ❌ (planned, PRD F7.3) | ✅ conference talking points, parent messages | ✅ personalized child reports |
| Activity updates from a photo / voice note | ❌ | ✅ voice notes in the room | ✅ "AI-Powered Activities" from a photo, voice note or short text |
| Leadership summaries | ❌ | ✅ weekly director summaries | ✅ |
| Lesson / material generation | ✅ Packet Generator | ❌ (licensed library instead) | ✅ "Lesson generator" **(plan)** |
| Staffing / shift planning | ❌ | ❌ | ✅ AI shift planning **(plan)** |
| Human review before families see AI output | ✅ policy (PRD §8) | ✅ "You review everything before it goes out" | ? |

### 3.6 Platform, privacy and security

| Feature | KidHub | msphere | Illumine |
|---|---|---|---|
| Native mobile apps | ❌ (mobile web) | ✅ iOS + Android, teachers and families | ✅ |
| Encryption in transit / at rest | ✅ (Supabase) | ✅ stated | ? |
| Two-step verification for admins | ✅ enforced in the database | ? | ? |
| Audit log of sensitive changes | ✅ | ? | ? |
| Per-school terminology | ❌ (planned, PRD F1) | ? | ✅ "Customize terminology, milestones, age bands" |
| 25+ curriculum frameworks (EYFS, state) | ❌ | ❌ (Montessori only) | ✅ "25+ frameworks or fully custom" |

---

## 4. Where each one leads

**msphere leads on Montessori authenticity and simplicity**
- Built Montessori-first, with a respected local training center (MTP of Washington) behind its content and advice.
- One clear price ($4.99/student/month), one product, calm design.
- Voice capture and an optional AI that drafts from records, with review required.

**Illumine leads on breadth, scale and switching**
- The widest feature set: admissions CRM, subsidies, late fees, staff scheduling, immunization tracking, translation, 50+ reports, live video.
- A big brand partner (The Montessori Foundation), enterprise references (Guidepost), and white-glove migration.
- Built for multi-site growth, which matters for an owner with several schools.

**KidHub leads on privacy, safety and openness**
- Privacy controls enforced by the database (row-level security), not just the app. That covers live video windows and approvals, expiring links, two-step verification for admins, and an audit log, all tested automatically.
- Explainable safety alerts that join attendance, staffing, care and compliance.
- Approved-pickup validation and care timers built into the teacher workflow.
- The Packet Generator for curiosity-led printable materials.
- Built around one owner's schools: features can be shaped to her exact process, and there's no vendor lock-in or per-student fee to a third party.

---

## 5. What this means for KidHub

### 5.1 Must-haves to be considered at all (Montessori sale)

These both competitors have; without them KidHub loses a Montessori evaluation regardless of its strengths.

| # | Gap | Where it's planned | Change made to the plan |
|---|---|---|---|
| 1 | Curriculum library + progress matrix + observations | PRD F2–F4 (M1) | Add optional **"Planned"** status before Presented (Illumine uses it; it links to lesson planning) |
| 2 | Conference / progress reports from records | PRD F7–F8 (M2) | — |
| 3 | Online payments and autopay | COMMERCIALIZATION §6.2 | Note **automatic late fees** and **subsidy/financial-aid** support as requirements |
| 4 | Native iOS/Android apps | COMMERCIALIZATION §6.1 | — |
| 5 | Forms and e-signature | PRD F11 | Add **health forms and immunizations with expiry alerts** |
| 6 | Family self check-in | PRD F12 | Add **geofence** check-in alongside kiosk/QR |
| 7 | Admissions (interest page, tours, applications, waitlist) | Was **out of scope** in the PRD | **Moved into scope** as PRD F18 |

### 5.2 Should-haves (competitive parity)

| Gap | Change made to the plan |
|---|---|
| Video clips in the feed | PRD F13 (already planned) |
| Voice capture for observations | Added to PRD F4.4 (was "where supported", now P1 with AI transcription) |
| AI drafts for families and weekly leadership summaries | PRD F7.3 plus new F17.5 (weekly summary for heads of school) |
| Message translation for families | New PRD F19 |
| Per-school terminology | PRD F1 (already planned) |
| School calendar | PRD F10 (already planned) |
| Circle Time and volunteer coordination | Noted as P2 under PRD F5 |

### 5.3 Curriculum content: a strategic decision

Both competitors have content KidHub lacks: msphere licenses MTP of Washington's materials, and Illumine ships AMI/AMS-aligned lesson sets. Options:

1. **Partner with a training center** for licensed materials (as msphere did with MTP). This is strongest for authenticity, but costs money and needs contracts. A different Washington or regional center could be approached.
2. **Import the school's own lesson list** (PRD F2.7). Free, and respects each school's training lineage. This is the default plan.
3. **Write our own starter library** (PRD F2.4). Lesson names plus our own plain-language family descriptions, with legal review, and no album text.

**Recommendation:** start with 2 + 3 for Bright Star, and decide on 1 after asking which training center Bright Star's guides come from.

### 5.4 Positioning against these two

- **Against msphere:** "Everything msphere does for your classrooms, plus live video with real privacy controls, safety alerts across your schools, and a platform built around your own process." Price will be compared with $4.99/student/month.
- **Against Illumine:** "Montessori-native rather than a daycare platform with a Montessori edition; privacy you can verify; no long contracts." Avoid competing on breadth (Illumine wins that) or on brand partners.
- **Stop saying** that live video and multi-site oversight are unique to KidHub; both are offered elsewhere.

---

## 6. Pricing and packaging

| | msphere | Illumine | KidHub (to decide) |
|---|---|---|---|
| Model | Flat per active student | Per center count, or per student; custom quote | See COMMERCIALIZATION §13.1 |
| Public price | **$4.99/student/month** | None | — |
| Contract | Not stated | Monthly, quarterly, semi-annual or annual (annual discounted) | Month-to-month recommended for small schools |
| Trial | Demo only | Demo | Public demo already live |
| Add-ons | None listed | AI pack, Experience Assessments, Premium features (lesson generator) | Live video as an add-on is one option |

For a 100-child school, msphere's list price works out to about $499/month (100 × $4.99), a useful reference point. Comparable Montessori tools seen earlier list from about **$2/student/month** (see PRD-MONTESSORI §14).

---

## 7. Questions to settle with demos

**msphere demo**
- How configurable are the progress statuses and curriculum? Can a school import its own album list?
- What are "WOW scores" and "at-risk student watchlists", and are they visible to families? (Our PRD forbids labels and comparisons that families can see.)
- How are family check-in and pickup authorization handled?
- Export: can a school take all its records with it if it leaves?

**Illumine demo**
- What is included in each plan, and what does a single center pay?
- How does live video access work: per room, per time window, per-family approval, recording? How do they answer the reviews about slowness?
- Which content is included: AMI, AMS, licensed or written in-house?

**Bright Star**
- Which training center did the guides attend (MTP of Washington, or another)?
- Has the school been approached by msphere or Illumine? What did they quote?
- Which of the must-haves in [§5.1](#51-must-haves-to-be-considered-at-all-montessori-sale) would block a switch?

---

## 8. Sources

Read directly on December 11, 2026:

- msphere: [home page](https://msphere.biz/) (features, Bloom AI, MTP partnership, FAQ), [features](https://msphere.biz/features), [pricing](https://msphere.biz/pricing), [compare](https://msphere.biz/compare)
- [msphere on the App Store](https://apps.apple.com/us/app/msphere/id6777834759) (rating count, feature description, privacy labels)
- Illumine: [Montessori software page](https://illumine.app/montessori-software) (feature checklist, testimonials, migration), [pricing](https://illumine.app/pricing) (plans, AI features, contract terms). The ad landing page ([explore.illumine.app/montessori-software](https://explore.illumine.app/montessori-software)) only loads with JavaScript, so its text could not be read.

Third-party (not verified by us):
- [Illumine on Capterra](https://www.capterra.com/p/184692/Illumine/reviews/) (4.4/5, 106 reviews)
- [Illumine on G2](https://www.g2.com/products/illumine-labs-pvt-ltd-illumine/reviews)
- [BeeNet: Montessori software comparison](https://beenet.app/blog/5-best-montessori-computer-software-tools-2026/)
