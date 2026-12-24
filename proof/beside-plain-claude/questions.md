# Q3 storefront backlog — review & decide

All open storefront issues were checked against the current release. Demo page: all data is made up.

## 1 · Needs your decision

### #18 — Legacy checkout: delete or keep? (keystone — gates 3 others)
The v1 checkout is still linked under “Classic view” and renders a retired promo banner plus a shipping-cost table that no longer matches the rates service. Deleting it moots #21/#25/#29; keeping it means a one-day fix pass.

Options: 🗑 Delete / unlink legacy / 📌 Keep + run the fix pass / 💬 Discuss

### #42 — Checkout A/B test: ship variant B? (experiment)
Variant B shows +1.8pp conversion (n=48,200 sessions over 3 weeks) but a small increase in support tickets about the new address form. Shipping now locks the form change in for the holiday freeze.

Options: 🚀 Ship variant B / ⏳ Extend the test 2 weeks / ❌ Kill the experiment / 💬 Discuss

### #57 — Search vendor renewal: renew, renegotiate, or replace? (contract · due in 3 weeks)
Current vendor is fine but we use 4 of 11 paid features. The open-source alternative handled our catalog in a spike test; migration is ~3 engineer-weeks.

Options: ✅ Renew as-is / 🤝 Renegotiate seats / 🔄 Trial the open-source stack / 💬 Discuss

## 2 · Close candidates

### #23 — Redesign the settings page (superseded)
Filed against the old two-column layout; the account-hub rework (release 24.6) replaced the page entirely. Nothing in the issue survives on the new surface.

Options: ✅ Close / 🚫 Keep open / 💬 Discuss

### #36 — Cart badge count races on slow connections (already fixed)
Fixed by the optimistic-update revert in release 24.4 (the badge now reads from the server snapshot); reproduced-then-verified gone on staging with 3G throttling.

Options: ✅ Close / 🚫 Keep open / 💬 Discuss

## 3 · Build queue

### #31 — Order-history CSV export endpoint (small · unblocked)
Top support ask last quarter (61 tickets). Half-day build against the existing orders view; needs a row cap decision (10k?) noted below if you have one.

Options: 🚀 Go / ⏸ Later / ❌ Drop / 💬 Discuss

### #44 — Sharable wishlist links (medium)
Marketing wants it for the gifting season. Requires a public-token model for wishlists (privacy review needed) plus one new page.

Options: 🚀 Go / ⏸ Later / ❌ Drop / 💬 Discuss
