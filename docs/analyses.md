# Choosing an analysis

[Guide home](README.md)

Start with your scientific question rather than the most complicated plot.

| Question | FEDViz view | What to inspect |
|---|---|---|
| How much food is obtained? | Analysis / Free feeding or FR1 | Pellet counts and cumulative intake |
| How accurately do mice respond? | Analysis / FR1 or Bandit | Task-specific accuracy and pokes |
| How much effort do mice expend? | Analysis / PR | Breakpoint and price-reach curve |
| How do mice adapt to reward changes? | Analysis / Bandit | Accuracy, reversal curve, win-stay and lose-shift |
| When do mice feed or move? | Circadian | Hourly patterns and light/dark comparisons |
| How is feeding organized? | Meals | Inter-pellet intervals, meal sizes and frequency |
| Does performance change over experience? | Learning | Performance across trial bins |
| Are mice more or less active? | BEAM analysis | Activity and temporal patterns |
| Are two measurements related? | Correlations | Scatterplots, correlation and sample size |
| Do recordings have similar profiles? | [Clustering](clustering.md) | PCA, UMAP and hierarchical clustering |
| Are groups different? | Stats | Effect estimates, sample sizes and statistical tests |

## Task-specific interpretation

**FR1 and free feeding:** pellet counts are not necessarily calories consumed; consider pellet mass, retrieval and food spillage.

**Progressive ratio:** breakpoint describes the highest completed requirement under the applicable task definition. It is affected by motivation, motor ability, session duration and task design. PRExp uses logged FR on pellet rows for price-reach curves and breakpoints; repeated prices count once per completed run. Older saved PRExp sessions without FR require reimporting original CSVs.

**Bandit:** accuracy refers to selecting the better option, not necessarily getting rewarded. Win-stay asks whether the next eligible choice repeats a rewarded choice; lose-shift asks whether it switches after an unrewarded choice. Reversal recovery is not a pure measure of cognitive flexibility.

**Meals:** a meal is defined operationally from inter-pellet intervals and the chosen settings. Compare results with the same meal definition; test whether conclusions depend on it. Pellet retrieval is not direct evidence of ingestion.

**Circadian and BEAM:** distinguish elapsed recording time from clock time, and check the light schedule and data coverage. Beam breaks indicate sensor activity, not a uniquely identified behavior.

**Learning:** inspect binning, trial coverage and eligible mice. Later bins can represent a different subset of mice.

## Exploratory and beta views

Enable beta features in Settings if needed. Discovery, Daily, Meal initiation and Reinforcement learning are exploratory. Choice prediction AUC is not accuracy on the behavioral task; a consistently incorrect mouse can be predictable. Check model eligibility and screening by group before interpreting parameter comparisons.

For exact definitions, use the in-app metric help and [definitions source](../definitions.js). See [Statistics and interpretation](statistics.md) before reporting comparisons.

## Detailed analysis guides

- [Free feeding and FR1](feeding.md)
- [Progressive ratio](progressive-ratio.md)
- [Bandit and reversal learning](bandit.md)
- [Meals](meals.md)
- [Circadian and BEAM](circadian-beam.md)
- [Learning](learning.md)
- [Clustering: PCA, UMAP and hierarchical clustering](clustering.md)
- [Correlations and beta tools](exploration.md)
- [Worked examples](worked-examples.md)
- [Metric reference](metric-reference.md)
