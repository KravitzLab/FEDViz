# FEDViz user guide

[**Launch FEDViz**](https://kravitzlab.github.io/FEDViz/) | [Report a bug or suggest a feature](https://github.com/KravitzLab/FEDViz/issues)

FEDViz is a free, open-source browser application for analyzing feeding, decision-making and home-cage activity recordings. No programming or installation required.

**New here? Start with [Your first analysis in 10 minutes](quick-start.md).** You can try the entire workflow without collecting any data.

## Learn FEDViz

| I want to… | Start here |
|---|---|
| Try the app with example data | [Quick start](quick-start.md) |
| Import my own recordings and organize groups | [Loading data and the Key](data-and-key.md) |
| Decide which recordings and time periods to analyze | [Filtering and quality control](filtering-and-qc.md) |
| Choose a plot for my scientific question | [Choosing an analysis](analyses.md) |
| Understand group comparisons | [Statistics and interpretation](statistics.md) |
| Save my work or export results | [Saving, exporting and troubleshooting](saving-and-help.md) |

## The basic workflow

```mermaid
flowchart LR
 A[Load data] --> B[Key]
 B --> C[Filter data]
 C --> D[Quality control]
 D --> E[Analysis]
 E --> F[Export and save]
```

You can return to any step. Changing the selected data, grouping or filters can change the results, so check the included sample size before reporting a result.

Experimental data, metadata and results stay in your browser. Optional anonymous usage reporting can be disabled in Settings.

Guide baseline: FEDViz v1.55.13. Interface names may change as the app develops. [Documentation maintenance plan](maintenance.md).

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

The app's **Help me understand this page** button sits next to Auto and Save and opens the guide for the selected tab. [Screenshot workflow](https://github.com/KravitzLab/FEDViz/actions/workflows/guide-screenshots.yml) generates reviewable tutorial images.
