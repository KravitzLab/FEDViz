# Clustering: understanding behavioral profiles

[Guide home](README.md) · [Correlations](exploration.md) · [Statistics](statistics.md)

## What can clustering tell me?

Imagine that you measured pellet count, meal size, retrieval time and choice accuracy in every mouse. Looking at four separate graphs tells you about each measurement individually. Clustering asks a different question: **which recordings have similar overall patterns across several measurements at once?**

FEDViz provides three ways to explore these patterns. PCA summarizes the largest differences between recordings, UMAP creates a map of local similarities, and hierarchical clustering arranges recordings on a tree. None of these methods needs to know which experimental group a recording belongs to. Group colors are added for interpretation afterward.

| Method | What you see | When to use it |
|---|---|---|
| PCA | Two-dimensional scatterplot and metric loadings | A good first look at major sources of variation |
| UMAP | Two-dimensional map and metric associations | Explore local similarities and potentially nonlinear patterns |
| Hierarchical clustering | Tree and colored heatmap | Find similar profiles and see which individual measurements differ |

## 1. Choose the measurements

Load your data, check the Key, apply comparable filters, review quality control, and open **Clustering**. Choose the measurements in the sidebar, then choose an Analysis method.

The measurements you include determine what similarity means. For example, selecting feeding metrics asks about feeding profiles; including accuracy and reversal metrics asks about a broader behavioral profile.

**Why does FEDViz standardize the metrics?** A pellet count of 300 and accuracy of 0.8 use very different scales. Without standardization, the larger numeric scale could dominate the result. FEDViz subtracts each metric's overall mean and divides by its standard deviation. A standardized value (z-score) of +1 is one standard deviation above the cohort average; −1 is one below.

| Example measurement | Raw value | Cohort mean | Standard deviation | z-score |
|---|---|---|---|---|
| Pellets | 300 | 250 | 50 | +1 |
| Accuracy | 0.70 | 0.80 | 0.10 | −1 |

FEDViz omits selected metrics with missing values in any included observation, or no variation across observations, rather than dropping recordings to fill the matrix. Inspect the omitted-metrics notice. At least two complete, nonconstant metrics are required. PCA additionally needs at least three recordings and sufficient independent variation. UMAP needs at least five observations; hierarchical clustering needs three. UMAP and hierarchical clustering currently support up to 500 observations.

Avoid selecting many nearly redundant measurements (for example, total pellets and several transformations of that same count). Standardization equalizes scale, not the influence of correlated features. Also consider duration, task, sex, body weight, batch, and repeated recordings from the same mouse.

## 2. PCA: principal component analysis

PCA creates new axes by combining the selected measurements. PC1 captures the largest possible amount of variation along one linear direction; PC2 captures the largest remaining variation along a perpendicular direction.

![Illustration of PCA scores and loadings](figures/pca-guide.svg)

*Illustrative data, not actual FEDViz output.*

**Scores plot:** Each point represents an included observation. Nearby points have similar profiles along the displayed components, although they may differ along other components. The percentages beside PC1 and PC2 describe how much of the total standardized variation each axis captures. If PC1 explains 40% and PC2 explains 25%, the picture shows 65% of the total variation, not 65% of the animals.

**Loadings plot:** The bars show the coefficients used to combine metrics into PC1 and PC2. Large absolute coefficients indicate strong contributions to that component. If pellet count and meal size have positive PC1 loadings, recordings with higher PC1 scores tend to have higher values on those measures, all else equal. Negative coefficients point in the opposite direction. The signs of entire components can flip without changing the result.

A PC is not automatically a biological construct such as motivation or cognition. Examine the loadings and original measurements before giving it a name. Download PCA scores and loadings for further analysis.

## 3. UMAP: Uniform Manifold Approximation and Projection

UMAP constructs a neighborhood graph from the standardized measurements and tries to represent those neighborhoods in two dimensions. It can show patterns that are difficult to see with a linear method such as PCA.

![Illustration of UMAP neighborhoods](figures/umap-guide.svg)

*Illustrative layouts. The same underlying data can appear differently at different settings.*

Nearby points tend to have similar profiles. However, the distance between widely separated groups, the size of a cluster, and the empty space between clusters are not reliable quantitative measurements of biological differences. UMAP axes have no inherent biological units.

**Neighbors:** Smaller values emphasize local neighborhoods; larger values emphasize broader patterns. FEDViz restricts the number to less than the number of observations, with a maximum of 100. The minimum distance is fixed at 0.1.

**Regenerate:** Tries a different random seed using the same data. The same seed and settings reproduce the layout. If apparent clusters change dramatically, interpret them cautiously.

**Metric associations:** These bars show descriptive Pearson correlations between each measurement and each UMAP axis. Unlike PCA loadings, they are not the weights used to construct the map. The axes and associations can change when the layout changes.

Download UMAP coordinates together with the recorded settings and selected metrics. Do not use distances on the 2D map as if they were original measurement-space distances.

## 4. Hierarchical clustering: tree and heatmap

Hierarchical clustering begins with each recording in its own cluster, then repeatedly joins the most similar clusters. FEDViz uses Euclidean distance on the standardized original metrics and average linkage (the average pairwise distance between members of two clusters).

![Illustration of a dendrogram and heatmap](figures/hierarchical-guide.svg)

*Illustration of six recordings and four standardized metrics.*

**Tree (dendrogram):** Each leaf corresponds to a recording. Recordings that join at shorter distances have more similar profiles. Longer merge distances indicate larger differences between the clusters being joined. The order of leaves alone is not a distance measure; read the branches and distance axis.

**Heatmap:** Each row is a recording, each column is a metric. Red means above the overall cohort average for that metric, blue means below average, and white means near average. Red does not mean better or worse. For example, high retrieval time and high accuracy could both be red despite having different behavioral meanings.

**Group colors:** The color strip identifies experimental groups. It is not an input to the tree. A branch containing recordings from the same group is interesting, but does not establish a significant group difference.

Click a heatmap cell to compare that recording's measurement with its group. The Row labels control lets you choose filenames, Mouse IDs or no labels; labels may be omitted for large datasets. Download the standardized metrics and merge-tree CSVs to preserve the underlying values and structure.

## 5. Try it with the synthetic dataset

1. Save your current work if needed, and load the synthetic sample data in a fresh session.
2. Open Clustering, choose Group as the grouping variable and select several nonredundant behavioral measurements.
3. Start with PCA. Identify which metrics contribute to PC1 and PC2, and inspect the explained variance.
4. Switch to UMAP. Change Neighbors and Regenerate. Notice whether the broad pattern persists.
5. Switch to Hierarchical clustering. Find two recordings joined at a short distance and examine their heatmap rows. Click a cell to inspect the underlying measurement.
6. Change the selected metrics and repeat. Does the apparent organization change? Explain why.

The synthetic groups are fictional. These exercises are conceptual checks, not precomputed numerical results.

## 6. What can I conclude?

Clustering is exploratory. Apparent separation of experimental groups is not proof of statistically significant differences, discrete biological subtypes, or a successful classifier. Conversely, overlapping points do not prove that groups are identical. A two-dimensional projection can hide differences.

Check the actual included metrics and observations, examine original plots, consider confounds and redundant measurements, and test hypotheses with an appropriate independent statistical analysis. Repeated recordings are not automatically independent mice. Report filters, metrics, standardization, method, settings, and included sample sizes; validate promising patterns with independent data.

See [Statistics and interpretation](statistics.md) and the [metric reference](metric-reference.md).
