# Learning over time

[Guide home](README.md) · [Choose an analysis](analyses.md)

Learning plots describe how behavior changes with experience. They do not independently establish learning as the cause.

Load a choice task, select comparable recordings and open Learning. Inspect the bin size and common trial window. The horizontal axis measures choices or pokes, not necessarily elapsed time.

![Learning curve illustration](figures/learning.svg)

*Conceptual illustration.* A change from 50% to 70% accuracy over 400 choices corresponds to an average increase of five percentage points per 100 choices if the trend is linear. FEDViz estimates the slope using eligible complete bins rather than simply subtracting endpoints.

The bandit learning index uses a common window retaining at least half the initially eligible recordings in each eligible group; at least two complete bins are required. Unknown or conflicting target labels are omitted. Inspect early and late accuracy, common coverage and eligible sample sizes together.

A group that makes fewer choices may not contribute to late bins. Compare trial-based learning with elapsed-time behavior and consider floor/ceiling effects, motivation and side preferences. See [metric reference](metric-reference.md).
