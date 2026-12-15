# Performance benchmarks

The separate GitHub Actions workflow compares the fixed pre-Phase-1 revision
(v1.54.41), the parent of the current revision, and the current revision on
one runner per browser. Each uses a fresh browser context, a small warmup,
and three alternating trials for 50, 250, and 1000 synthetic FR1 recordings
(600 rows each). Fixture creation is excluded. Import includes local saving;
Key import includes its normal recalculation and display update. Tab and
preview timings include waiting for Plotly and animation frames. Filter
updates invoke the application's filter renderer directly.

Results include raw timings, median comparisons, and optional browser JS
heap estimates. The folder test uses OPFS, not Box Drive, and is skipped
when permissions are unavailable. The workflow warns on a median regression
greater than 25% and 50 ms; timing alone does not fail the workflow. Functional
assertions still fail the benchmark if the workload is incorrect.

See the Actions run summary and downloadable performance artifacts. The
workload is synthetic and does not represent all scientific tasks or hardware.

## CI during rapid development

Ordinary pushes run Chromium syntax checks, connector unit tests, documentation checks, independent numerical references, scientific regression tests and a small UI smoke set. Superseded ordinary push validation runs are cancelled. Pull requests, the nightly schedule, manual validation runs and commits containing `[full validation]` run the full browser suite in Chromium and Firefox, plus duplication reporting. Scale/session round-trip stress testing remains in full validation.

Paired performance benchmarks run weekly, manually from Actions, or on a push with `[performance]` in the commit message. Guide screenshots run nightly, on relevant guide changes, or manually; version-only edits to `index.html` no longer trigger them. For release or scientific changes, use `[full validation]` and optionally `[performance]`.
