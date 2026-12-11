# Statistics and interpretation

[Guide home](README.md)

## What is an observation?

A recording is not always a mouse. If several recordings belong to one mouse, treating each as independent can inflate the apparent sample size. Use verified subject identities and mouse-level aggregation in Stats when appropriate. Complex repeated-measures or factorial designs may require external statistical models.

Check what each point, bar, error bar and line represents. Hover over plots and consult the metric help. Report the actual group sample size, unit of analysis and uncertainty definition; do not infer these from colors alone.

## Reading exploratory plots

- Correlation describes association, not causation. A pooled relationship can be driven by group differences.
- PCA summarizes standardized measurement profiles; inspect contributing metrics and missing-data eligibility.
- UMAP and hierarchical clustering display similarity under chosen settings. Visual separation is not a significance test.
- Discovery evaluates many relationships. Even corrected results should be independently verified. Mathematically overlapping metrics can produce trivial associations.

P-values are generally uncorrected unless the view explicitly states otherwise. At a nominal 0.05 threshold, 100 true-null tests yield an expected five nominal positives. Predefine primary outcomes when possible.

FEDViz automates calculations but does not establish the validity of an experimental design. Export metrics for additional analysis if needed.

[Automated validation workflow](https://github.com/KravitzLab/FEDViz/actions/workflows/validation.yml) checks synthetic/demo cases and browser behavior; passing tests are not independent scientific validation.
