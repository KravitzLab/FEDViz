# Stats

[Guide home](README.md)

This tab collects statistical comparisons for your selected task, groups and metrics.

Start with **Metadata review**. Check group sizes and recording durations. If mice were recorded more than once, don't assume those recordings are independent. FEDViz generally uses recordings as observations (mouse-level units for BEAM).

- With two groups and no varying secondary group, FEDViz shows their comparison automatically.
- Otherwise, use **Comparisons** to choose Reference group or Select pairs.
- Open the sections under **Statistical tables** to see results for each metric. Multi-group analyses may also include omnibus tests.
- Use **Download** for Statistics CSV and Metrics CSV.

A small p-value is not necessarily a large effect. Look at original plots, group sizes and effect estimates too.

**P-values are not corrected for multiple comparisons on this tab.** If you test 100 metrics with no real effects, about five p-values below 0.05 are expected by chance. Consider correction and external statistical models for repeated-measures or more complex designs.

[Metric reference](metric-reference.md).
