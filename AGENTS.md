# FEDViz developer guide

Static GitHub Pages app; no build step. The active script order is in index.html. Use core/ for data handling, UI, selection and QC; analysis/ for scientific computations and plots; definitions.js for metric definitions; storage.js for sessions and preferences; exports.js and core/events.js for exports; validation.js for regression tests. The legacy app.js has been removed; use the active modules listed in index.html. Do not edit vendor files for routine changes.

Keep scientific calculations, grouping and exclusion semantics consistent across plots, CSV exports, statistics and cross-task analyses. Preserve recording-level independence disclosures and explicit subject identity provenance. Use shared cohort functions for learning and complete-case PCA. Preserve local-only experimental data processing.

Bump the semantic version in index.html and cache-bust changed script URLs. Run syntax checks and the app's Run validation tests control; smoke-test import, filters, QC, analysis tabs, session round trips and exports. Do not claim browser tests passed unless actually run.

Theme CSS: edit styles.css, themes/dark-overrides.css, or layout.css as appropriate. dark.css is generated; run `node scripts/generate-dark-css.mjs` and commit the output whenever its source changes. See themes/README.md. Do not edit dark.css directly.

Analysis modules: behavioral-dynamics.js holds common dynamics helpers; learning.js, meal-microstructure.js, reinforcement-learning.js and beam-circadian.js hold task-specific analysis. core/selection.js holds window and block filtering; core/beam-cohort.js holds mouse-level merging and eligibility; core/selection-ui.js holds filter controls and previews. Maintain classic script order in index.html.

CI policy: scientific calculations, identity/grouping, data integrity, export correctness, JavaScript errors and functional UI tests are blocking. Chromium runs the full suite on each push/PR; Firefox runs the scientific core on each push/PR and the full suite on scheduled/manual runs. Cosmetic assertions explicitly marked advisory record WARN without failing; never mark a mixed scientific or functional test advisory. Retry only explicit transient transport failures once. Duplication reports are informational. Scale correctness and session recovery assertions remain blocking; benchmark timings are recorded for review.
