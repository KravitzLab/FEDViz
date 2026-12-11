# Filtering and quality control

[Guide home](README.md)

Filtering defines what part of the experiment you analyze. Quality control helps decide whether that information is trustworthy. Neither should be used to select the result you want.

## Filter data

Choose the relevant task and inspect recording durations. Distinguish the minimum required recording length (eligibility) from the time window actually analyzed. Time-based windows are useful for intake or activity; trial-based windows can be useful for learning questions. Check retained counts and the duration distribution after every change.

For tasks with blocks, consider whether incomplete first or last blocks answer your question. For circadian comparisons check lights-off time, clock alignment and coverage of light/dark periods. A zero-pellet hour with adequate coverage is different from a missing hour.

## Quality control

Inspect individual cumulative pellet or activity previews. A warning is a reason to investigate, not automatic proof that a recording is unusable.

| Observation | Possible explanation | What to do |
|---|---|---|
| Long gap | Device interruption or genuine inactivity | Check timestamps, status events and experiment notes |
| Counter reset | Restart or concatenated recording | Inspect recording boundary and event sequence |
| Missing timestamp seconds | Limited time resolution | Avoid unsupported fine-timescale metrics |
| Many motor turns | Possible pellet dispensing problem | Check device logs and pellet events |
| Duplicate recording | Same data imported more than once | Identify the intended copy |
| Few pellets or pokes | Low engagement or device problem | Check equipment and biological context |

A cumulative plot can flatten during normal inactivity. Do not infer a technical interruption from shape alone. A raw counter reset may not appear as a drop in a reconstructed cumulative plot.

## Exclusions

Use the exclusion controls after reviewing evidence. Record a reason and export the updated Key. Check group counts before and after exclusions. Apply criteria consistently across groups and preserve an audit trail.

Report the filters, exclusion criteria, included sample sizes and recording duration in methods. Check metric-specific eligibility: a recording included in the dataset may not contribute to every plot.

Next: [Choosing an analysis](analyses.md).
