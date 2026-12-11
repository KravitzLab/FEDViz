# Your first analysis in 10 minutes

[Guide home](README.md) | [Launch FEDViz](https://kravitzlab.github.io/FEDViz/)

**Goal:** compare two groups of simulated mice, inspect recording quality, and export a figure. You do not need your own data.

## 1. Load example recordings

Open FEDViz in a fresh session (save any existing work first). In **Load data**, click **Load synthetic sample data**. The built-in example generates 40 simulated Bandit80 recordings: 20 Control and 20 Drug. These are fictional groups, not evidence of a drug effect.

Look at Loaded recordings and click a recording to preview it. The recordings span roughly 24–48 hours.

## 2. Look at the Key

Open **Key**. Find the Filename and Group columns. Group identifies the experimental condition; the Key connects that information to each recording. FEDViz generates a Key when data are loaded. You can edit or replace it later.

## 3. Choose a comparable observation period

Open **Filter data**. Inspect the duration distribution and retained-recording count. Try restricting the analysis to the first 24 hours if the controls and recording eligibility permit it. Check the count again; do not assume all files have usable data for every metric.

## 4. Review quality control

Open **Quality control**. Examine cumulative pellet previews and any warnings. Click a recording to inspect it. Do not exclude a recording merely because its behavior differs from the other mice.

## 5. Make a group comparison

Open **Analysis**, select the Bandit task if necessary, and choose Group as the grouping column. Look for Control and Drug in the legend. Examine accuracy and the reversal-aligned plot.

Accuracy is the fraction of eligible choices directed toward the more rewarding port. It is not the fraction of choices that delivered a pellet in a probabilistic task.

The reversal plot aligns choices to changes in the rewarded port. The pre-reversal portion reflects performance before the change; recovery after the change describes adaptation. Differences may reflect several processes, including motivation and exploration.

![Illustration of reversal accuracy](figures/reversal.svg)

*Conceptual illustration, not a screenshot or expected numerical output.* See the [Bandit guide](bandit.md) for details.

## 6. Explore and export

Try **Meals** and **Circadian** to see how the same recordings can address other questions. Check the eligible sample sizes and settings in each view.

Use **Download** to export plots or a Metrics CSV. Click **Save** to preserve a session. Keep the original recordings and Key separately.

**You have finished when:** you can identify both groups, explain one plot in your own words, identify the included recordings and save an output.

Next: [Use your own data](data-and-key.md) or [choose an analysis](analyses.md).

Try more [worked examples](worked-examples.md).
