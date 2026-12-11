# Progressive ratio: PR1 and PRExp

[Guide home](README.md)

Progressive-ratio tasks increase the number of responses needed for the next reward. Check that FEDViz recognized your protocol: PR1 and PRExp use different calculations.

| PR1 | PRExp |
|---|---|
| Normalized demand curve | Price-reach curve |
| Breakpoint from completed runs using the block counter | Breakpoint from the last completed logged FR |
| Demand alpha | Price at which fitted reach falls to 50% |

![Example price-reach curve](figures/price-reach.svg)

In PRExp, if four of five completed runs reach FR 4, reach at FR 4 is 80%. Repeated prices count once per completed run. The fitted alpha is not the same as the breakpoint.

Check **Minimum runs** in QC and inspect completed runs before comparing groups. PRExp fits need at least five priced runs, three distinct prices and observed reach of 50% or less. If a saved session lacks logged FR values, reload the original CSVs.

Use the sidebar to compare breakpoint, total pellets, accuracy and other metrics. Breakpoint can reflect motor ability, time available and hunger as well as motivation.

[Metric reference](metric-reference.md).
