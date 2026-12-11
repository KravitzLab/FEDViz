# Reinforcement learning · Beta

[Guide home](README.md)

This tab asks whether a model of learning from rewards can predict a mouse's choices.

FEDViz fits models on earlier choices and checks predictions on later choices. Long recordings work best: at least 1,000 trials are recommended and 200 are required. If short recordings trigger a warning, **Try anyway** fits eligible recordings.

- **Model performance:** check whether models predict choices reliably on held-out trials.
- **Observed vs. predicted choices:** choose a Recording to compare predicted probability of choosing right with the observed fraction, in bins of 25 held-out choices.
- **Model parameters:** compare fitted parameters only for recordings passing screening. More than half of recordings in each group must pass before group parameter comparisons are shown.

A model can predict a mouse that consistently chooses the wrong port. Prediction performance is not task accuracy.

Check the fraction passing in each group. If one group has fewer reliable fits, the remaining recordings may not represent that group. Open **Methods** for details before interpreting parameters.
