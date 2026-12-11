# Worked examples

[Guide home](README.md)

These exercises use the built-in deterministic synthetic Bandit80 data. They do not require private recordings. Expected observations are conceptual checks, not browser-verified numerical results.

| Exercise | Steps | Check your understanding |
|---|---|---|
| Compare two groups | Load sample data → Key → Group → Analysis | Identify Control and Drug; explain why accuracy differs from reward rate. |
| Match observation windows | Filter data → inspect durations → choose a common duration | Compare retained counts and explain why total pellets depend on time. |
| Explore meal definitions | Meals → change gap or minimum meal size | Explain how the same events can yield different meal counts. |
| Compare learning | Learning → change bin size | Identify the common window and why later bins may be unavailable. |
| Investigate correlations | Correlations → choose metrics → inspect scatter | Explain whether a pooled relationship could be driven by groups. |
| Preserve an analysis | Save → export Key and Metrics CSV → reopen saved session | Check group labels, filters and outputs before and after. |

## Example with your own folder structure

See the repository's [multiple-folder example](../examples/multiple-folders) for filename matching when files share basenames. The Key must distinguish the intended recording paths.

## Reporting template

Record the app version, task and firmware, raw files, subject identity, grouping, filters, exclusions and reasons, metric settings, eligible sample size, statistical unit, uncertainty and exported filenames. Keep the saved session and Key alongside raw data.

Further downloadable task-specific datasets and browser-verified expected outputs are planned; these exercises do not substitute for them.
