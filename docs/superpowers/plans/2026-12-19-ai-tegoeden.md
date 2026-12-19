# AI-tegoed Implementation Plan

> **For agentic workers:** Native execution (superpowers:executing-plans), final review by a fresh reviewer.

**Goal:** Monthly AI-action credit per Youri AI member, one-off packs via Stripe, owner settings and costs in Cijfers.
**Architecture:** Pure rules in `ai_tegoed_v1/rules.cjs`; state in the billing document (new store ops); member/owner ops in `billing_v1/service.cjs`; pack checkout in both Stripe drivers + webhook; metering at the server dispatch, only when an AI provider is on (`FMZ_AI_PROVIDER=sim` locally).
**Tech Stack:** vanilla Node (node --test), local PG17 through the existing billing pipe.
**Spec:** docs/superpowers/specs/2026-12-19-ai-tegoeden-design.md

## Global Constraints
- MONTHLY: subscription 300, trial 30, personal_coaching 300, complimentary 300, referral 300; owner override 0..5000 per member.
- COST: youri_little_time_propose 1, youri_day_propose 1, youri_onboarding_propose 2, youri_onboarding_adjust 1, fotocheck_review 5.
- PACK: 200 actions, 499 cents, valid 365 days, lookup_key `fmz_ai_pack`.
- WARN at 80% of the monthly credit, once per month. Month = Europe/Amsterdam calendar month.
- Never charge automatically; no real Claude call; sandbox only.

## Review Focus
- Pack bought while the month credit is untouched: month first, pack untouched.
- Same Stripe event twice: one pack, one Geld entry.
- Two spends racing: revision retry, never below zero.
- Member who loses Youri AI with a pack left: pack stays, but no spending without AI access.
- Month rollover: used count starts at 0, notice can fire again.

### Task 1: rules (`ai_tegoed_v1/rules.cjs`, test `ai_tegoed_v1/rules.test.cjs`)
- `monthKey(ms)`, `nextMonthStart(ms)`, `allowance(summary,limit)`, `balance(state,summary,now)`, `plan(state,summary,now,cost)` -> `{ok,mutations,notice}` or `{ok:false,code:'ai_credit_empty'|'ai_no_access'}`.
### Task 2: store ops in `billing_v1/store.cjs` (`ai_use`, `ai_notice`, `ai_pack_put`, `ai_limit_set`) + sim_shift ages packs.
### Task 3: service: `billing_read.aiCredit`, `billing_ai_pack_checkout`, `owner_ai_limit`, `spendAi(actor,op)`; owner rows show usage.
### Task 4: Stripe: `createPackSession` in sim + test driver, sim checkout page/complete for packs, webhook pack grant + Geld + mail; sandbox script creates `fmz_ai_pack` price.
### Task 5: dispatch metering in `durable_local_front.cjs` (provider mode from `FMZ_AI_PROVIDER`), 80% notice via achieve, reply `ai:{source,left}|{paused:true}`.
### Task 6: UI: Abonnement credit block + pack button; owner Beheer limit field; Cijfers AI costs; member AI paused banner.
### Task 7: browser test + sandbox smoke for a pack, screenshots, handover.
