# Quality control

[Guide home](README.md)

This tab helps you find recording problems before comparing groups. Look at the individual pellet or activity traces and click a recording or warning to inspect it.

| Warning | What to check |
|---|---|
| Long gap | Timestamps, device interruptions and experiment notes |
| Counter reset | Whether the device restarted or files were joined |
| Missing seconds | Whether the raw CSV has full timestamps |
| Many motor turns | Possible pellet dispensing problems |
| Duplicate | Whether the same data were imported twice |
| Few pellets or pokes | Whether the mouse was inactive or the device failed |

A flat cumulative pellet trace can simply mean the mouse wasn't eating. A warning is a reason to investigate, not proof that a recording is bad.

Use the sidebar thresholds and individual exclusion controls. **Exclude all flagged** applies exclusions in bulk; **Clear manual exclusions** removes manual exclusions. Use Undo if needed. Export the updated Key to keep your exclusions and reasons.

QC follows your current task and filters, so check those before interpreting included counts.

Next: [Analysis](analyses.md).
