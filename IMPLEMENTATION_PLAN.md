# Pilot review and implementation plan

Review baseline: commit 28305d5, MahaIT discussion draft §§4–8 and PugArch Phase 1 draft §§02–08. The two drafts do not constitute final approval of payment routing or deduction rules.

**Decision:** keep the portal in controlled testing. A passing simulated settlement and a healthy API do not establish production readiness.

## Wave 1 · Correctness and access controls

| Finding at baseline | Engineering change | Acceptance test |
|---|---|---|
| A reviewer could approve a newer price or KYC submission from an old tab. | Bind decisions to the reviewed record timestamp and compare again at write time. | A changed SKU returns conflict and stays unapproved. |
| Project creation could automatically approve funds. Department users could create unrelated organisations. | Separate creation from approval, restrict registration to the administrator and check the creator identity. | Creator cannot approve their own project. A second reviewer can. |
| A transferred account retained upload ownership by user ID. | Bind evidence to the role and assignment at upload and recheck current record access. | After reassignment, neither download nor reuse succeeds. |
| An order could extend beyond the requested term. Month-end arithmetic could silently add days. | Bound validity to the sanctioned duration and clamp to the end of short months. | Reject backdating and extended terms. Cover leap years. |
| Reusing a treasury reference or stale payment state could create misleading ledger records. | Validate the current version and references in the settlement transaction. | Reject a duplicate reference, stale review or a second disbursement. |
| The dashboard exposed controls to roles without the corresponding API permissions. | Align screens and API permissions and explain conflicts to users. | Exercise the workflow with independent accounts and verify phone navigation. |

## Wave 2 · Pilot acceptance

1. **MahaIT and Finance** decide the statutory signatory, direct versus pooled routing, whether bulk payments share a voucher, tax exceptions, rounding rules and approved document templates. Record a signed decision before changing settlement behavior.
2. **PugArch engineering** implement the confirmed rules and test split, duplicate, reversed and disputed payments with anonymized fixtures. Reconcile the invoice register, usage and ledger to independently prepared expected totals. Existing transfers must remain traceable.
3. **MahaIT operations** nominate two or three departments and providers. Pilot officers should perform registration, rejection, revision, work ordering, disputed billing and settlement independently. Capture evidence of every handoff, translation defect and unresolved exception.
4. **Infrastructure and security** confirm Indian hosting, key management, retention, malware scanning, restore tests, MFA enrolment and recovery. Rehearse backup recovery in isolation and obtain accessibility and security assessments with remediation evidence.
5. **Integration owners** provide sandboxes for SSO, signatures, identity and bank verification, messaging and treasury. Verify signed callbacks, retries, idempotency and reconciliation before enabling external effects.

## Wave 3 · Wider rollout

Define the canonical provider usage format before adding billing connectors. Compare automated data with monthly file totals for each provider. Establish SLA measurement, penalty and appeal rules. Load-test role-scoped analytics, exports and concurrent approvals at expected scale. Agree numerical performance and availability targets with MahaIT. Publish operational manuals, support ownership and incident procedures before rollout.

## Verification

Use the isolated database procedure in [PILOT.md](PILOT.md). Never run the workflow test against a shared database. Run backend TypeScript checks, frontend lint and production build, and the full test suite including the pilot test. A skipped pilot test is not acceptance evidence. Verify the public demo separately from server-enforced access controls.

## Follow-up release

Implemented conditional second-step verification, enrolment-based session invalidation, a production demo switch, explicit origin configuration, role queues, request history, spending export and three-month estimates, spreadsheet validation, a local scanner adapter and a read-only deployment check. See PILOT.md for setup. No automated funds movement is enabled.

The isolated restore rehearsal matched 23 invoices, INR 27,140 gross, INR 13,680 disbursed, 443 audit events, 26 files and four enabled triggers on synthetic data. The local preflight correctly blocked the development configuration. Repeat with the actual hosting, runtime identity and scanner. The hosted pilot has no production clearance.

Pending development depends on signed routing, tax and SLA decisions and external sandbox access. Remaining work includes split and batch allocation, credits, refunds and reversals, provider connectors, automated penalties and appeals, identity and bank verification, SSO, e-signatures, notification delivery and treasury confirmation. Accessibility, Marathi coverage, load and security testing, production recovery and departmental acceptance remain open. Keep these as release blockers for the affected services.
