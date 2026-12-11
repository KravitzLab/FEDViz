# Your first analysis in 10 minutes

[Guide home](README.md)

You don't need your own data to try FEDViz. Let's compare two groups of simulated mice.

1. On **Load data**, click **Load synthetic sample data**. You'll get 40 Bandit80 recordings in two fictional groups, Control and Drug.
2. Click a filename under Loaded recordings to preview it. Open **Key** to see the group assignments.
3. Open **Filter data**. Choose From Start, Hours and a 24-hour analysis window. Look at how many recordings remain.
4. Open **Quality control**. Inspect a recording's trace and any warnings.
5. Open **Analysis** and choose Group as your primary grouping column. Look at accuracy and the reversal curve.
6. Try **Meals** or **Circadian**, then use **Download** to export plots or a Metrics CSV. Click **Save** to keep your session.

![Example reversal curve](figures/reversal.svg)

The curve shows how choices change when the better port switches. Accuracy means choosing the better port, not necessarily receiving a pellet. See [Bandit analysis](bandit.md).

Ready for your own experiment? See [Load data](data-and-key.md) and [Key](key.md).
