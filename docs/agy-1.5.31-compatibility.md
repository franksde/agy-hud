# Antigravity CLI 1.5.31 compatibility review

Reviewed 2026-12-15. Base `0a9a1f2` (HUD 0.1.22), candidate `220d4e2`.
Line numbers refer to the candidate. This report records the original findings before fixes. All four were addressed
in 0.1.23. See the [release verification](releases/0.1.23.md) for final results.

## Findings and acceptance cases

1. **A missing reading can display another account's quota.** In
   `src/statusline.ts:549–554` the gap is filled before the missing-reset guard.
   A synthetic two-second-old shared `3p-weekly` sample of 15% with no reset
   produced `Usage 15% left` both without payload quota and with an empty weekly
   bucket. With a 60% five-hour payload it produced `Usage 60% |  15%`.
   The cache contains no owner. The same inputs can occur after switching accounts.
   Age 300 seconds still displays, 301 seconds and future samples are hidden.
   This limits exposure but cannot establish ownership or a window boundary.
   Keep undated readings from the session itself. Omit undated shared readings
   unless ownership and applicability can be established. Test missing, empty,
   disabled and partial payloads after an account switch. The candidate's
   fresh-gap test currently expects the mixed result.
2. **An ended payload window can still be shown.** With a positive payload reset
   one second in the past, 9% remaining, no positive countdown and the undated
   cache above, the HUD printed 9% and the past reset clock. The guard at
   `src/statusline.ts:554` leaves the payload intact and `officialQuotaInfo`
   renders it. This also occurs on the base without a replacement. Suppress
   ended readings when no valid replacement exists. Preserve live sibling
   windows and distinguish epoch and Go zero sentinels from real deadlines.
3. **Two background quota queries can overlap.** The base and candidate share
   a lock between discovery and fallback. In `src/main.ts:769–787` a session
   without a marker can overwrite it after 5 seconds on an activity transition
   or 30 seconds otherwise. The owner check at line 467 runs only before the
   query. In a temporary build, intercept spawn, run the captured arguments
   through `runCli`, return an auth refusal and hold the usage promise open.
   Start 1.5.30 working, age its lock by 6.1 seconds, then start 1.5.31 idle
   without a marker. Both usage callbacks were pending before either completed.
   Require exclusive ownership across both paths through completion. Test
   staggered mixed versions, simultaneous first refusals and stale takeover.
   Verify a late writer cannot replace a newer result.
4. **Future timestamps can suppress recovery.** With a synthetic timestamp one hour ahead, both gates skipped refresh on Node. Rendering
   rejects future undated samples, but `usageRefreshDue` and `usageSkipReason`
   in `src/main.ts` treat negative ages as fresh. After clock rollback the HUD
   can hide quota and skip the refresh until wall time catches up. Test both
   gates with a future cache timestamp and no pending failure backoff.

## Version boundaries

- [1.5.30](https://github.com/google-antigravity/antigravity-cli/releases/tag/1.5.30)
  changed the percentage denominator to the active auto-compaction ceiling.
  The candidate uses the session version and a valid 0–100 percentage,
  including zero. The token pair still shows raw capacity. With 400k of 1M
  and an 800k ceiling, the synthetic result is `50% (400k/1M raw)`.
  Older or unknown versions prefer the raw ratio (40%). Missing or invalid
  percentages also fall back to valid counts.
- [1.5.22](https://github.com/google-antigravity/antigravity-cli/releases/tag/1.5.22)
  added `agy usage --json`. The candidate checks the executable on PATH
  (2 seconds, 1024 bytes), then issues one quota command per fallback.
  A failed version check selects the legacy command. A failed quota command
  never triggers a second route. This counts CLI invocations, not HTTP requests.
- [1.5.28](https://github.com/google-antigravity/antigravity-cli/releases/tag/1.5.28)
  can omit both reading fields. Preserve unknown values separately from zero.
  On local 1.5.31, one real `agy usage --json` returned four fractional
  buckets. Both third-party buckets omitted reset times. The base parser
  skips them. The [1.5.31](https://github.com/google-antigravity/antigravity-cli/releases/tag/1.5.31)
  ACP usage command does not require changing the interactive HUD's discovery.

## Verification scope

- macOS, Node 24.22.1, base with README edits 474/474, candidate `npm test` 479/479, rebuilt bundle identical.
  Node and Bun 1.4.0 reproduced findings 1–3 with synthetic data and mocked
  commands. No live account switch, interactive redraw or real concurrent
  account queries. Linux and Windows were not run natively.
- Node tests cover five blocked `lsof` candidates together (about 2.03 s
  wall time here), missing `lsof`, hanging `ps`, simulated Windows bypass,
  version-specific markers, backoff and child timeouts. Missing `ps` or
  `agy` was not separately exercised on a live installation. No combined
  worst-case discovery, version probe and 45-second usage run was timed.
  Shared-file contention was simulated for the lock only. Simultaneous
  cache writes and process crashes during replacement remain unverified.
