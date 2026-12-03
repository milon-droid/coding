# «Гражданское дело в РК» Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One self-contained `grazhdanskoe-delo/index.html` with 12 legal functions (RK law) and 8+ explanatory animations.

**Architecture:** Pure logic lives in one object `window.Lex` (no DOM access) so it can be tested from Playwright via `page.evaluate`. UI modules (one per section) read inputs, call `Lex`, render. Shared helpers: `countUp(el, to, fmt)`, `shake(el)`, `confetti()`, `typewrite(el, text)`, reveal-on-scroll observer.

**Tech Stack:** HTML + CSS + vanilla JS, no libraries; localStorage; Playwright (pre-installed) for tests.

**Spec:** `docs/superpowers/specs/2026-12-03-grazhdanskoe-delo-design.md`

## Global Constraints
- Single file, works offline (Google Fonts optional, system fallback).
- МРП: 2023 = 3 450, 2024 = 3 692, 2025 = 3 932, 2026 = 4 325 ₸. Base rate default 16.25 %.
- Fee: property 1 % (individual) / 3 % (entity); non-property 0.5 / 5 МРП; divorce 0.3 МРП; exempt → 0.
- Deadlines: appeal +1 month, cassation +6 months, limitation +3 years; month-end clamp; shift off weekends and RK holidays.
- Article numbers only where confirmed (ГК 178, 297, 353; ГПК 26, 27, 29, 30, 31, 32, 148, 403); footer disclaimer with check date 03.12.2026.
- Light + dark theme; `prefers-reduced-motion` shortens animations.

## Review Focus
- Empty / non-numeric / negative amounts and end date before start → no NaN on screen; field shakes with message.
- ИИН with spaces, 11/13 digits, letters → clear "неверный формат", not a crash.
- Deadline landing on 31st of a shorter month or on a holiday chain (21–23 March) → correct clamp and shift.
- Corrupt or missing localStorage (journal, cards) → page still loads with empty state.
- Very long texts in diff (thousands of words) → stays responsive (cap with notice).

---

### Task 1: Logic core `Lex`
**Files:** Create `grazhdanskoe-delo/index.html` (script part); Test: `scratchpad/test-logic.mjs`
**Produces:** `Lex.checkIIN(str) -> {ok, kind:'ИИН'|'БИН', reason, info}`; `Lex.addTerm(date, {months|years|days}) -> Date`; `Lex.shiftWorkday(date) -> {date, shifted:[reasons]}`; `Lex.claim({who, kind, debt, from, to, rate, penaltyPct, exempt, mrp}) -> {days, penalty, price, fee, feeMrp, warn}`; `Lex.diff(a, b) -> [{t:'eq'|'ins'|'del', s}]`; `Lex.anonymize(text, names[]) -> {html, counts}`; `Lex.scanRisks(text) -> [{id, start, end, level, title, why}]` + `missing[]`.
- [ ] Tests: `checkIIN('900101300014')`-style valid sample computed by the checksum, invalid control digit → ok:false; `addTerm(2026-01-31,{months:1})` → 2026-02-28; `shiftWorkday(2026-03-21)` → 2026-03-24; claim(debt 2 000 000, individual) fee 20 000; diff of "a b c"/"a x c" → del b, ins x; anonymize finds 12-digit ИИН, +7 phone, email, KZ IBAN.
- [ ] Implement, run `node test-logic.mjs` → all PASS.

### Task 2: Shell, styles, calculator UI
- [ ] Header, nav, 12 section cards with verb chips; reveal-on-scroll; calculator form → animated counters; "в конструктор" handoff. Test: fill form, expect price/fee text after 1.5 s.

### Task 3: ИИН, contract risks, anonymizer, diff UIs
- [ ] Invalid ИИН shakes; risks highlighted sequentially with count; redaction bars animate; diff renders ins/del with stats.

### Task 4: Court wizard + document constructor
- [ ] Wizard tree (parties → real estate → contract clause → category) with drawn path; doc constructor (претензия/иск) with typewriter, copy, download.

### Task 5: Glossary, cards, quiz, drag-and-drop
- [ ] Glossary search/filter with highlight; cards flip + know/repeat persisted; 10 cases with score counter and confetti ≥ 80 %; DnD (pointer events + arrow buttons) with check, shake, confetti.

### Task 6: Journal of deadlines
- [ ] Add/delete/done; auto deadline by type; sort by nearest; FLIP animation; localStorage with safe parse.

### Task 7: Verify and ship
- [ ] Playwright smoke over all 12 functions, zero console errors, screenshots light/dark; commit and push to `ccr-70108bbb-nxi4m0`.
