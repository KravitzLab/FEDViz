# Progressive ratio: PR1 and PRExp

[Guide home](README.md) · [Choose an analysis](analyses.md)

Progressive-ratio tasks increase the effort required to obtain subsequent rewards. They can help characterize effort allocation, but breakpoint is not a direct measurement of motivation alone.

## Select the right protocol

PR1 and PRExp are analyzed differently. Import original CSVs, verify task assignment and inspect completed runs in QC. Apply consistent duration and run eligibility rules across groups.

| PR1 | PRExp |
|---|---|
| Median breakpoint uses the block pellet counter just before an observed reset within a segment. | Median breakpoint uses the last completed logged FR in each fully priced run. |
| The normalized demand fit describes consumption as a function of price. | The price-reach curve describes the percentage of completed runs reaching a logged price. |
| Unfinished final runs are excluded from the retained maximum counter. | Runs require consecutive pellet counts and valid nondecreasing FR for price analysis. |

![Illustration of price reach](figures/price-reach.svg)

*Conceptual PRExp example; not an actual fit.* If four of five completed priced runs reached FR 4, reach at FR 4 is 80%. Repeated prices count once per completed run. The fitted alpha is the price at which reach falls to 50%; it is not a breakpoint or a directly observed measurement.

The PRExp fit requires at least five priced runs, at least three prices and observed reach of 50% or less. Older saved sessions lacking logged FR require reimporting original CSVs.

## Interpretation checklist

Compare run count, total pellets, accuracy and time available alongside breakpoints. Inspect fit quality and missing metrics. An unavailable fit is not zero motivation. Consider motor ability, food deprivation, reward type and timeouts.

See [metric reference](metric-reference.md).
