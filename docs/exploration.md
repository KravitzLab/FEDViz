# Correlations

[Guide home](README.md)

Choose measurements in the Metrics sidebar, such as pellet count and meal size.

- **Pooled:** combines the selected groups.
- **Separate groups:** calculates relationships within each group.
- Click a heatmap cell to see its scatterplot. Look at the points, sample size and fit, not only the heatmap color.

Pearson r ranges from −1 to +1. Positive means measurements tend to increase together; negative means one tends to decrease as the other increases. Near zero means little linear relationship.

![Example group-driven correlation](figures/correlation.svg)

Here the pooled relationship looks positive even though neither group shows a clear positive trend on its own. Try Separate groups when you suspect this is happening.

Check outliers, repeated recordings and overlapping metrics. Correlations do not establish causation, and p-values on this tab are not corrected for testing multiple relationships.

[Discovery](discovery.md) · [Clustering](clustering.md).
