# Meals and feeding microstructure

[Guide home](README.md) · [Choose an analysis](analyses.md)

## What counts as a meal?

FEDViz groups pellet events separated by sufficiently short intervals. A group qualifies as a meal only if it contains your selected minimum number of pellets. This is an operational definition, not an observation of swallowing or physiological satiety.

![Meal segmentation illustration](figures/meals.svg)

*Illustration:* with a 60-second gap and a minimum of two pellets, events at 0, 15 and 30 seconds form one meal; an isolated pellet at 180 seconds does not qualify; pellets at 300 and 320 seconds form another. Mean meal size = (3 + 2)/2 = 2.5 pellets; one of six pellets is outside a meal.

## Try it yourself

Load synthetic data, open Meals, inspect the inter-pellet interval distribution, then change the meal gap and minimum size. Note how meal count, size and outside-meal percentage change. Keep a fixed definition when comparing groups.

| Output | Interpretation |
|---|---|
| Inter-pellet interval | Time between eligible successive pellet events. |
| Meal count | Number of qualifying runs. |
| Mean meal size | Average pellets per qualifying meal. |
| Outside-meal percentage | Fraction of meal-analysis pellets not in qualifying meals. |
| Satiety index | Fitted change in typical subsequent pause across meal-size categories. |

For the satiety index, four size categories begin at the minimum size; each included category needs at least three eligible pairs, and at least two categories are required. Positive values indicate longer typical pauses after larger meals. Different available categories can make indices difficult to compare.

Fine-timescale metrics require timestamp resolution and appropriate boundaries. An unavailable metric is not zero. The beta Meal initiation analysis accounts for incomplete follow-up; its restricted mean next-meal waiting time is beyond the initial one-minute gap, capped at 90 minutes after meal end (0–89 minutes). Neither metric proves physiological satiety.

See [metric reference](metric-reference.md).
