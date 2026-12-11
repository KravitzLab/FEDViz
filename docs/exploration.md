# Correlations, clustering and exploratory analyses

[Guide home](README.md) · [Statistics](statistics.md)

## Correlations

Choose measurements and inspect the scatterplot, not just the heatmap. A pooled relationship can arise entirely from group differences. Check sample size, outliers, overlapping metrics and the displayed multiple-testing procedure.

![Group-driven correlation illustration](figures/correlation.svg)

*Conceptual illustration.* The pooled association is positive even though neither group shows a clear positive association internally. This does not establish a within-group relationship.

## Clustering

PCA summarizes major axes of variation in standardized measurements; UMAP emphasizes local similarity under its settings; hierarchical clustering joins similar measurement profiles into a tree. Group colors are added for interpretation. None is a test of group separation. Inspect missing-data exclusions, chosen metrics, scaling, and sensitivity to settings. Similarity is not a diagnosis.

## Beta tools

Enable beta features in Settings. Discovery screens many possible relationships; independently verify interesting results and avoid interpreting mathematically overlapping variables as new biology. Daily analysis organizes behavior into daily windows; coverage matters. Meal initiation estimates waiting times while accounting for incomplete follow-up.

Reinforcement learning includes choice-history prediction and model fitting. The five-lag choice model is trained on earlier choices and tested on later choices with a five-trial purge. AUC measures discrimination of left versus right, not task accuracy. A mouse that always chooses the wrong side can be predictable.

For RL parameter comparisons, inspect held-out gain, AUC, boundary fits and the fraction passing per group. The current gate requires more than half of recordings to pass in every group; each compared recording must pass. Differential eligibility can bias comparisons.

See [metric reference](metric-reference.md).
