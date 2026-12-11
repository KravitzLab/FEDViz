# Bandit and reversal learning

[Guide home](README.md) · [Choose an analysis](analyses.md)

## What does this task tell me?

A mouse chooses between two ports. In Bandit80 one port rewards 80% of choices and the other 20%; in Bandit100 the probabilities are 100% and 0%. When the contingencies reverse, the previously better option becomes worse. Check the actual recorded protocol rather than assuming all tasks use the same switch rule.

## Try it yourself

Load the built-in synthetic sample data, choose Bandit80 and group by Group. Review Filter data and Quality control, then open Analysis. The example has 20 Control and 20 Drug recordings; neither group represents a real experiment.

![Illustration of reversal accuracy](figures/reversal.svg)

*Conceptual illustration, not an exported FEDViz plot.*

The vertical line marks a reversal; the dashed horizontal line marks 50% choice accuracy. A sharp decrease can occur because the animal continues choosing the previously better port. Recovery describes adaptation to the changed reward contingencies.

| Metric | How to read it |
|---|---|
| Accuracy | Fraction of classifiable choices directed to the better port. |
| Pre-reversal accuracy | Mean accuracy across ten eligible choices before the final pre-switch choice, which is excluded. Not the maximum accuracy. |
| Post-reversal accuracy | Accuracy over the first five choices after switches with sufficient follow-up. |
| Win-stay | Fraction of eligible rewarded choices followed by the same port. |
| Lose-shift | Fraction of eligible unrewarded choices followed by the other port. |

For a worked calculation, imagine 20 classifiable choices of which 15 select the rich port: accuracy = 15/20 = 0.75. If only 12 choices yield food, reward rate is 0.60. These are different measurements.

Win-stay and lose-shift use different pairing windows: up to ten minutes for rewarded choices and two minutes for unrewarded choices. A pellet within two minutes of the earlier choice and before the next choice marks reward; restarts break pairing. See [metric reference](metric-reference.md).

## Before drawing conclusions

Check reversal counts and eligible windows, reward-probability audits, group sizes and observation duration. Conditional trials-to-criterion can look favorable if poorly performing reversals never reach criterion; inspect attainment as well. A lower accuracy or slower recovery is not proof of a specific cognitive deficit: motivation, side preference, exploration and motor performance can contribute.

Next: [Learning](learning.md) or [Meals](meals.md).
