# Circadian behavior and BEAM

[Guide home](README.md) · [Choose an analysis](analyses.md)

## Start with the clock

Elapsed time starts at the beginning of a recording; clock time aligns recordings by time of day. For circadian questions set the actual light schedule. ZT0 means lights on and ZT12 means lights off in a 12:12 schedule.

![Day and night illustration](figures/circadian.svg)

*Conceptual example with lights off at 18:00. Dark shading marks the assumed dark phase; it is not an observation of actual lighting.*

Import data, select the task, check recording start/end times and gaps, and open Circadian. Compare hourly profiles and light/dark summaries. A covered hour with zero pellets is not the same as an unobserved hour.

## BEAM recordings

Inspect activity, inactivity and available environmental measurements. BEAM activity is a device-derived fraction, not a classification of feeding, sleep or locomotion. Verify subject identity if multiple files are combined.

Activity and environmental averages use time-weighted samples with capped support to avoid counting long gaps as observed data; if duration cannot be estimated, valid samples are averaged equally. Light/dark activity summaries require at least nine eligible hourly values per phase.

## Rhythm metrics

MESOR is the fitted 24-hour wave's average level; peak-to-trough range is twice the fitted amplitude. Peak phase wraps around 24 hours. R² describes how closely the sinusoid matches the data. A poor fit makes phase interpretation unreliable.

Check coverage, light schedule, environmental conditions and units before comparing groups. See [metric reference](metric-reference.md).
