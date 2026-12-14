# Metric reference

[Guide home](README.md)

Find the calculation and meaning of each metric below. The export field names match the columns in downloaded CSV files. A missing metric is not zero.

## Instrumental learning

| Metric / export field | Calculation | Interpretation |
|---|---|---|
| `Learning_index_pp_per_100_pokes` | OLS slope of active-poke accuracy per 100 pokes | How quickly does the mouse get better at choosing the active port? A value of +5 means accuracy increases by 5 percentage points per 100 pokes along the fitted trend. Pokes with unknown or conflicting active-port labels are omitted. |
| `Learning_early_poke_accuracy_pct` | First complete bin accuracy (%) | Active pokes divided by eligible pokes in the first bin. |
| `Learning_late_poke_accuracy_pct` | Last common bin accuracy (%) | Active pokes divided by eligible pokes in the final common bin. |
| `FR1_common_duration_pellets` | Pellets counted over the time window covered by every recording. | With clock alignment this uses the shared clock-relative window. Otherwise, elapsed time starts at each recording’s start. Separate from full-recording totals. |

## BEAM rhythm

| Metric / export field | Calculation | Interpretation |
|---|---|---|
| `BEAM_cosinor_mesor` | Intercept of fitted 24-hour sinusoid | The average activity level estimated by fitting a smooth 24-hour wave. In Stats, PCA, Correlations and Discovery this is expressed as percent activity; the rhythm dashboard can also show values standardized to a wild-type reference. |
| `BEAM_cosinor_range` | 2 × fitted sinusoid amplitude | How much activity changes between the highest and lowest points of the fitted 24-hour wave. For example, a peak of 30% and a trough of 10% give a range of 20 percentage points. |
| `BEAM_cosinor_peak_ZT` | Peak phase modulo 24 hours | When is the fitted daily activity pattern at its highest? Time is measured in hours after lights on (ZT0). Midnight-like boundaries wrap around, so values of 23 and 1 are only two hours apart. |
| `BEAM_cosinor_R2` | 1 − SSE/SST | How closely does activity follow a smooth daily wave? R² near 1 indicates a close fit; near 0 indicates that the wave explains little of the hourly variation. |
| `BEAM_rhythm_light` | Mean observed ZT0–11 hourly values | Mean light-phase activity in the selected rhythm scale. |
| `BEAM_rhythm_dark` | Mean observed ZT12–23 hourly values | Mean dark-phase activity in the selected rhythm scale. |

## BEAM activity and environment

| Metric / export field | Calculation | Interpretation |
|---|---|---|
| `BEAM_activity_mean` | Time-weighted activity fraction | Average activity on the device's 0–1 scale (0.2 corresponds to 20%). Samples are weighted by the time they represent, with a cap to avoid treating long gaps as observed data. If duration cannot be estimated, valid samples are averaged equally. |
| `BEAM_inactivity_mean` | Time-weighted inactivity fraction | Average inactivity on the device's 0–1 scale. Samples are weighted by the time they represent, capped to avoid counting gaps. If duration cannot be estimated, valid samples are averaged equally. |
| `BEAM_activity_Light` | Mean light-phase hourly activity (%) | Equal-weight mean of eligible clock-hour activity percentages during ZT0–11; at least nine eligible hours required. |
| `BEAM_activity_Dark` | Mean dark-phase hourly activity (%) | Equal-weight mean of eligible clock-hour activity percentages during ZT12–23; at least nine eligible hours required. |
| `BEAM_inactivity_Light` | Mean light-phase hourly inactivity (%) | Equal-weight mean of eligible clock-hour inactivity percentages during ZT0–11; at least nine eligible hours required. |
| `BEAM_inactivity_Dark` | Mean dark-phase hourly inactivity (%) | Equal-weight mean of eligible clock-hour inactivity percentages during ZT12–23; at least nine eligible hours required. |
| `BEAM_temperature_C` | Time-weighted mean temperature | Temperature in degrees Celsius; same capped sample-support weighting and fallback as activity. |
| `BEAM_humidity_pct` | Time-weighted mean humidity | Relative humidity (%); same capped sample-support weighting and fallback as activity. |
| `BEAM_pressure_hPa` | Time-weighted mean pressure | Atmospheric pressure (hPa); same capped sample-support weighting and fallback as activity. |
| `BEAM_lux` | Time-weighted mean illuminance | Illuminance (lux); same capped sample-support weighting and fallback as activity. |
| `BEAM_battery_V` | Time-weighted mean voltage | Battery voltage (V); same capped sample-support weighting and fallback as activity. |

## Additional meal and learning diagnostics

| Metric / export field | Calculation | Interpretation |
|---|---|---|
| `Meal_termination_at_minimum_pct` | 100 × N(eligible meals of minimum size) / N(eligible meals) | Probability (%) that a qualifying meal ends at the minimum pellet count. Requires at least five meals with the full meal-gap observation period before and after the meal. |
| `Meal_microstructure_meals` | N(qualifying meals) | Number of qualifying meals in valid microstructure segments. |
| `Meal_intermeal_pairs` | N(eligible meal pairs) | Number of positive end-to-next-onset intervals for interior qualifying meals. |
| `Learning_bin_trials` | Selected choices per bin | Number of choices in each complete learning bin. |
| `Learning_progress_bins` | N(complete bins in common window) | Number of bins used to fit the learning index for eligible recordings. |
| `Learning_common_trials` | Common bins × choices per bin | Length of the shared learning window in choices. |
| `Learning_valid_trials` | N(eligible choices) | Number of choices with valid learning accuracy labels. |
| `Meal_satiety_small_interval_min` | Median subsequent interval (min) | For meals of minimum meal size; requires at least three eligible pairs in this bin. |
| `Meal_satiety_small_n` | N(eligible pairs) | Number of eligible pairs in the minimum meal size category. |
| `Meal_satiety_medium_interval_min` | Median subsequent interval (min) | For meals of minimum + 1 pellet; requires at least three eligible pairs in this bin. |
| `Meal_satiety_medium_n` | N(eligible pairs) | Number of eligible pairs in the minimum + 1 pellet category. |
| `Meal_satiety_large_interval_min` | Median subsequent interval (min) | For meals of minimum + 2 pellets; requires at least three eligible pairs in this bin. |
| `Meal_satiety_large_n` | N(eligible pairs) | Number of eligible pairs in the minimum + 2 pellets category. |
| `Meal_satiety_extra_large_interval_min` | Median subsequent interval (min) | For meals of minimum + 3 or more pellets; requires at least three eligible pairs in this bin. |
| `Meal_satiety_extra_large_n` | N(eligible pairs) | Number of eligible pairs in the minimum + 3 or more pellets category. |

## Reinforcement learning (beta)

| Metric / export field | Calculation | Interpretation |
|---|---|---|
| `RL_alpha` | α in Q ← Q + α(reward − Q) | How much does the model update its estimate of a port after a reward or missed reward? Larger values mean faster updating; smaller values mean past experience has more influence. |
| `RL_beta` | β in logistic(β × (Qright − Qleft) + bias) | How strongly does the model favor the port it currently estimates to be better? Larger values mean choices depend more strongly on estimated reward values. |
| `RL_lapse` | λ in λ/2 + (1−λ) × logistic(...) | The estimated fraction of choices made randomly, rather than according to the model's learned values and side preference. |
| `RL_bias` | Additive right-choice log-odds | A measure of preference for one side regardless of estimated rewards. Positive means right preference, negative means left preference. |
| `RL_test_logloss` | Mean negative log probability of observed choice | How far were the model's predicted probabilities from the choices the mouse actually made in later trials? Lower values mean better predictions. |
| `RL_test_gain` | Side-bias baseline loss − model loss | Does the model predict later choices better than simply assuming a fixed left/right preference? Positive values mean it does. |
| `RL_test_pseudo_R2` | 1 − model loss / baseline loss | How much prediction error is reduced compared with a fixed side preference. A value of 0.2 means 20% lower log loss; negative values mean worse predictions. This is not the fraction of variance explained. |
| `RL_test_auc` | Held-out ROC AUC | How well does the model distinguish later right choices from left choices? 0.5 means chance-level distinction and 1 means perfect distinction. This is not task accuracy. |
| `RL_test_accuracy` | Fraction of held-out choices correctly predicted | Predictions at probability 0.5 receive half credit. |
| `RL_train_trials` | N(training choices) | Number of choices in chronological training set. |
| `RL_test_trials` | N(test choices) | Number of choices in chronological held-out set. |
| `RL_boundary_fit` | 1 if any full-fit parameter is near a bound, else 0 | A value of 1 means at least one fitted parameter is very close to its allowed minimum or maximum (within 0.2% of the range). Such estimates may be unreliable. |
| `RL_eligible` | 1 if optimization succeeded | A value of 1 means the model fitting algorithm returned a solution. It does not mean the fit passed the quality checks. |
| `RL_screen_pass` | 1 if positive gain, AUC ≥0.60 and no boundary fit | A value of 1 means the model predicts later choices better than a fixed side preference, has AUC of at least 0.60, and has no parameters near their allowed limits. |
| `RL_comparison_gate` | 1 if more than half of recordings pass in every group | A value of 1 means more than half of the recordings in every group passed the fitting checks. Parameter comparisons and exports also require each included recording to pass. |

## Meal initiation

| Metric / export field | Calculation | Interpretation |
|---|---|---|
| `Meal_init_early_pct` | Early meal initiation (%) | How likely is the next meal to start during the early post-meal period? We average the probabilities for 10–20 and 20–30 minutes, among meals not yet followed by another meal at the start of each interval. At least five eligible intervals are needed per bin. |
| `Meal_init_meal_free_60_pct` | Meal-free at 60 min (%) | What percentage of meals are not followed by another meal within an hour? The estimate starts after the initial one-minute gap and accounts for recordings that end before the next meal. At least five initial intervals and sufficient follow-up are required. |
| `Meal_init_rmst_90_min` | Restricted mean time to next meal (min) | Estimated waiting time for the next meal beyond the initial 1-minute gap, capped at 90 minutes after meal end (range: 0–89 min). Higher values mean longer post-meal pauses. Exploratory individual-recording metric. |
| `Meal_init_mean_size` | Mean preceding meal size (pellets) | Mean size of qualifying meals contributing post-meal intervals. |
| `Meal_init_intervals` | Post-meal intervals | Number of eligible post-meal intervals. |
| `Meal_init_risk_80` | Meals at risk at 80 min | Number of eligible intervals reaching 80 min. |

## Meal microstructure and learning

| Metric / export field | Calculation | Interpretation |
|---|---|---|
| `Meal_mean_size_microstructure` | Mean meal size (microstructure) | Mean pellet count across qualifying meals. |
| `Meal_satiety_index_min_per_bin` | Satiety index | Do larger meals tend to be followed by longer pauses? A positive index means the typical wait until the next meal increases as meal size increases. The index is the fitted change in minutes per meal-size category, across four categories (minimum size, one extra pellet, two extra pellets, three or more extra pellets). At least two categories with three eligible meal pairs each are needed. Missing categories are omitted, so indices based on different meal sizes may not be directly comparable. |
| `Meal_size_CV` | Meal size CV | How variable are meal sizes compared with their average size? Larger values mean less consistent meal sizes. Calculated as standard deviation divided by mean, with at least five meals and a positive mean. |
| `Meal_within_rate_per_min` | Within-meal feeding rate | Mean across meals of 60 × (pellet count − 1) / meal duration in seconds; only positive-duration meals contribute. |
| `Meal_intermeal_interval_min` | Intermeal interval (min) | Average time from the end of a meal to the start of the next qualifying meal, in minutes. |
| `Meal_satiety_ratio_min_per_pellet` | Satiety ratio | How long does the mouse wait before its next meal relative to the size of the previous meal? For each eligible meal pair, divide the waiting time in minutes by the previous meal size in pellets, then average. |
| `Learning_index_pp_per_100_trials` | Learning index | OLS slope of accuracy across complete choice bins, in percentage points per 100 choices. The longest common window retains at least half of initially eligible recordings in each eligible group. At least two complete bins are required; groups with no eligible recordings are omitted. Unknown or conflicting target labels are omitted. |
| `Learning_progress_early_accuracy` | Early accuracy | Accuracy in the first complete bin of the common window. |
| `Learning_progress_late_accuracy` | Late accuracy | Accuracy in the final complete bin of the common window. |

## PR1 fit diagnostics

| Metric / export field | Calculation | Interpretation |
|---|---|---|
| `Demand_R2_raw` | 1 − SSE/SST | How well does the raw demand curve explain the observed consumption variation? |
| `Demand_R2_FR` | 1 − SSE/SST | How well does the normalized demand curve fit? |
| `Demand_bound_raw` | 1 if parameter near optimization bound, else 0 | A value of 1 flags a raw fit near its allowed parameter limits. |
| `Demand_bound_FR` | 1 if parameter near optimization bound, else 0 | A value of 1 flags a normalized fit near its allowed parameter limits. |

## Additional behavior metrics

| Metric / export field | Calculation | Interpretation |
|---|---|---|
| `Counter_high_reward_probability` | Σ eligible high-side BPC increments / eligible high-side choices | Counter-based reward probability audit; only adjacent rows in the same segment with stable known rich side and a block pellet counter increment of 0 or 1 contribute. |
| `Counter_low_reward_probability` | Σ eligible low-side BPC increments / eligible low-side choices | Same counter-based audit for low-side choices. |
| `Counter_reward_eligible_trials` | N(eligible high-side choices) + N(eligible low-side choices) | Number of choices included in the counter-based audit. |
| `All_pokes` | N(events containing Left or Right, or exactly Poke) | How many poke events of all types occurred, including timeout and dispensing? |
| `Pokes_per_minute` | Total_pokes / observed minutes | How many ordinary left, right and generic Poke events occurred per minute? |
| `All_pokes_per_minute` | All_pokes / observed minutes | How often did the subject poke, including specialized poke events? |
| `Pellets_per_minute` | Total_pellets / observed minutes | How many recorded pellet deliveries occurred per minute? |
| `Accuracy_excluding_BPC0` | Correct choices with BPC > 0 / known-side choices with BPC > 0 | How often did the subject choose the better port after the block pellet counter became positive? Missing counters are omitted. |
| `Empirical_high_reward_probability` | Rewarded high-side choices / high-side choices | How often did a high-probability choice lead to a Pellet event within two minutes, before another choice or restart? |
| `Empirical_low_reward_probability` | Rewarded low-side choices / low-side choices | How often did a low-probability choice lead to a Pellet event under the same rules? |

## Recording & feeding

| Metric / export field | Calculation | Interpretation |
|---|---|---|
| `Pokes_per_hour` | Total pokes / observed hours | Daily poke rate per recording, using the observed duration of each daily window. |
| `Pellets_per_hour` | Total pellets / observed hours | Daily pellet rate per recording. |
| `Meals_per_hour` | Meal count / observed hours | Daily meal rate per recording; uses the selected meal definition. |
| `Total_pokes` | N(Left) + N(Right) + N(Poke) | How many times did the mouse poke either port? We count ordinary Left and Right events and generic Poke events, but not pokes during timeout or other specially labeled events. |
| `Total_pellets` | N(Pellet) | How many pellets did the device record as delivered? We count Pellet events rather than reading the final pellet counter. This is not necessarily the number of pellets retrieved or eaten. |
| `PokesPerPellet` | Total_pokes / Total_pellets | How many pokes did it take, on average, to earn one pellet? Higher values mean more pokes per pellet. If no pellets were recorded, this metric is undefined. |
| `Daily_Pellets` | Total_pellets × 24 / observed hours | How many pellets would the mouse earn in 24 hours if it continued at its observed rate? This is an estimate, not necessarily an actual day's intake. It uses the selected observation window. |
| `Recording_hours` | (max(valid timestamp) − min(valid timestamp)) / 3,600,000 | How long is the retained recording? This is the time between its first and last valid event timestamps, in hours. |
| `RetrievalTime` | median(RTᵢ : 0 ≤ RTᵢ < 10) | How long did the mouse typically take to retrieve a pellet? We use the median recorded retrieval time, keeping values from zero up to (but not including) 10 seconds. |
| `Median_inter_poke_interval_s` | Median of successive ordinary poke timestamp differences (s) | Typical time between consecutive ordinary nose pokes on either port. Includes zero-second intervals at the device timestamp resolution; excludes recording breaks, gaps greater than 8 hours, and recordings without demonstrable seconds resolution. |
| `PokeTime` | median(PTᵢ : 0 < PTᵢ < 1) | How long did the mouse typically hold its nose in the port? We use the median recorded poke duration, keeping only values greater than zero and shorter than one second. |
| `LeftinTimeOut` | N(LeftinTimeOut) | How often did the mouse poke the left port during timeout? We count events labeled LeftinTimeOut. |
| `Left Poke with Pellet` | N(LeftWithPellet) | How often did the mouse poke the left port while a pellet was present? We count events labeled LeftWithPellet. |
| `Right_Poke` | N(Right) | How many ordinary right-port pokes were recorded? |
| `Left_Poke` | N(Left) within retained completed-run PR1 rows | How many ordinary left-port pokes were recorded? For PR1, this metric uses fully observed completed runs; for circadian plots, it counts left pokes in each hour. |

## Choice behavior

| Metric / export field | Calculation | Interpretation |
|---|---|---|
| `Accuracy` | N(choice = rich side) / N(choices with known rich side) | How often did the mouse choose the better port? In a bandit task, this is the higher-reward-probability port; in FR1 or PR1, it is the active port. For example, 0.8 means 80% of choices with a known correct side were correct. It does not mean 80% of choices earned a pellet. |
| `Active_Pokes` | N(choice = rich side) | How many times did the mouse choose the better or active port? Choices where the correct side is unknown are not counted. |
| `Inactive_Pokes` | N(classifiable choices) − Active_Pokes | How many times did the mouse choose the other port? Choices where the correct side is unknown are not counted. |
| `PeakAccuracy` | mean over eligible reversals [ (1/10) Σ I(choice = rich side) for trials −11…−2 ] | How well was the mouse performing just before the reward contingencies switched? We average accuracy across the ten choices before the final pre-switch choice, which is excluded. A reversal must have eleven eligible choices before the switch and an observed first choice after it, with no segment boundary. Later choices are not required. This is not the highest accuracy observed. |
| `PostReversalAccuracy5` | Mean accuracy over first 5 choices after each switch | Only reversals with five observed post-switch choices contribute. |
| `Reversal_recovery_slope` | OLS slope of recording-average accuracy at trials 0–5 (probability/trial) | Uses the same eligible reversals as the reversal curve (11 valid choices before and after the switch, within one segment). Higher values indicate faster early recovery; negative and zero slopes are retained. Undefined when no eligible reversals exist. Interpret with immediate and pre-reversal accuracy. |
| `Reversal_recovery_n` | Number of eligible reversal windows | Denominator for the recovery slope; same reversals as the central reversal curve. |
| `Reversal_cost` | Mean pre-switch accuracy minus post-switch accuracy | Matched ten-choice windows; final pre-switch choice excluded. |
| `Perseveration_choices` | Mean number of old-side choices before first new-side choice | Only switches where a new-side choice is observed contribute. This conditional average can be misleading alone; inspect new-side attainment percentage. |
| `Trials_to_criterion` | Mean choices to first 4 correct in 5 | Only switches reaching criterion contribute. This conditional average can be misleading alone; inspect criterion attainment percentage. |
| `Bandit_reversals` | Count of observed rich-side switches | Within recording segments. |
| `Bandit_reversals_eligible` | Count of matched ten-choice windows | Final pre-switch choice excluded. |
| `PostReversal_n` | Count of switches with five post-switch choices | Denominator for post-reversal accuracy. |
| `Perseveration_observed` | Count of switches with a new-side choice | Denominator for perseveration. |
| `Criterion_reversals` | Count of switches reaching criterion | Denominator for conditional trials to criterion. |
| `Reversal_criterion_attainment_pct` | 100 × switches reaching four correct choices in five / observed switches | Percentage of observed switches followed by attainment of criterion. Short or interrupted follow-up can lower this percentage; not a fixed-horizon success probability. Interpret alongside conditional trials to criterion. |
| `Reversal_new_side_attainment_pct` | 100 × switches followed by a new rich-side choice / observed switches | Percentage of observed switches followed by at least one choice of the new rich port. Short follow-up can lower this percentage; interpret alongside conditional perseveration. |
| `ChoiceHistory_AUC` | ROC area under the curve on chronologically held-out choices | Five-lag ridge logistic model trained on the first 70% of eligible choices, with a five-trial purge before testing. AUC quantifies prediction of left versus right choice, not task accuracy. Undefined when eligibility criteria are not met. |
| `Win-stay` | N(rewarded choice followed by same port) / N(eligible rewarded choices) | After earning a pellet, how often did the mouse choose the same port again? For example, 0.75 means it stayed on 75% of eligible rewarded choices. We compare consecutive choices in the same recording segment, no more than ten minutes apart for rewarded choices. A Pellet event within two minutes of the earlier choice and before the next choice marks it as rewarded. Restarts break the pairing. |
| `Lose-shift` | N(unrewarded choice followed by opposite port) / N(eligible unrewarded choices) | After a choice that did not earn a pellet, how often did the mouse try the opposite port? We compare consecutive choices within two minutes in the same recording segment. Unlike win-stay, the interval for lose-shift remains two minutes. |

## PR1 demand & breakpoints

| Metric / export field | Calculation | Interpretation |
|---|---|---|
| `MedianBreakPoint` | median(B₁,…,Bₖ) | What was the mouse's typical breakpoint across completed PR1 runs? We take the median block pellet counter value just before it resets to zero within the same recording segment. |
| `MaxBreakPoint` | max(Block_Pellet_Count in retained PR1 rows) | What was the highest block pellet counter reached in the retained PR1 data? We exclude the unfinished final run. This value is the highest observed counter, which may differ from the highest completed breakpoint. |
| `Numberofblocks` | Σ I(BPCᵢ > 0 and BPCᵢ₊₁ = 0 and same segment) | How many PR1 blocks did the mouse complete? A block is counted when its positive pellet counter resets to zero within the same recording segment. |
| `Demand_Q0_raw` | Q₀ in Q(P) = Q₀ / [1 + (P/α)^β] | How many pellets does the fitted demand curve predict at zero cost? This is an estimated value from the raw pellet counts, not a directly measured free-feeding total. |
| `Demand_alpha_raw` | α in Q(P) = Q₀ / [1 + (P/α)^β] | At what price does the fitted raw consumption curve fall to half of its estimated zero-cost level? A larger alpha means this halfway point occurs at a higher price. |
| `Demand_beta_raw` | β in Q(P) = Q₀ / [1 + (P/α)^β] | How abruptly does the fitted raw consumption curve fall as the price increases? Larger beta values give a steeper transition around alpha. |
| `Demand_alpha_FR` | α in Qnorm(P) = 100 / [1 + (P/α)^β] | At what price does the normalized demand curve fall to 50% of its fixed upper level? A larger alpha means consumption is maintained to a higher price. |
| `Demand_beta_FR` | β in Qnorm(P) = 100 / [1 + (P/α)^β] | How sharply does the normalized demand curve fall around its halfway point? Larger beta values mean a sharper drop. |

## PRExp price reach

| Metric / export field | Calculation | Interpretation |
|---|---|---|
| `PRExp_median_breakpoint_FR` | median(last completed FR per priced run) | Typical highest logged poke requirement completed within a run. Runs without valid FR on every pellet are omitted. |
| `PRExp_max_breakpoint_FR` | max(last completed FR per priced run) | Highest logged poke requirement completed across fully priced runs. |
| `PRExp_median_run_pellets` | median(pellets per completed run) | Typical pellet count per completed run, independent of logged price. |
| `PRExp_max_run_pellets` | max(pellets per completed run) | Largest pellet count per completed run, independent of logged price. |
| `PRExp_priced_runs` | N(completed runs with valid logged prices) | Count of completed runs with consecutive pellet counts and valid nondecreasing FR on every pellet. |
| `PRExp_alpha_FR` | α in reach(P) = 100 / [1 + (P/α)^β] | Fitted half-reach price in pokes. Fit requires at least five priced runs, three prices, and observed reach falling to 50% or less. |
| `PRExp_beta_FR` | β in reach(P) = 100 / [1 + (P/α)^β] | Steepness of the fitted PRExp price-reach curve. |
| `PRExp_fit_R2` | R² for fitted price reach | Goodness of fit to the observed percent of completed runs reaching each logged price. |

## Meals & interpellet intervals

| Metric / export field | Calculation | Interpretation |
|---|---|---|
| `Meal_count` | N(runs with size ≥ minimum pellets) | How many meals did the mouse have? Pellets close together in time form a run, and a run counts as a meal only if it meets your minimum pellet setting. |
| `Meal_mean_size` | Σ meal sizes / Meal_count | How many pellets were in a typical meal, on average? Only runs that qualify as meals contribute. |
| `Meal_mean_duration_s` | mean(last pellet time − first pellet time) | How long did a meal last, on average? We measure the time from its first pellet to its last pellet, in seconds. |
| `Meal_pellets_within` | Σ sizes of qualifying meals | How many pellets were part of a meal that met your minimum meal size? |
| `Meal_pellets_outside` | N(meal-analysis pellet events) − Meal_pellets_within | How many recorded pellet events occurred in small runs that did not qualify as meals? We refer to these as grazing pellets, based on your selected meal settings. |
| `Meal_pct_within` | 100 × Meal_pellets_within / (Meal_pellets_within + Meal_pellets_outside) | What percentage of the pellets used in meal analysis belonged to meals? For example, 80% means four out of every five analyzed pellets were part of a qualifying meal. |
| `Meal_pct_outside` | 100 × Meal_pellets_outside / (Meal_pellets_within + Meal_pellets_outside) | What percentage of the pellets used in meal analysis were outside meals? A higher value means feeding was more fragmented according to your chosen meal settings. This is the complement of the percentage within meals. |
| `Meal_mean_IPI_s` | mean(positive consecutive within-segment pellet intervals) | How many seconds elapsed between consecutive pellet events, on average? This includes long gaps between meals, so unusually long pauses can increase the mean. |
| `Meal_median_IPI_s` | median(positive consecutive within-segment pellet intervals) | What was the typical time between consecutive pellet events, in seconds? The median is less sensitive to long pauses than the mean and includes both within-meal and between-meal intervals. |

## Metadata

| Metric / export field | Calculation | Interpretation |
|---|---|---|
| `Weight` | numeric value of Weight5_Friday | The value supplied in the Weight5_Friday column of your metadata key. FEDViz reads this value rather than estimating body weight from behavior. |
| `Weight_Baseline` | imported baseline weight | The starting body weight entered in your metadata key, in the units you used when recording it. |
| `Weight_Final` | imported final weight | The ending body weight entered in your metadata key, in the units you used when recording it. |
| `Weight_gain` | imported value; conventionally final − baseline | How much body weight changed during the study, as supplied in your metadata key. Normally this is final weight minus baseline weight; FEDViz does not recalculate it. |
| `Weight_gain_pct` | imported value; conventionally 100 × (final − baseline) / baseline | How much body weight changed relative to starting weight, as a percentage supplied in your metadata key. Normally a value of 10 means a 10% gain; FEDViz does not recalculate it. |
