# FEDViz theme styles

- `styles.css` is the shared/light stylesheet and the source of truth for shared rules.
- `themes/dark-overrides.css` is the dark-theme source. It contains dark-specific rules and `@shared` comments that reference one rule or a contiguous range in `styles.css`. References include the enclosing at-rule context, selector, occurrence index, and expected occurrence count. The generator fails if a reference is missing or its occurrence count changes.
- `dark.css` is generated, checked in, and loaded by the static site exactly as before. Do not edit it directly.
- `layout.css` remains the final component/layout override sheet.

After modifying shared styles or the dark theme, run:

```sh
node scripts/generate-dark-css.mjs
node scripts/generate-dark-css.mjs --check
```

Commit the edited source and generated `dark.css` together. The validation workflow checks for stale generated CSS. The browser equivalence script can compare a previous revision's CSS with the current stylesheet without editing the working tree:

```sh
FEDVIZ_CSS_BASELINE=c3ac32d28260218383b543dcca586694dedb40e2 node tests/css-equivalence.mjs
```

The comparison requires a running local FEDViz server, Playwright, and the baseline commit in the local Git history. Baselines should be chosen for intentional appearance-preserving refactors, not used to reject intentional design changes.

This initial extraction references 321 identical rules in 70 blocks and reproduces the previous dark stylesheet byte-for-byte. Runtime cascade order and static hosting remain unchanged. Future changes to the shared CSS are picked up automatically in referenced blocks; changes to reference selectors or duplicate counts require updating the template. Dark-specific overrides remain explicit.
