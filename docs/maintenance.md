# Documentation maintenance

[Guide home](README.md)

The repository docs directory is the proposed canonical source. The existing GitHub Wiki should remain intact until its contents can be reviewed and migrated; do not overwrite it blindly.

## Next milestones

1. Capture actual screenshots with the deterministic built-in demo in Chromium. Annotate import, Key, filtering, QC, Analysis and export. Verify every instruction against the running app.
2. Add complete task-specific tutorials with synthetic recordings and Keys for FR1, PRExp, Bandit and BEAM, plus repeated-subject and multi-task examples.
3. Expand each analysis page using a consistent template: question, inputs, steps, plots, metric definitions, eligibility, caveats and exports.
4. Generate a metric reference from definitions.js or shared structured definitions; avoid maintaining competing scientific formulas.
5. Add context-sensitive links to the correct guide pages in the app, and a visible user-guide entry point.
6. Add automated relative-link checks and screenshot generation using existing browser validation infrastructure; use a fixed viewport and deterministic data.
7. Review existing Wiki, preserve unique material and establish a verified publishing or synchronization process.
8. Ask a new user to complete the quick start without help; revise based on observed friction.

For every release that changes controls or scientific behavior, check affected guide pages. Mark screenshots with the tested version when relevant. Do not claim tutorials or example outputs are validated until actually exercised.

## Automated documentation tooling

Run `node scripts/check-docs.mjs` to verify local links and metric reference freshness; use `--write` to regenerate the reference after definition edits. The validation workflow runs the check. The [guide screenshot workflow](https://github.com/KravitzLab/FEDViz/actions/workflows/guide-screenshots.yml) captures eleven actual browser views using only synthetic data and checks context-sensitive help links. Download its screenshot artifact after a successful run; review and annotate before publishing to the guide. No automatic commits or Wiki writes occur.
