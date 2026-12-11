# FEDViz

[![FEDViz validation](https://github.com/KravitzLab/FEDViz/actions/workflows/validation.yml/badge.svg?branch=main)](https://github.com/KravitzLab/FEDViz/actions/workflows/validation.yml)

Free, open-source, browser-based analysis of FED and BEAM recordings. No installation required.

**[Launch FEDViz](https://kravitzlab.github.io/FEDViz/)** · [User guide](docs/README.md) · [Wiki](https://github.com/KravitzLab/FEDViz/wiki) · [Feedback](https://github.com/KravitzLab/FEDViz/issues)

- Import CSVs, ZIPs or folders; match experimental metadata with a Key.
- Filter recordings and inspect quality-control warnings.
- Analyze Bandit, FR1, PR1, PRExp, free feeding and BEAM activity/environment data. PRExp uses the logged `FR` on pellet rows for the price-reach curve and breakpoints; repeated prices count once per completed run. Older saved PRExp sessions without FR require reimporting the original CSVs for price analysis.
- Explore circadian behavior, meals, learning, correlations, PCA and group statistics.
- Optional beta analyses include reinforcement learning and cross-task discovery.
- Export figures, metrics, statistics, Keys and JSON sessions.

Experimental data, metadata, and results remain in your browser. Optional anonymous aggregate usage reporting can be disabled.

Statistical tests assume independent observations unless mouse-level aggregation is explicitly selected in Stats. P-values are generally uncorrected; validate exploratory findings independently.

Created by Lex Kravitz with ChatGPT, Kravitz Lab, Washington University in St. Louis.

## Automated validation

GitHub Actions runs scientific regression tests and browser smoke tests on pushes to main, pull requests, and daily, using Chromium and Firefox. Run manually from the Actions tab. Each browser job uploads its own JSON reports and available screenshots/CSV artifacts. These checks use synthetic/demo data, not private experimental recordings. Passing tests do not establish independent scientific validation or currently gate GitHub Pages deployment.
