# Loading your own data and using the Key

[Guide home](README.md) | [Quick start](quick-start.md)

## Import recordings

In **Load data**, drag in FED or BEAM CSV files, ZIP archives or folders, or use **Browse files** for supported files. Keep the original files unchanged.

- **Replace dataset** starts a new dataset; save existing work first.
- **Add to dataset** appends recordings to the current dataset. Review duplicates and metadata after appending.
- Inspect the recording list, task assignments and previews. Different protocols should not be treated as interchangeable.

FEDViz supports free feeding, FR1, PR1, PRExp, Bandit100, Bandit80 and BEAM data. Availability of individual analyses depends on the logged events and columns.

## What is a Key?

The Key is a spreadsheet that connects recording filenames to experimental metadata. FEDViz creates a generic Key on import. Edit it within FEDViz or upload a CSV or Excel spreadsheet in **Key**.

Illustrative Key:

| Filename | MouseID | Group | Sex | Weight |
|---|---|---|---|---:|
| FED001.csv | M1 | Chow | F | 24 |
| FED002.csv | M2 | Chow | M | 28 |
| FED003.csv | M3 | HFD | F | 35 |
| FED004.csv | M4 | HFD | M | 42 |

Keep the Filename column. For duplicate basenames in different folders use unambiguous paths; see the [multiple-folder example](../examples/multiple-folders). Verify matching rather than assuming row order is meaningful.

Add a stable subject identifier using the supported identity field and confirm that repeated recordings are recognized as belonging to the same mouse. A device number is not necessarily a mouse identifier.

## Compare groups

Choose Group (or Genotype, Diet, etc.) as the primary grouping column. Use an optional secondary column such as Sex when useful. The Bar/Marker display controls affect how groups appear; they do not make repeated recordings independent.

Use **Find recordings**, **Assign group**, or **Group by folder** to label recordings quickly. Verify the selection before assigning a label. Use **Download Key (CSV)** to keep the updated metadata and exclusion decisions.

## Before moving on

Verify task assignments, filename matching, group labels, subject identities and duplicate recordings. If the same mouse was recorded twice, preserve that identity rather than treating the recordings as two animals.

Next: [Filtering and quality control](filtering-and-qc.md).
