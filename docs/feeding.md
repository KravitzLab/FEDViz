# Free feeding and FR1

[Guide home](README.md) · [Choose an analysis](analyses.md)

## What is the difference?

Free feeding measures pellet availability or delivery without the same instrumental requirement as FR1. In FR1, one eligible active response earns a pellet when task conditions permit. Check the firmware and protocol used to collect your files.

## Workflow

Import recordings and Key, select the task, apply comparable time windows, inspect QC and open Analysis. Compare total pellets, cumulative curves and, for FR1, active/inactive pokes and accuracy. Look at Meals or Circadian for additional questions.

![Cumulative pellet illustration](figures/cumulative.svg)

*Conceptual illustration. A steeper cumulative curve indicates faster accumulation of recorded pellet deliveries. A flat stretch alone does not establish a device failure.*

A recording with 120 pellets in 12 hours and another with 120 pellets in 24 hours has the same total but different average rates. Extrapolating to 24 hours assumes a constant rate, which may be especially misleading with circadian feeding. Prefer a shared observation window where appropriate.

Total pellets counts Pellet events, not the final counter. A delivered pellet is not necessarily retrieved or eaten. Retrieval time uses recorded values from zero up to but not including ten seconds; the median summarizes typical eligible retrieval.

Check pellet size, diet, light schedule and recording duration. Lower responding could reflect reduced motivation, motor impairment, satiation or equipment issues. See [metric reference](metric-reference.md).
