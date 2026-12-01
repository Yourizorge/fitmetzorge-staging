# 6E-11 private evidence retention — 1 December 2026

Status: **PRIVATE STORAGE SMOKE PASS; COMPONENT TRANSFER NOT IMPLEMENTED**.
Starting proof commit: `6ee8d14979dc33c8fa026622a5bce6704c0ef17b`.
After the initial discovery below, the owner explicitly authorized one new private
GitHub evidence repository and 90-day retention. The owner separately confirmed
that additional paid Actions usage is blocked by a hard $0 limit. No billing
setting, credential, hosted database or PG17/Auth component was changed or run.
Existing historical evidence remains unchanged.

## Actual discovery

Read-only GitHub repository metadata confirms `Yourizorge/fitmetzorge-staging`
is **public**. The authenticated connector reports repository administration/read/
write permissions; these permissions do not make public artifacts private.

Five scoped REST GET requests, using existing Git authentication in memory only,
returned HTTP 200 on 1 December 2026:

| Metadata | Observation | Consequence |
|---|---|---|
| Repository Actions runners | 0 | No existing repository runner with persistent private local disk identified |
| Repository Actions secret names | 0 | No configured repository secret supplying a private evidence destination |
| Repository Actions variable names | 0 | No repository evidence destination/retention configuration |
| Environments | `github-pages` only | Not a private evidence destination; no environment changed |
| Component workflow runs on `phase6e11-proof` | 0 | The new component attempt has not been consumed |

No secret values were returned or recorded. This inventory does not claim that
uninspected external accounts or organization resources do not exist; none is an
authorized, configured storage route for this component.

The current workflow uploads only `public-component-summary.json`, with one-day
retention. Raw files remain on the ephemeral runner. A one-day public summary
does not satisfy durable private original retention. GitHub documents artifact
downloads as available to signed-in users with repository read access:
[Downloading workflow artifacts](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts).
No authentication barrier on downloads was treated as confidentiality.

The existing local task directory is outside Git/Pages and survives the runner.
Its observed ACL grants the local owner, SYSTEM, administrators and the Codex
sandbox identities access; it is not an owner-exclusive vault. No existing runner-
to-directory transfer route or explicit retention policy was found. No matching
FMZ/PHASE6E/STAGING evidence/storage/retention environment-variable names were
present. No broad personal credential-store search was performed.

Docker CLI was not available at the checked local command/standard installation
locations; `wsl --list --quiet` reported that WSL is not installed. No stack,
distribution or alternative runner was started or installed.

## Initial admission block, preserved as historical context

At initial discovery, **private write/read/hash smoke test: NOT RUN**. No destination met
all required properties: existing authorization, runner reachability, restricted
read access, persistence after runner loss, explicit retention and retrieval.
A local temporary-file hash test would not prove the missing transfer or policy.

The owner's subsequent explicit decision resolved the destination/retention
authorization. Public repository visibility was not changed; public encrypted
uploads and broad cross-repository credentials were not used.

## Created destination and actual smoke result

- Destination: [Yourizorge/fitmetzorge-staging-evidence](https://github.com/Yourizorge/fitmetzorge-staging-evidence), repository ID `1479036277`.
- Authenticated API confirms `private=true`, `visibility=private`; anonymous repository and artifact requests return 404. The collaborator inventory contains only the owner account.
- Native Actions artifact/log retention is **90 days**, verified through `/actions/permissions/artifact-and-log-retention`. This policy does **not** make Git history expire. Raw evidence is therefore not committed to Git.
- Workflow source: `3836854fcd13c541f583700b1cb94559fccfe2b8`; workflow SHA256 `14588108473a83e3f088e794189b9a040fa3c997efe7126623d66c212c6e5b2b`.
- [Storage-only run 46610783326](https://github.com/Yourizorge/fitmetzorge-staging-evidence/actions/runs/46610783326), job `142515196705`, attempt 1, **success**. No checkout, package installation, database, Auth service or application test. Maximum job duration: 2 minutes.
- Artifact `15469105130`: 326-byte ZIP containing exactly one 192-byte synthetic `smoke.json`. Closed fields are format, random test nonce, source commit, synthetic flag and `PG17_Auth_attempt_used=false`; no credentials or personal data.
- ZIP SHA256: `62f47ca9a4f4d696fa74b8fe5c4c2049508fe392aa9ac1588c50698af9485c70`.
- Receipt SHA256: `03ae69c2833b0c0c30258f22f84e3d305798ae9fc9205d0093f31067450fff62`.
- Original bytes were retrieved after job completion, checked against the locally constructed expected bytes and GitHub's artifact digest, and retained locally outside Git/Pages.
- Native expiry: **2027-03-01 08:51:23 UTC**, or **1 March 2027, 09:51:23 Europe/Amsterdam**. Creation metadata is 2026-12-01 08:51:31 UTC; the eight-second difference reflects the workflow retention timestamp.
- After successful readback, the storage-only workflow was disabled. The API confirmed `disabled_manually` at 2026-12-01 09:00:38 UTC. The artifact and its expiry remain intact; no second storage run was started.

The first storage dispatch used a commit SHA as the REST `ref` and returned HTTP
422; the subsequent read found zero runs. The documented API requires a branch or
tag. One explicit correction used `main` after verifying its exact source SHA;
this created the single successful storage run. The rejected request/initial
intent remain preserved. There was no automatic retry and no PG17/Auth dispatch.
[GitHub workflow dispatch reference](https://docs.github.com/en/rest/actions/workflows#create-a-workflow-dispatch-event).

The Actions allowance could not be independently retrieved: legacy and enhanced
billing endpoints returned 404, and the read-only browser could not attach. The
hard $0 overage cap is **owner-confirmed**, not falsely reported as API-proven.
No paid facility or higher spending limit was activated.

## Cost accounting and remaining component boundary

Storage discovery/setup/verification are preflight, separate from the unused
PG17/Auth attempt. The locally recorded native HTTP ledgers contain 32 explicit
requests through successful readback: five initial discovery requests plus 27
creation/setup/dispatch/readback requests (including the rejected POST). Connector
repository/file/job/artifact calls are separately recorded, not silently counted
as zero. The artifact-download connector's internal redirect/request count is not
claimed known. Readback itself uses one authenticated API redirect and a separate
credential-free storage GET. Signed download URLs are not written to reports/Git.

Disabling the completed workflow and verifying its disabled state added two
explicit native HTTP requests: **34 in total**, including closure. This is not a
claim about unobserved internal requests of connector or upload-action clients.

The job contains one shell/Python receipt-production step and one pinned
`actions/upload-artifact` step. Its internal HTTP operations are not a measured
upper bound. **SQL commands and Supabase Auth dispatches for this storage smoke: 0.**
HTTP requests, runner processes, bytes and database statements are not summed as
interchangeable units. The component's 2338+11=2349 cap is unchanged.

This PASS proves a private destination, restricted access, durable storage beyond
runner lifetime, retrieval/hash identity and native 90-day expiry. It does not
prove transfer of real component originals from the currently public component
runner: its repository-scoped token cannot simply be assumed to write artifacts
into this private repository. No existing broad personal credential was copied
into a runner. That exact source/run-bound transfer and its bounded failure path
remain to be integrated before the component is admitted.

The other independent blocker remains the unknown cold-start/internal Auth/
cleanup command bound documented in [the component boundary](PHASE6E11_COMPONENT_BOUNDARY_20261201.md).
No new component or hosted attempt was dispatched. No Supabase operation occurred.
`READY=false`. Independent product work continues.
