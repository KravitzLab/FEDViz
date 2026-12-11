# Stats

[Guide home](README.md)

Start with **Metadata review**. Check group sizes and recording durations. If mice were recorded more than once, don't assume those recordings are independent. FEDViz generally uses recordings as observations (mouse-level units for BEAM).

- With two groups and no varying secondary group, FEDViz shows their comparison automatically.
- Otherwise, use **Comparisons** to choose Reference group or Select pairs.
- Open the sections under **Statistical tables** to see results for each metric. Multi-group analyses may also include omnibus tests.
- Use **Download** for Statistics CSV and Metrics CSV.

Check effect estimates and group sizes: a small p-value does not imply a large effect.

**P-values are not corrected for multiple comparisons on this tab.** If you test 100 metrics with no real effects, about five p-values below 0.05 are expected by chance. Consider correction and external statistical models for repeated-measures or more complex designs.

[Metric reference](metric-reference.md).
