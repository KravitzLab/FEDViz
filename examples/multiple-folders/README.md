# Multiple folder upload example

Synthetic FR1 data only. Download the example directory, then drag the Chow and HFD folders together into FEDViz Load Data, optionally with Key.csv. Relative paths distinguish identical basenames. Use full relative filenames, explicit unique Mouse IDs and Group in the Key. Do not drop the entire example directory because it also contains negative controls.

Expected four recordings: Chow totals 12 and 16 (mean 14); HFD totals 4 and 8 (mean 6). Disable minimum-duration/trial filters and use all data, not common-duration pellet totals.

Append duplicate-control/copy.csv separately: expect one duplicate pair, not automatic deletion. Exclude the copy and check group means. Test ambiguous-key.csv separately: both M1 recordings must be ambiguous, not assigned Wrong. ZIP imports prefix the archive name, so use extracted folders for the exact Key test.

For a preliminary browser regression, open FEDViz in a fresh browser profile, paste tests/folder-import.js into DevTools and select this directory when prompted. This exercises the import function, not native directory drag. Manually verify duplicate warnings, group plots, session save/reload and native folder drag. The script has not yet been executed against the full application; it is not a CI test.
