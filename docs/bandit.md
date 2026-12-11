# Bandit analysis

[Guide home](README.md)

In Bandit100, one port rewards every eligible choice and the other never rewards. In Bandit80 the probabilities are 80% and 20%. The better port changes at reversals.

![Example reversal curve](figures/reversal.svg)

- **Reversal curve:** choices aligned to switches of the better port. A dip after reversal suggests mice keep choosing the formerly better port; recovery shows adaptation.
- **Pre-reversal Accuracy:** accuracy over ten eligible choices before the final pre-switch choice, which is excluded. It is not maximum accuracy.
- **Accuracy:** fraction of eligible choices directed to the better port. If 15 of 20 choices select it, accuracy is 75%, regardless of whether all 15 were rewarded.
- **Win-stay / Lose-shift:** how often a mouse repeats a rewarded choice or switches after an unrewarded choice.
- **Choice/reward history:** how strongly rewards on the previous one to five choices predict returning to that port. Positive rewarded-choice coefficients indicate a tendency to repeat.
- **Choice prediction AUC:** how well recent history predicts left versus right choices on held-out trials. 0.5 is chance discrimination; 1 is perfect. A predictable mouse is not necessarily an accurate mouse.

Use the sidebar to add metrics. Check reversal counts and eligible choices; slower recovery can reflect motivation, exploration or side preference as well as learning.

[Learning](learning.md) · [Metric reference](metric-reference.md).
