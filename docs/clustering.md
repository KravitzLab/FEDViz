# Clustering: understanding behavioral profiles

[Guide home](README.md)

Choose measurements in the sidebar and use **Analysis method** to switch between PCA, UMAP and Hierarchical clustering. All three look for patterns across measurements; group colors are added afterward, not used to construct results.

## Start with your metrics

FEDViz standardizes each metric so different units can be compared: +1 means one standard deviation above the cohort average, −1 means one below. Metrics with missing values or no variation are omitted so recordings can be retained. Check the omitted-metrics notice.

Choose measurements that answer your question. Including several versions of pellet count can give feeding disproportionate influence.

## PCA

![Example PCA scores and loadings](figures/pca-guide.svg)

Each point is a recording or included observation. PC1 and PC2 are combinations of metrics capturing the largest directions of variation. The percentages show how much variation each axis explains. Nearby points have similar profiles along those axes.

The **loadings** bars show which metrics contribute to each axis. Large positive or negative coefficients matter most. If pellet count and meal size both have positive PC1 loadings, high PC1 scores tend to reflect higher values of those measurements. Component signs can flip without changing the result.

## UMAP

![Example UMAP neighborhoods](figures/umap-guide.svg)

Nearby points tend to have similar profiles. The axes don't have biological units, and distances between widely separated clusters aren't reliable measures of biological difference.

- **Neighbors:** smaller values emphasize local patterns; larger values emphasize broader ones.
- **Regenerate:** changes the random seed to try another layout. If a pattern disappears, be cautious.
- **Metric associations:** Pearson correlations with displayed UMAP axes, not PCA-style loadings.

## Hierarchical clustering

![Example dendrogram and heatmap](figures/hierarchical-guide.svg)

The tree joins similar profiles using average linkage and Euclidean distance on standardized measurements. Shorter merge distances indicate more similar profiles.

Each heatmap row is a recording and each column a metric. Red means above the cohort average, blue below and white near average. Red doesn't mean better. Click a cell to compare that recording with its group. Use **Row labels** to show filenames, Mouse IDs or no labels.

PCA and hierarchical clustering need at least three observations; UMAP needs five. All need at least two complete, nonconstant metrics. UMAP and hierarchical clustering support up to 500 observations.

Apparent separation is not a statistical test or proof of distinct biological subtypes. Try different metrics and settings, then use original measurements and [Stats](statistics.md) to investigate patterns.

Download scores, loadings, coordinates or clustered metrics using the Download menu.
