---
name: mcy-design-gate
description: Gate before coding or shipping anything an MCY user sees or does (learner app, staff workspace, emails, public pages) - new screens, flow or layout changes, navigation, notifications, consent, empty/error/limit states. Find the Owner-approved prototype on the MCY design canvas Artifact; if none, design it there first, review it for target users, performance and security, and wait for Owner approval. Use with mcy-change-review at the start of every task.
---

# MCY design gate

Owner rule (2026-11-30): before any coding or rollout of an item, check that it has an **Owner-approved prototype on the design canvas**. If it does not, design it first; every new design goes through a UI/UX review centred on the target users, plus performance and security, before the Owner approves it. Only then write code. This skill is guidance, not a technical lock; the plan file records that the gate passed.

Design canvas (Artifact, type Design): https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg. Pages are linked as `#page-<id>`, boards as `#artboard-<Name>`. Product decisions: [PRODUCT_DECISIONS](../../../docs/product/PRODUCT_DECISIONS.md); brand and copy: [mcy-brand-ux](../mcy-brand-ux/SKILL.md).

## When it applies

- Applies: anything a learner, teacher or the Owner sees or does — new screen, sheet, flow, tab or navigation change, layout or hierarchy change, copy that changes meaning or navigation, notification or email, consent or data-choice screen, paywall, empty/loading/error/limit states.
- Exempt (say so in one line in the plan): a bug fix that restores the approved design without changing layout or flow, backend-only or test-only work, tooling and docs, a copy typo. When unsure, it applies.

## Steps

1. **Look up.** Read the canvas (`canvas.json` lists pages and boards) and find the board that covers the item. A board counts as approved only when the Owner said so in chat or in the plan/decision docs, with a date; "chờ Owner duyệt" on a board means not approved. Record the board link in the plan's **Thiết kế** line.
2. **Design if missing or changed.** Add a board to the canvas in the existing style (phones 390×844, `chut.css`/`map.css`, Vietnamese, brand tokens, no emoji) showing every state: first use, returning, empty, loading, error, limit reached, reduced motion. Draft copy is labelled as draft; "đã chốt" copy is never changed without the Owner. Never put private data (emails of teachers or learners, keys) on the canvas: it is shareable.
3. **Review the design** on a board next to it (the R0 board of page "Tái cấu trúc 1.0" is the model):
   - **Target users at the centre:** name the personas it serves (first-time guest, regular learner with an account, someone in pain or cautious, teacher on a tablet, the Owner as reviewer) and check each one's job on the screen: taps to the goal (guest ≤ 3 taps to a playing lesson), one primary action per screen, safety path always visible and never paywalled, honest self-report wording, no medical or outcome claims, readable on a narrow phone, touch targets ≥ 44 px, text not carried by colour alone, screen-reader labels.
   - **Performance:** extra network calls on the first screen, bundle growth (lazy routes for new pages), image weight and lazy loading, work on low-end Android (Air1 Ultra), iOS 15 CSS/JS limits ([mcy-ios-compat](../mcy-ios-compat/SKILL.md)), offline/slow-network behaviour.
   - **Security and data:** what data is shown, stored or sent and to whom; consent needed; RLS/RPC boundary and risk tier (R0–R3, [review matrix](../mcy-change-review/references/review-matrix.md)); teacher/learner separation; nothing secret or private in the UI or the canvas.
   Mark each check `đạt`, `cần đo` or a risk tier, and list what stays open.
4. **Owner approval.** Send the Owner the board links with the review in plain Vietnamese and stop. Record the approval (date, board link, any changes asked) in `PLAN.md` or the plan file; never write approval on the Owner's behalf. Changes the Owner asks for go back to step 2.
5. **Code against the board.** The approved board is the source of truth for layout, hierarchy, copy and states. If implementation must differ (runtime contract, iOS 15, performance), update the board and ask again rather than diverging silently. The handoff names the board and any difference.

## Report

In the Vietnamese report, **Đã kiểm** names the board(s) and approval date; **Chưa kiểm** lists review items still `cần đo`.
