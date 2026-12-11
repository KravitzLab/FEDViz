# Circadian

[Guide home](README.md)

Use this tab to ask when mice feed or move across the day.

- Set **Lights off (ZT12)** to match your animal room. In a 12:12 light cycle, ZT0 is lights on and ZT12 is lights off.
- Choose time-resolved metrics in the sidebar.
- Compare hourly profiles and the light/dark summaries beside them.
- Hover over plots to inspect values. Use Download for plots and hourly data when available.

![Example day and night pattern](figures/circadian.svg)

Dark shading shows the configured dark phase. An hour with no pellets is different from an hour without recording coverage.

For BEAM, choose activity or available environmental measurements. BEAM activity is sensor-derived activity, not a direct measure of sleep or locomotion. Check mouse identity when multiple files are combined.

For rhythm metrics, MESOR is the average level of the fitted 24-hour wave, peak-to-trough range describes its size, and peak phase describes when it peaks. A poor fit makes phase hard to interpret.

Check clock alignment, gaps and the light schedule before comparing groups.
