// FEDViz — definitions.js
const correlationExtraLabels={"Meal_init_early_pct":"Early meal initiation (%)","Meal_init_meal_free_60_pct":"Meal-free at 60 min (%)","Meal_init_rmst_90_min":"Restricted mean time to next meal (min)","Learning_index_pp_per_100_pokes":"Learning index (pp/100 pokes)","Learning_early_poke_accuracy_pct":"Early poke accuracy (%)","Learning_late_poke_accuracy_pct":"Late poke accuracy (%)","FR1_common_duration_pellets":"Pellets (common duration)","Meal_mean_size_microstructure":"Mean meal size (microstructure)","Meal_satiety_index_min_per_bin":"Satiety index","Meal_size_CV":"Meal size CV","Meal_within_rate_per_min":"Within-meal feeding rate","Meal_intermeal_interval_min":"Intermeal interval (min)","Meal_satiety_ratio_min_per_pellet":"Satiety ratio","Learning_index_pp_per_100_trials":"Learning index","Learning_progress_early_accuracy":"Early accuracy","Learning_progress_late_accuracy":"Late accuracy"};
// Shared metric eligibility; keep cohort-specific calculation and completeness policies separate.
const protocolMetricDefaults={"BEAM":['BEAM_activity_mean','BEAM_inactivity_mean','BEAM_temperature_C','BEAM_humidity_pct','BEAM_lux','BEAM_battery_V'],"FREE_FEED":['Total_pellets','Meal_count','Meal_mean_size','Meal_pct_outside'],"PRExp":['Total_pokes','Total_pellets','PRExp_alpha_FR','PRExp_median_breakpoint_FR','PRExp_median_run_pellets','Accuracy','RetrievalTime','Meal_pct_outside'],"PR1":['Total_pokes','Total_pellets','Demand_alpha_FR','MedianBreakPoint','Accuracy','RetrievalTime','Meal_pct_outside'],"FR1":['Left_Poke','Right_Poke','Accuracy','Total_pellets','RetrievalTime','Meal_pct_outside']};
function defaultMetricNamesForProtocol(mode){return Object.prototype.hasOwnProperty.call(protocolMetricDefaults,mode)?[...protocolMetricDefaults[mode]]:uniq([...defaultMetrics,'RetrievalTime','Meal_pct_outside'])}
const beamDerivedMetricLabels={BEAM_activity_Light:'Light-phase activity (%)',BEAM_activity_Dark:'Dark-phase activity (%)',BEAM_inactivity_Light:'Light-phase inactivity (%)',BEAM_inactivity_Dark:'Dark-phase inactivity (%)',BEAM_cosinor_mesor:'Cosinor MESOR (% activity)',BEAM_cosinor_range:'Cosinor peak-to-trough (percentage points)',BEAM_cosinor_R2:'Cosinor R²'};
function correlationMetricNames(base=allNames()){return uniq([...base,...Object.keys(correlationExtraLabels),...Object.keys(beamDerivedMetricLabels)])}
function metricsWithFiniteValues(names,values){return names.filter(m=>values.some(v=>finite(v[m])))}
function crossTaskMetricNames(){return uniq([...corePlotMetrics,...Object.keys(correlationExtraLabels),...Object.keys(beamDerivedMetricLabels)])}
function isBehavioralMetric(k){
 if(k.startsWith('BEAM_'))return /^BEAM_(activity|inactivity|cosinor_(mesor|range|R2))/.test(k);
 return !/weight|temperature|humidity|pressure|battery|lux|coverage|recording_hours|observed_hours|missing_hours|duration_hours|lights_off/i.test(k);
}
function correlationMetricRows(fs){if(fs.length&&fs.every(isBeam))return fs.map(f=>({f,v:beamStatsValues(f)}));const initiation=new Map(mealInitiationCohort(fs).records.map(o=>[o.f,o.v]));const {records:learn}=taskLearningRecords(fs);const learning=new Map(learn.map(r=>[r.f,r.v]));const common=fs.length&&fs.every(isFR1)?new Map(fr1TotalRecords(fs,true).map(f=>[f.name,summary(f).Total_pellets])):new Map();return fs.map(f=>isBeam(f)?({f,v:beamStatsValues(f)}):({f,v:{...summary(f),...(secondsOK(f)?microstructureRecord(f).v:{}),...learning.get(f),...Object.fromEntries(Object.keys(correlationExtraLabels).filter(k=>k.startsWith('Meal_init_')).map(k=>[k,initiation.get(f)?.[k]??NaN])),...(common.has(f.name)?{FR1_common_duration_pellets:common.get(f.name)}:{})}}))}
const metricDefinitions=[
 ['Instrumental learning',[["Learning_index_pp_per_100_pokes","OLS slope of active-poke accuracy per 100 pokes","How quickly does the mouse get better at choosing the active port? A value of +5 means accuracy increases by 5 percentage points per 100 pokes along the fitted trend. Pokes with unknown or conflicting active-port labels are omitted."],["Learning_early_poke_accuracy_pct","First complete bin accuracy (%)","Active pokes divided by eligible pokes in the first bin."],["Learning_late_poke_accuracy_pct","Last common bin accuracy (%)","Active pokes divided by eligible pokes in the final common bin."],["FR1_common_duration_pellets","Pellets counted over the time window covered by every recording.","With clock alignment this uses the shared clock-relative window. Otherwise, elapsed time starts at each recording’s start. Separate from full-recording totals."]]],
 ['BEAM rhythm',[["BEAM_cosinor_mesor","Intercept of fitted 24-hour sinusoid","The average activity level estimated by fitting a smooth 24-hour wave. In Stats, PCA, Correlations and Discovery this is expressed as percent activity; the rhythm dashboard can also show values standardized to a wild-type reference."],["BEAM_cosinor_range","2 × fitted sinusoid amplitude","How much activity changes between the highest and lowest points of the fitted 24-hour wave. For example, a peak of 30% and a trough of 10% give a range of 20 percentage points."],["BEAM_cosinor_peak_ZT","Peak phase modulo 24 hours","When is the fitted daily activity pattern at its highest? Time is measured in hours after lights on (ZT0). Midnight-like boundaries wrap around, so values of 23 and 1 are only two hours apart."],["BEAM_cosinor_R2","1 − SSE/SST","How closely does activity follow a smooth daily wave? R² near 1 indicates a close fit; near 0 indicates that the wave explains little of the hourly variation."],["BEAM_rhythm_light","Mean observed ZT0–11 hourly values","Mean light-phase activity in the selected rhythm scale."],["BEAM_rhythm_dark","Mean observed ZT12–23 hourly values","Mean dark-phase activity in the selected rhythm scale."]]],
 ['BEAM activity and environment',[["BEAM_activity_mean","Time-weighted activity fraction","Average activity on the device's 0–1 scale (0.2 corresponds to 20%). Samples are weighted by the time they represent, with a cap to avoid treating long gaps as observed data. If duration cannot be estimated, valid samples are averaged equally."],["BEAM_inactivity_mean","Time-weighted inactivity fraction","Average inactivity on the device's 0–1 scale. Samples are weighted by the time they represent, capped to avoid counting gaps. If duration cannot be estimated, valid samples are averaged equally."],["BEAM_activity_Light","Mean light-phase hourly activity (%)","Equal-weight mean of eligible clock-hour activity percentages during ZT0–11; at least nine eligible hours required."],["BEAM_activity_Dark","Mean dark-phase hourly activity (%)","Equal-weight mean of eligible clock-hour activity percentages during ZT12–23; at least nine eligible hours required."],["BEAM_inactivity_Light","Mean light-phase hourly inactivity (%)","Equal-weight mean of eligible clock-hour inactivity percentages during ZT0–11; at least nine eligible hours required."],["BEAM_inactivity_Dark","Mean dark-phase hourly inactivity (%)","Equal-weight mean of eligible clock-hour inactivity percentages during ZT12–23; at least nine eligible hours required."],["BEAM_temperature_C","Time-weighted mean temperature","Temperature in degrees Celsius; same capped sample-support weighting and fallback as activity."],["BEAM_humidity_pct","Time-weighted mean humidity","Relative humidity (%); same capped sample-support weighting and fallback as activity."],["BEAM_pressure_hPa","Time-weighted mean pressure","Atmospheric pressure (hPa); same capped sample-support weighting and fallback as activity."],["BEAM_lux","Time-weighted mean illuminance","Illuminance (lux); same capped sample-support weighting and fallback as activity."],["BEAM_battery_V","Time-weighted mean voltage","Battery voltage (V); same capped sample-support weighting and fallback as activity."]]],
 ['Additional meal and learning diagnostics',[["Meal_termination_at_minimum_pct","100 × N(eligible meals of minimum size) / N(eligible meals)","Probability (%) that a qualifying meal ends at the minimum pellet count. Requires at least five meals with the full meal-gap observation period before and after the meal."],["Meal_microstructure_meals","N(qualifying meals)","Number of qualifying meals in valid microstructure segments."],["Meal_intermeal_pairs","N(eligible meal pairs)","Number of positive end-to-next-onset intervals for interior qualifying meals."],["Learning_bin_trials","Selected choices per bin","Number of choices in each complete learning bin."],["Learning_progress_bins","N(complete bins in common window)","Number of bins used to fit the learning index for eligible recordings."],["Learning_common_trials","Common bins × choices per bin","Length of the shared learning window in choices."],["Learning_valid_trials","N(eligible choices)","Number of choices with valid learning accuracy labels."],["Meal_satiety_small_interval_min","Median subsequent interval (min)","For meals of minimum meal size; requires at least three eligible pairs in this bin."],["Meal_satiety_small_n","N(eligible pairs)","Number of eligible pairs in the minimum meal size category."],["Meal_satiety_medium_interval_min","Median subsequent interval (min)","For meals of minimum + 1 pellet; requires at least three eligible pairs in this bin."],["Meal_satiety_medium_n","N(eligible pairs)","Number of eligible pairs in the minimum + 1 pellet category."],["Meal_satiety_large_interval_min","Median subsequent interval (min)","For meals of minimum + 2 pellets; requires at least three eligible pairs in this bin."],["Meal_satiety_large_n","N(eligible pairs)","Number of eligible pairs in the minimum + 2 pellets category."],["Meal_satiety_extra_large_interval_min","Median subsequent interval (min)","For meals of minimum + 3 or more pellets; requires at least three eligible pairs in this bin."],["Meal_satiety_extra_large_n","N(eligible pairs)","Number of eligible pairs in the minimum + 3 or more pellets category."]]],
 ['Reinforcement learning (beta)',[["RL_alpha","α in Q ← Q + α(reward − Q)","How much does the model update its estimate of a port after a reward or missed reward? Larger values mean faster updating; smaller values mean past experience has more influence."],["RL_beta","β in logistic(β × (Qright − Qleft) + bias)","How strongly does the model favor the port it currently estimates to be better? Larger values mean choices depend more strongly on estimated reward values."],["RL_lapse","λ in λ/2 + (1−λ) × logistic(...)","The estimated fraction of choices made randomly, rather than according to the model's learned values and side preference."],["RL_bias","Additive right-choice log-odds","A measure of preference for one side regardless of estimated rewards. Positive means right preference, negative means left preference."],["RL_test_logloss","Mean negative log probability of observed choice","How far were the model's predicted probabilities from the choices the mouse actually made in later trials? Lower values mean better predictions."],["RL_test_gain","Side-bias baseline loss − model loss","Does the model predict later choices better than simply assuming a fixed left/right preference? Positive values mean it does."],["RL_test_pseudo_R2","1 − model loss / baseline loss","How much prediction error is reduced compared with a fixed side preference. A value of 0.2 means 20% lower log loss; negative values mean worse predictions. This is not the fraction of variance explained."],["RL_test_auc","Held-out ROC AUC","How well does the model distinguish later right choices from left choices? 0.5 means chance-level distinction and 1 means perfect distinction. This is not task accuracy."],["RL_test_accuracy","Fraction of held-out choices correctly predicted","Predictions at probability 0.5 receive half credit."],["RL_train_trials","N(training choices)","Number of choices in chronological training set."],["RL_test_trials","N(test choices)","Number of choices in chronological held-out set."],["RL_boundary_fit","1 if any full-fit parameter is near a bound, else 0","A value of 1 means at least one fitted parameter is very close to its allowed minimum or maximum (within 0.2% of the range). Such estimates may be unreliable."],["RL_eligible","1 if optimization succeeded","A value of 1 means the model fitting algorithm returned a solution. It does not mean the fit passed the quality checks."],["RL_screen_pass","1 if positive gain, AUC ≥0.60 and no boundary fit","A value of 1 means the model predicts later choices better than a fixed side preference, has AUC of at least 0.60, and has no parameters near their allowed limits."],["RL_comparison_gate","1 if more than half of recordings pass in every group","A value of 1 means more than half of the recordings in every group passed the fitting checks. Parameter comparisons and exports also require each included recording to pass."]]],
 ['Meal initiation', [["Meal_init_early_pct","Early meal initiation (%)","How likely is the next meal to start during the early post-meal period? We average the probabilities for 10–20 and 20–30 minutes, among meals not yet followed by another meal at the start of each interval. At least five eligible intervals are needed per bin."],["Meal_init_meal_free_60_pct","Meal-free at 60 min (%)","What percentage of meals are not followed by another meal within an hour? The estimate starts after the initial one-minute gap and accounts for recordings that end before the next meal. At least five initial intervals and sufficient follow-up are required."],["Meal_init_rmst_90_min","Restricted mean time to next meal (min)","Estimated waiting time for the next meal beyond the initial 1-minute gap, capped at 90 minutes after meal end (range: 0–89 min). Higher values mean longer post-meal pauses. Exploratory individual-recording metric."],["Meal_init_mean_size","Mean preceding meal size (pellets)","Mean size of qualifying meals contributing post-meal intervals."],["Meal_init_intervals","Post-meal intervals","Number of eligible post-meal intervals."],["Meal_init_risk_80","Meals at risk at 80 min","Number of eligible intervals reaching 80 min."]]],
 ['Meal microstructure and learning',[["Meal_mean_size_microstructure","Mean meal size (microstructure)","Mean pellet count across qualifying meals."],["Meal_satiety_index_min_per_bin","Satiety index","Do larger meals tend to be followed by longer pauses? A positive index means the typical wait until the next meal increases as meal size increases. The index is the fitted change in minutes per meal-size category, across four categories (minimum size, one extra pellet, two extra pellets, three or more extra pellets). At least two categories with three eligible meal pairs each are needed. Missing categories are omitted, so indices based on different meal sizes may not be directly comparable."],["Meal_size_CV","Meal size CV","How variable are meal sizes compared with their average size? Larger values mean less consistent meal sizes. Calculated as standard deviation divided by mean, with at least five meals and a positive mean."],["Meal_within_rate_per_min","Within-meal feeding rate","Mean across meals of 60 × (pellet count − 1) / meal duration in seconds; only positive-duration meals contribute."],["Meal_intermeal_interval_min","Intermeal interval (min)","Average time from the end of a meal to the start of the next qualifying meal, in minutes."],["Meal_satiety_ratio_min_per_pellet","Satiety ratio","How long does the mouse wait before its next meal relative to the size of the previous meal? For each eligible meal pair, divide the waiting time in minutes by the previous meal size in pellets, then average."],["Learning_index_pp_per_100_trials","Learning index","OLS slope of accuracy across complete choice bins, in percentage points per 100 choices. The longest common window retains at least half of initially eligible recordings in each eligible group. At least two complete bins are required; groups with no eligible recordings are omitted. Unknown or conflicting target labels are omitted."],["Learning_progress_early_accuracy","Early accuracy","Accuracy in the first complete bin of the common window."],["Learning_progress_late_accuracy","Late accuracy","Accuracy in the final complete bin of the common window."]]],
 ['PR1 fit diagnostics', [['Demand_R2_raw','1 − SSE/SST','How well does the raw demand curve explain the observed consumption variation?'],['Demand_R2_FR','1 − SSE/SST','How well does the normalized demand curve fit?'],['Demand_bound_raw','1 if parameter near optimization bound, else 0','A value of 1 flags a raw fit near its allowed parameter limits.'],['Demand_bound_FR','1 if parameter near optimization bound, else 0','A value of 1 flags a normalized fit near its allowed parameter limits.']]],
 ['Additional behavior metrics',[
 ['Counter_high_reward_probability','Σ eligible high-side BPC increments / eligible high-side choices','Counter-based reward probability audit; only adjacent rows in the same segment with stable known rich side and a block pellet counter increment of 0 or 1 contribute.'],
 ['Counter_low_reward_probability','Σ eligible low-side BPC increments / eligible low-side choices','Same counter-based audit for low-side choices.'],
 ['Counter_reward_eligible_trials','N(eligible high-side choices) + N(eligible low-side choices)','Number of choices included in the counter-based audit.'],
 ['All_pokes','N(events containing Left or Right, or exactly Poke)','How many poke events of all types occurred, including timeout and dispensing?'],
 ['Pokes_per_minute','Total_pokes / observed minutes','How many ordinary left, right and generic Poke events occurred per minute?'],
 ['All_pokes_per_minute','All_pokes / observed minutes','How often did the subject poke, including specialized poke events?'],
 ['Pellets_per_minute','Total_pellets / observed minutes','How many recorded pellet deliveries occurred per minute?'],
 ['Accuracy_excluding_BPC0','Correct choices with BPC > 0 / known-side choices with BPC > 0','How often did the subject choose the better port after the block pellet counter became positive? Missing counters are omitted.'],
 ['Empirical_high_reward_probability','Rewarded high-side choices / high-side choices','How often did a high-probability choice lead to a Pellet event within two minutes, before another choice or restart?'],
 ['Empirical_low_reward_probability','Rewarded low-side choices / low-side choices','How often did a low-probability choice lead to a Pellet event under the same rules?']]],
 [
  "Recording & feeding",
  [
   [
    "Pokes_per_hour","Total pokes / observed hours","Daily poke rate per recording, using the observed duration of each daily window."
   ],
   ["Pellets_per_hour","Total pellets / observed hours","Daily pellet rate per recording."],
   ["Meals_per_hour","Meal count / observed hours","Daily meal rate per recording; uses the selected meal definition."],
   [
    "Total_pokes",
    "N(Left) + N(Right) + N(Poke)",
    "How many times did the mouse poke either port? We count ordinary Left and Right events and generic Poke events, but not pokes during timeout or other specially labeled events."
   ],
   [
    "Total_pellets",
    "N(Pellet)",
    "How many pellets did the device record as delivered? We count Pellet events rather than reading the final pellet counter. This is not necessarily the number of pellets retrieved or eaten."
   ],
   [
    "PokesPerPellet",
    "Total_pokes / Total_pellets",
    "How many pokes did it take, on average, to earn one pellet? Higher values mean more pokes per pellet. If no pellets were recorded, this metric is undefined."
   ],
   [
    "Daily_Pellets",
    "Total_pellets × 24 / observed hours",
    "How many pellets would the mouse earn in 24 hours if it continued at its observed rate? This is an estimate, not necessarily an actual day's intake. It uses the selected observation window."
   ],
   [
    "Recording_hours",
    "(max(valid timestamp) − min(valid timestamp)) / 3,600,000",
    "How long is the retained recording? This is the time between its first and last valid event timestamps, in hours."
   ],
   [
    "RetrievalTime",
    "median(RTᵢ : 0 ≤ RTᵢ < 10)",
    "How long did the mouse typically take to retrieve a pellet? We use the median recorded retrieval time, keeping values from zero up to (but not including) 10 seconds."
   ],
   ["Median_inter_poke_interval_s","Median of successive ordinary poke timestamp differences (s)","Typical time between consecutive ordinary nose pokes on either port. Includes zero-second intervals at the device timestamp resolution; excludes recording breaks, gaps greater than 8 hours, and recordings without demonstrable seconds resolution."],
   [
    "PokeTime",
    "median(PTᵢ : 0 < PTᵢ < 1)",
    "How long did the mouse typically hold its nose in the port? We use the median recorded poke duration, keeping only values greater than zero and shorter than one second."
   ],
   [
    "LeftinTimeOut",
    "N(LeftinTimeOut)",
    "How often did the mouse poke the left port during timeout? We count events labeled LeftinTimeOut."
   ],
   [
    "Left Poke with Pellet",
    "N(LeftWithPellet)",
    "How often did the mouse poke the left port while a pellet was present? We count events labeled LeftWithPellet."
   ],
   [
    "Right_Poke",
    "N(Right)",
    "How many ordinary right-port pokes were recorded?"
   ],
   [
    "Left_Poke",
    "N(Left) within retained completed-run PR1 rows",
    "How many ordinary left-port pokes were recorded? For PR1, this metric uses fully observed completed runs; for circadian plots, it counts left pokes in each hour."
   ]
  ]
 ],
 [
  "Choice behavior",
  [
   [
    "Accuracy",
    "N(choice = rich side) / N(choices with known rich side)",
    "How often did the mouse choose the better port? In a bandit task, this is the higher-reward-probability port; in FR1 or PR1, it is the active port. For example, 0.8 means 80% of choices with a known correct side were correct. It does not mean 80% of choices earned a pellet."
   ],
   [
    "Active_Pokes",
    "N(choice = rich side)",
    "How many times did the mouse choose the better or active port? Choices where the correct side is unknown are not counted."
   ],
   [
    "Inactive_Pokes",
    "N(classifiable choices) − Active_Pokes",
    "How many times did the mouse choose the other port? Choices where the correct side is unknown are not counted."
   ],
   [
    "PeakAccuracy",
    "mean over eligible reversals [ (1/10) Σ I(choice = rich side) for trials −11…−2 ]",
    "How well was the mouse performing just before the reward contingencies switched? We average accuracy across the ten choices before the final pre-switch choice, which is excluded. A reversal must have eleven eligible choices before the switch and an observed first choice after it, with no segment boundary. Later choices are not required. This is not the highest accuracy observed."
   ],
   [
    "PostReversalAccuracy5",
    "Mean accuracy over first 5 choices after each switch",
    "Only reversals with five observed post-switch choices contribute."
   ],
   ["Reversal_recovery_slope","OLS slope of recording-average accuracy at trials 0–5 (probability/trial)","Uses the same eligible reversals as the reversal curve (11 valid choices before and after the switch, within one segment). Higher values indicate faster early recovery; negative and zero slopes are retained. Undefined when no eligible reversals exist. Interpret with immediate and pre-reversal accuracy."],
   ["Reversal_recovery_n","Number of eligible reversal windows","Denominator for the recovery slope; same reversals as the central reversal curve."],
   ["Reversal_cost","Mean pre-switch accuracy minus post-switch accuracy","Matched ten-choice windows; final pre-switch choice excluded."],
   ["Perseveration_choices","Mean number of old-side choices before first new-side choice","Only switches where a new-side choice is observed contribute. This conditional average can be misleading alone; inspect new-side attainment percentage."],
   ["Trials_to_criterion","Mean choices to first 4 correct in 5","Only switches reaching criterion contribute. This conditional average can be misleading alone; inspect criterion attainment percentage."],
   ["Bandit_reversals","Count of observed rich-side switches","Within recording segments."],
   ["Bandit_reversals_eligible","Count of matched ten-choice windows","Final pre-switch choice excluded."],
   ["PostReversal_n","Count of switches with five post-switch choices","Denominator for post-reversal accuracy."],
   ["Perseveration_observed","Count of switches with a new-side choice","Denominator for perseveration."],
   ["Criterion_reversals","Count of switches reaching criterion","Denominator for conditional trials to criterion."],
   ["Reversal_criterion_attainment_pct","100 × switches reaching four correct choices in five / observed switches","Percentage of observed switches followed by attainment of criterion. Short or interrupted follow-up can lower this percentage; not a fixed-horizon success probability. Interpret alongside conditional trials to criterion."],
   ["Reversal_new_side_attainment_pct","100 × switches followed by a new rich-side choice / observed switches","Percentage of observed switches followed by at least one choice of the new rich port. Short follow-up can lower this percentage; interpret alongside conditional perseveration."],
   [
    "ChoiceHistory_AUC","ROC area under the curve on chronologically held-out choices","Five-lag ridge logistic model trained on the first 70% of eligible choices, with a five-trial purge before testing. AUC quantifies prediction of left versus right choice, not task accuracy. Undefined when eligibility criteria are not met."
   ],
   [
    "Win-stay",
    "N(rewarded choice followed by same port) / N(eligible rewarded choices)",
    "After earning a pellet, how often did the mouse choose the same port again? For example, 0.75 means it stayed on 75% of eligible rewarded choices. We compare consecutive choices in the same recording segment, no more than ten minutes apart for rewarded choices. A Pellet event within two minutes of the earlier choice and before the next choice marks it as rewarded. Restarts break the pairing."
   ],
   [
    "Lose-shift",
    "N(unrewarded choice followed by opposite port) / N(eligible unrewarded choices)",
    "After a choice that did not earn a pellet, how often did the mouse try the opposite port? We compare consecutive choices within two minutes in the same recording segment. Unlike win-stay, the interval for lose-shift remains two minutes."
   ]
  ]
 ],
 [
  "PR1 demand & breakpoints",
  [
   [
    "MedianBreakPoint",
    "median(B₁,…,Bₖ)",
    "What was the mouse's typical breakpoint across completed PR1 runs? We take the median block pellet counter value just before it resets to zero within the same recording segment."
   ],
   [
    "MaxBreakPoint",
    "max(Block_Pellet_Count in retained PR1 rows)",
    "What was the highest block pellet counter reached in the retained PR1 data? We exclude the unfinished final run. This value is the highest observed counter, which may differ from the highest completed breakpoint."
   ],
   [
    "Numberofblocks",
    "Σ I(BPCᵢ > 0 and BPCᵢ₊₁ = 0 and same segment)",
    "How many PR1 blocks did the mouse complete? A block is counted when its positive pellet counter resets to zero within the same recording segment."
   ],
   [
    "Demand_Q0_raw",
    "Q₀ in Q(P) = Q₀ / [1 + (P/α)^β]",
    "How many pellets does the fitted demand curve predict at zero cost? This is an estimated value from the raw pellet counts, not a directly measured free-feeding total."
   ],
   [
    "Demand_alpha_raw",
    "α in Q(P) = Q₀ / [1 + (P/α)^β]",
    "At what price does the fitted raw consumption curve fall to half of its estimated zero-cost level? A larger alpha means this halfway point occurs at a higher price."
   ],
   [
    "Demand_beta_raw",
    "β in Q(P) = Q₀ / [1 + (P/α)^β]",
    "How abruptly does the fitted raw consumption curve fall as the price increases? Larger beta values give a steeper transition around alpha."
   ],
   [
    "Demand_alpha_FR",
    "α in Qnorm(P) = 100 / [1 + (P/α)^β]",
    "At what price does the normalized demand curve fall to 50% of its fixed upper level? A larger alpha means consumption is maintained to a higher price."
   ],
   [
    "Demand_beta_FR",
    "β in Qnorm(P) = 100 / [1 + (P/α)^β]",
    "How sharply does the normalized demand curve fall around its halfway point? Larger beta values mean a sharper drop."
   ]
  ]
 ],
 [
  "PRExp price reach",
  [
   ["PRExp_median_breakpoint_FR","median(last completed FR per priced run)","Typical highest logged poke requirement completed within a run. Runs without valid FR on every pellet are omitted."],
   ["PRExp_max_breakpoint_FR","max(last completed FR per priced run)","Highest logged poke requirement completed across fully priced runs."],
   ["PRExp_median_run_pellets","median(pellets per completed run)","Typical pellet count per completed run, independent of logged price."],
   ["PRExp_max_run_pellets","max(pellets per completed run)","Largest pellet count per completed run, independent of logged price."],
   ["PRExp_priced_runs","N(completed runs with valid logged prices)","Count of completed runs with consecutive pellet counts and valid nondecreasing FR on every pellet."],
   ["PRExp_alpha_FR","α in reach(P) = 100 / [1 + (P/α)^β]","Fitted half-reach price in pokes. Fit requires at least five priced runs, three prices, and observed reach falling to 50% or less."],
   ["PRExp_beta_FR","β in reach(P) = 100 / [1 + (P/α)^β]","Steepness of the fitted PRExp price-reach curve."],
   ["PRExp_fit_R2","R² for fitted price reach","Goodness of fit to the observed percent of completed runs reaching each logged price."]
  ]
 ],
 [
  "Meals & interpellet intervals",
  [
   [
    "Meal_count",
    "N(runs with size ≥ minimum pellets)",
    "How many meals did the mouse have? Pellets close together in time form a run, and a run counts as a meal only if it meets your minimum pellet setting."
   ],
   [
    "Meal_mean_size",
    "Σ meal sizes / Meal_count",
    "How many pellets were in a typical meal, on average? Only runs that qualify as meals contribute."
   ],
   [
    "Meal_mean_duration_s",
    "mean(last pellet time − first pellet time)",
    "How long did a meal last, on average? We measure the time from its first pellet to its last pellet, in seconds."
   ],
   [
    "Meal_pellets_within",
    "Σ sizes of qualifying meals",
    "How many pellets were part of a meal that met your minimum meal size?"
   ],
   [
    "Meal_pellets_outside",
    "N(meal-analysis pellet events) − Meal_pellets_within",
    "How many recorded pellet events occurred in small runs that did not qualify as meals? We refer to these as grazing pellets, based on your selected meal settings."
   ],
   [
    "Meal_pct_within",
    "100 × Meal_pellets_within / (Meal_pellets_within + Meal_pellets_outside)",
    "What percentage of the pellets used in meal analysis belonged to meals? For example, 80% means four out of every five analyzed pellets were part of a qualifying meal."
   ],
   [
    "Meal_pct_outside",
    "100 × Meal_pellets_outside / (Meal_pellets_within + Meal_pellets_outside)",
    "What percentage of the pellets used in meal analysis were outside meals? A higher value means feeding was more fragmented according to your chosen meal settings. This is the complement of the percentage within meals."
   ],
   [
    "Meal_mean_IPI_s",
    "mean(positive consecutive within-segment pellet intervals)",
    "How many seconds elapsed between consecutive pellet events, on average? This includes long gaps between meals, so unusually long pauses can increase the mean."
   ],
   [
    "Meal_median_IPI_s",
    "median(positive consecutive within-segment pellet intervals)",
    "What was the typical time between consecutive pellet events, in seconds? The median is less sensitive to long pauses than the mean and includes both within-meal and between-meal intervals."
   ]
  ]
 ],
 [
  "Metadata",
  [
   [
    "Weight",
    "numeric value of Weight5_Friday",
    "The value supplied in the Weight5_Friday column of your metadata key. FEDViz reads this value rather than estimating body weight from behavior."
   ],
   [
    "Weight_Baseline",
    "imported baseline weight",
    "The starting body weight entered in your metadata key, in the units you used when recording it."
   ],
   [
    "Weight_Final",
    "imported final weight",
    "The ending body weight entered in your metadata key, in the units you used when recording it."
   ],
   [
    "Weight_gain",
    "imported value; conventionally final − baseline",
    "How much body weight changed during the study, as supplied in your metadata key. Normally this is final weight minus baseline weight; FEDViz does not recalculate it."
   ],
   [
    "Weight_gain_pct",
    "imported value; conventionally 100 × (final − baseline) / baseline",
    "How much body weight changed relative to starting weight, as a percentage supplied in your metadata key. Normally a value of 10 means a 10% gain; FEDViz does not recalculate it."
   ]
  ]
 ]
];
function isBanditAnalysis(){return selectedFiles().length>0&&selectedFiles().every(isBandit)}
function multiTaskMetricCompatible(m){return !multiTask()||['Total_pellets','Daily_Pellets','Recording_hours','Meal_count','Meal_mean_size','Meal_mean_duration_s','Meal_pct_outside','Meal_median_IPI_s','Weight'].includes(m)||metadataMetrics().includes(m)}
function availableMetricNames(recordings=analyzed()){if(multiTask()){const values=recordings.map(f=>summary(f));return allNames().filter(m=>multiTaskMetricCompatible(m)&&values.some(v=>finite(v[m])))}if(view==='Learning')return learningMetricSpecs(protocolMode()).map(s=>s.metric);if(view==='Daily Analysis')return dailyMetricNames(dailyDataset(recordings));const values=['Correlational analyses','PCA'].includes(view)?correlationMetricRows(recordings).map(r=>r.v):recordings.map(f=>summary(f));if(['Correlational analyses','PCA'].includes(view))return metricsWithFiniteValues(correlationMetricNames(),values);if(view==='Meal analysis')return mealKeys.filter(m=>values.some(v=>finite(v[m])));return allNames().filter(m=>(view!=='Analysis'||!isBanditAnalysis()||!mealKeys.includes(m))&&(!freeFeedOnly()||! /poke|accuracy|win.stay|lose.shift|breakpoint|demand|numberofblocks/i.test(m))&&(view!=='Circadian'||circMetricSupported(m))&&(view!=='Daily Analysis'||!metadataMetrics().includes(m))&&values.some(v=>finite(v[m])))}
// Keep the first definition when a metric appears in multiple documentation sections.
const metricDefinitionRows=metricDefinitions.flatMap(([,rows])=>rows);
const metricDefinitionIndex=new Map();
for(const row of metricDefinitionRows)if(!metricDefinitionIndex.has(row[0]))metricDefinitionIndex.set(row[0],row);
function metricDefinition(m){return metricDefinitionIndex.get(m)}
function showMetricDefinitions(){
 const dialog=$('metricDefinitionsDialog'),out=$('metricDefinitionsBody');
 const known=new Set([...metricDefinitionRows.map(r=>r[0]),...['Win-stay','Lose-shift','PeakAccuracy'].flatMap(m=>['Day','Night'].map(p=>m+'_'+p))]);
 const available=new Set(availableMetricNames());
 const extra=[...available].filter(m=>!known.has(m));
 const phaseDefinitions=['Win-stay','Lose-shift','PeakAccuracy'].flatMap(m=>{const base=metricDefinition(m);return ['Day','Night'].map(phase=>[m+'_'+phase,base[1],base[2]+' Calculated using only events in the configured '+phase.toLowerCase()+' phase.'])});
 const sections=[...metricDefinitions,['Light and dark phase metrics',phaseDefinitions]].map(([heading,rows])=>[heading,rows.filter(r=>available.has(r[0]))]).filter(([,rows])=>rows.length);
 if(extra.length)sections.push(['Other imported numeric metrics',extra.map(m=>[m,'numeric value; definition not listed','This may be an imported metadata column or a computed recording metric without a dedicated definition. Check its source for meaning and units.'])]);
 const notes={
 'Meal microstructure and learning':'Microstructure splits recordings at invalid segment boundaries, including gaps greater than 8 hours. Subsequent intervals are measured from the end of an interior qualifying meal to the onset of the next qualifying meal; first and last meals are not index meals. Satiety indices are exploratory associations, not direct physiological measurements. Learning uses the current bin size and group-dependent common window, so results can change when the grouping or selection changes.',
 'Choice behavior':'The rich side is the port with the higher reward probability (or the active port in FR1/PR1). FEDViz identifies it from the recording. In the equations, I(condition) is 1 when the condition is true and 0 otherwise. If there are no eligible choices for a ratio, no value is reported.',
 'PR1 demand & breakpoints':'As the price of a pellet increases, we fit a curve describing how consumption changes. Here P is the positive Block_Pellet_Count and Q is the number of Pellet events at that price. For normalized fits, consumption at the lowest observed price is set to 100%. Fits minimize squared error and require at least five completed blocks and three distinct prices. PR1-specific metrics exclude incomplete runs at recording or selection boundaries.',
 'Meals & interpellet intervals':'You decide what counts as a meal using the meal interval and minimum pellet settings. Pellets separated by less than the interval are grouped together; a gap at or above the interval starts a new run. We use PelletTaken when present in the original acquisition segment, otherwise Pellet; filtering does not change this choice. Suspected recording gaps greater than 8 hours, restarts and recording boundaries break meal and interval calculations. Events with equal timestamps are skipped unless the pellet counter establishes a distinct pellet, and a new recording segment starts a new run. Files without demonstrable seconds resolution cannot be used for meal analysis. Consequently, the meal pellet total may differ from Total_pellets.',
 'Metadata':'Additional numeric columns are imported directly, not computed by FEDViz.'
 };
 out.innerHTML='<p>Use the All metrics checkbox to select or clear every available metric, or use a category checkbox to change only that category. A partially filled checkbox indicates a mixed selection. Search narrows the visible list without changing selections; Defaults restores the standard metrics for the current task. Each definition explains what the number tells you and how FEDViz calculates it. N(event) means the number of recorded events of that type. Calculations generally use your selected recording window; missing or undefined values do not contribute to group averages.</p>'+sections.map(([heading,rows])=>'<section><h3>'+esc(heading)+'</h3>'+(notes[heading]?'<p>'+esc(notes[heading])+'</p>':'')+'<table><thead><tr><th>Metric</th><th>What does it mean?</th><th>Calculation</th></tr></thead><tbody>'+rows.map(([m,formula,plain])=>'<tr><td><strong>'+esc(axisLabel(m))+'</strong>'+(axisLabel(m)!==m&&!m.startsWith('PeakAccuracy')?'<small>'+esc(m)+'</small>':'')+'</td><td>'+esc(plain)+'</td><td class="metric-formula"><details><summary>Show calculation</summary>'+esc(formula)+'</details></td></tr>').join('')+'</tbody></table></section>').join('')+'<section><h3>Circadian aggregation</h3><p>For hourly count plots, FEDViz divides the number of events by the amount of recording time available in each clock-hour bin. Day and night counts estimate a 12-hour total from the observed hourly rate. FED phase estimates require at least 9 hours of coverage across distinct clock hours; BEAM requires at least 9 eligible hourly bins. Accuracy, win-stay, lose-shift and meal percentages combine the underlying counts before calculating the ratio. Other metrics use their relevant weights or hourly averages. Group plots average the available values from individual recordings.</p></section>';
 if(!available.size)out.innerHTML='<p>No metrics have valid values in the current analysis selection. Load recordings or review data selection and exclusions.</p>';
 if(!dialog.open)dialog.showModal();
}
const metricAxisLabels={...{ChoiceHistory_AUC:'Choice prediction AUC',Meal_count:'Meal count',Meal_mean_size:'Mean meal size (pellets)',Meal_mean_duration_s:'Mean meal duration (s)',Meal_pellets_within:'Pellets within meals',Meal_pellets_outside:'Pellets outside meals',Meal_mean_IPI_s:'Mean interpellet interval (s)',Meal_median_IPI_s:'Median interpellet interval (s)',Pokes_per_hour:'Pokes/hour',Pellets_per_hour:'Pellets/hour',Meals_per_hour:'Meals/hour',Demand_alpha_FR:'Alpha (FR)',MedianBreakPoint:'Median breakpoint',PRExp_median_breakpoint_FR:'Median breakpoint (pokes)',PRExp_max_breakpoint_FR:'Max breakpoint (pokes)',PRExp_median_run_pellets:'Median pellets per completed run',PRExp_max_run_pellets:'Max pellets per completed run',PRExp_priced_runs:'Priced runs',PRExp_alpha_FR:'Half-reach price (pokes)',PRExp_beta_FR:'Price-reach slope',PRExp_fit_R2:'Price-reach fit R²',Meal_pct_within:'Pellets within meals (%)',Meal_pct_outside:'Grazing pellets (%)',Left_Poke:'Left pokes',Right_Poke:'Right pokes',Total_pokes:'Total pokes',Total_pellets:'Total pellets',RetrievalTime:'Retrieval time',PokeTime:'Poke duration',Median_inter_poke_interval_s:'Median inter-poke interval (s)',PokesPerPellet:'Pokes per pellet',Daily_Pellets:'Daily pellets',Accuracy:'Total accuracy',PeakAccuracy:'Pre-reversal accuracy',Reversal_recovery_slope:'Reversal recovery slope (probability/trial)',Reversal_recovery_n:'Eligible recovery reversals',Perseveration_choices:'Perseveration (successful reversals)',Trials_to_criterion:'Trials to criterion (successful reversals)',Reversal_criterion_attainment_pct:'Reversals reaching criterion (%)',Reversal_new_side_attainment_pct:'Reversals choosing new side (%)',Recording_hours:'Observation duration (hours)',Event_span_hours:'Retained event span (hours)',Probability_conflict_trials:'Conflicting probability trials',Weight_Baseline:'Baseline weight',Weight_Final:'Final weight',Weight_gain:'Weight gain',Weight_gain_pct:'Weight gain (%)'},...correlationExtraLabels,...beamDerivedMetricLabels,...{BEAM_activity_mean:'Mean activity (fraction)',BEAM_inactivity_mean:'Mean inactivity (fraction)',BEAM_temperature_C:'Temperature (°C)',BEAM_humidity_pct:'Humidity (%)',BEAM_pressure_hPa:'Pressure (hPa)',BEAM_lux:'Light (lux)',BEAM_battery_V:'Battery voltage (V)'},PeakAccuracy_Day:'Pre-reversal accuracy (Day)',PeakAccuracy_Night:'Pre-reversal accuracy (Night)'};
function axisLabel(m){return Object.prototype.hasOwnProperty.call(metricAxisLabels,m)?metricAxisLabels[m]:m}
function metricSelectionLabel(m,mode){return axisLabel(m)}

const shortMetricHelp={
 Reversal_probability:'Fraction of choices directed to the currently higher-reward-probability port at each trial relative to a reversal. The red line marks the switch; 0.5 is chance performance. Shading shows the group confidence interval.',
 ChoiceHistory_coefficient:'How strongly a rewarded choice one to five trials ago predicts the next port choice, accounting for other recent choices and rewards. Positive values indicate a tendency to return to the rewarded port; negative values indicate a tendency to choose the opposite port. Zero indicates no association at that lag. Lines show group averages and shaded areas show pointwise 95% confidence intervals across recordings. The model also includes unrewarded choices, but those coefficients are not displayed.',
 Total_pokes:'Total number of nose pokes, excluding timeout pokes and other specially labeled pokes.',
 Total_pellets:'Number of recorded pellet deliveries. This is not necessarily the number eaten.',
 PokesPerPellet:'Total pokes divided by total pellets. For example, 10 pokes for 5 pellets = 2 pokes per pellet.',
 Daily_Pellets:'Pellets per observed hour multiplied by 24: estimated daily pellet deliveries.',
 Recording_hours:'Elapsed recording time in hours.',
 RetrievalTime:'Median pellet retrieval time in seconds, excluding times of 10 seconds or more.',
 PokeTime:'Median nose-poke duration in seconds, using positive durations shorter than one second.',
 Accuracy:'Fraction of choices made at the higher-reward-probability (or active) port. A value of 0.8 means 80% correct choices, not 80% rewarded.',
 Reversal_recovery_slope:'How rapidly does accuracy recover after a switch? Fit a straight line to the recording-average reversal curve over trials 0–5. A slope of 0.10 corresponds to a rise of 10 percentage points per trial. Zero or negative slopes are retained; no eligible reversals gives a missing value. Interpret alongside pre-reversal and immediate post-reversal accuracy.',
 PeakAccuracy:'Mean accuracy across trials −11 to −2 before eligible reversals. The final choice before the switch is excluded.',
 'Win-stay':'Fraction of rewarded choices followed by another poke at the same port.',
 'Lose-shift':'Fraction of unrewarded choices followed by a poke at the opposite port.',
 Pokes_per_hour:'Number of ordinary pokes divided by observed hours.',
 Pellets_per_hour:'Number of pellet deliveries divided by observed hours.',
 Meals_per_hour:'Number of qualifying meals divided by observed hours.',
 Meal_count:'Number of pellet clusters meeting the selected meal interval and minimum pellet settings.',
 Meal_mean_size:'Average number of pellets in a qualifying meal.',
 Meal_mean_duration_s:'Average time from first to last pellet in a meal, in seconds.',
 Meal_pellets_within:'Number of analyzed pellets belonging to qualifying meals.',
 Meal_pellets_outside:'Number of analyzed pellets outside qualifying meals.',
 Meal_pct_within:'Percentage of analyzed pellets within qualifying meals.',
 Meal_pct_outside:'Percentage of analyzed pellets outside qualifying meals (grazing). Depends on your meal interval and minimum size settings.',
 Meal_mean_IPI_s:'Mean time between consecutive pellet events within a recording segment, in seconds.',
 Meal_median_IPI_s:'Median time between consecutive pellet events within a recording segment, in seconds.',
 Weight:'Body weight imported from the Weight5_Friday column of the metadata key.',
 Weight_Baseline:'Starting body weight supplied in your metadata key.',
 Weight_Final:'Final body weight supplied in your metadata key.',
 Weight_gain:'Weight change supplied in your metadata key.',
 Weight_gain_pct:'Percentage weight change supplied in your metadata key.',
 Meal_IPI_distribution:'Percentage of analyzed positive interpellet intervals in each time bin. The red line marks the selected meal interval cutoff; minimum meal size also determines meal membership.',
 PCA_PC1:'Where a recording lies along the direction that captures the most variation in the selected measurements. PC1 combines measurements into a single score rather than representing one original metric.',
 PCA_PC2:'Where a recording lies along a second direction that captures the most remaining variation, independently of PC1.',
 PCA_loadings:'Which measurements contribute to the PCA axes? Larger bars in either direction indicate stronger contributions. The signs describe the direction of the contribution, not whether a metric is good or bad.'
};
function openPlotMetricDialog(d){
 bindDialogBackdrop(d,{handleCancel:true});
 if(!d.open)d.showModal();
}
function showPlotMetricHelp(m,context=''){
 if(m==='ChoiceHistory_AUC'){openPlotMetricDialog($('aucHelpDialog'));return}
 const entry=metricDefinition(m),d=$('plotMetricHelpDialog');
 $('plotMetricHelpTitle').textContent=({Reversal_probability:'P(high-probability choice)',ChoiceHistory_coefficient:'Rewarded choice coefficient',Meal_IPI_distribution:'Interpellet interval distribution',PCA_PC1:'Principal component 1',PCA_PC2:'Principal component 2',PCA_loadings:'PCA loadings'})[m]||axisLabel(m);
 const body=$('plotMetricHelpBody');body.replaceChildren();
 const add=(tag,value,parent=body)=>{const e=document.createElement(tag);e.textContent=value;parent.append(e);return e};
 add('p',shortMetricHelp[m]||axisHelpText[m]||entry?.[2]||'Numeric metric without a dedicated definition. Check the calculation or metadata source for meaning and units.');
 if(m==='Reversal_recovery_slope'){
  const figure=document.createElement('div');figure.innerHTML="<svg viewBox=\"0 0 340 236\" role=\"img\" aria-label=\"Illustrative reversal curves with fitted recovery slopes over trials zero through five\" style=\"width:100%;max-width:440px;height:auto;display:block;margin:auto\"><rect x=\"181\" y=\"25\" width=\"69.5\" height=\"155\" fill=\"#999\" opacity=\".12\"/><path d=\"M42 25V180H320\" fill=\"none\" stroke=\"currentColor\" opacity=\".5\"/><path d=\"M42 102.5H320\" stroke=\"currentColor\" stroke-dasharray=\"6 5\" opacity=\".55\"/><path d=\"M181 25V180\" stroke=\"#dc5555\" stroke-dasharray=\"5 5\"/><polyline points=\"42,65.3 55.9,62.2 69.8,69.95 83.7,62.2 97.6,66.85000000000001 111.5,63.75 125.4,59.099999999999994 139.3,54.44999999999999 153.2,45.150000000000006 167.10000000000002,97.85 181,152.1 194.9,108.7 208.8,90.10000000000001 222.70000000000002,85.45 236.6,82.35 250.5,79.25 264.4,73.05000000000001 278.3,77.69999999999999 292.20000000000005,73.05000000000001 306.1,76.14999999999999 320,76.14999999999999\" fill=\"none\" stroke=\"#38ad86\" stroke-width=\"1.7\"/><line x1=\"181\" y1=\"131.6547619047619\" x2=\"250.5\" y2=\"67.66190476190476\" stroke=\"#38ad86\" stroke-width=\"3\" stroke-dasharray=\"4 3\"/><polyline points=\"42,65.3 55.9,59.099999999999994 69.8,65.3 83.7,56 97.6,65.3 111.5,63.75 125.4,68.4 139.3,49.80000000000001 153.2,56 167.10000000000002,102.5 181,152.1 194.9,127.3 208.8,111.8 222.70000000000002,114.9 236.6,100.95 250.5,94.75 264.4,90.10000000000001 278.3,85.45 292.20000000000005,79.25 306.1,87 320,74.6\" fill=\"none\" stroke=\"#819ffc\" stroke-width=\"1.7\"/><line x1=\"181\" y1=\"142.8738095238095\" x2=\"250.5\" y2=\"91.05952380952381\" stroke=\"#819ffc\" stroke-width=\"3\" stroke-dasharray=\"4 3\"/><g fill=\"currentColor\" font-size=\"10\"><text x=\"34\" y=\"183\" text-anchor=\"end\">0</text><text x=\"34\" y=\"144.25\" text-anchor=\"end\">0.25</text><text x=\"34\" y=\"105.5\" text-anchor=\"end\">0.5</text><text x=\"34\" y=\"66.75\" text-anchor=\"end\">0.75</text><text x=\"34\" y=\"28\" text-anchor=\"end\">1</text><text x=\"42\" y=\"195\" text-anchor=\"middle\">-10</text><text x=\"111.5\" y=\"195\" text-anchor=\"middle\">-5</text><text x=\"181\" y=\"195\" text-anchor=\"middle\">0</text><text x=\"250.5\" y=\"195\" text-anchor=\"middle\">5</text><text x=\"320\" y=\"195\" text-anchor=\"middle\">10</text><text x=\"216\" y=\"15\" text-anchor=\"middle\">Fitting window</text><text x=\"181\" y=\"212\" text-anchor=\"middle\" font-size=\"11\">Trial relative to switch</text><text transform=\"translate(12 105) rotate(-90)\" text-anchor=\"middle\">Accuracy</text><text x=\"104\" y=\"230\" fill=\"#38ad86\">Faster recovery</text><text x=\"219\" y=\"230\" fill=\"#819ffc\">Slower recovery</text></g></svg>";body.append(figure);
  add('small','Illustrative reversal curves; dashed lines are linear fits over trials 0–5, not experimental results.');
  add('p','Each recording contributes one slope, irrespective of how many eligible reversals it contains.');
 }
 if(m==='Meal_init_rmst_90_min'){
  const figure=document.createElement('div');
  figure.innerHTML='<svg viewBox="0 0 340 195" role="img" aria-label="Illustrative Kaplan–Meier step curve. The shaded area between 1 and 90 minutes is the restricted mean waiting time." style="width:100%;max-width:420px;height:auto;display:block;margin:auto;color:inherit"><path d="M50 24 H86 V43 H130 V69 H174 V92 H218 V112 H262 V128 H318 V148 H50 Z" fill="#9470de" opacity=".24"/><path d="M50 24 V148 H318" stroke="currentColor" opacity=".65" fill="none"/><path d="M50 24 H86 V43 H130 V69 H174 V92 H218 V112 H262 V128 H318" stroke="#9470de" stroke-width="2.5" fill="none"/><path d="M318 24 V148" stroke="currentColor" stroke-dasharray="4 4" opacity=".5"/><g fill="currentColor" font-size="10"><text x="43" y="28" text-anchor="end">100%</text><text x="43" y="90" text-anchor="end">50%</text><text x="43" y="152" text-anchor="end">0%</text><text x="50" y="163" text-anchor="middle">1</text><text x="137.3" y="163" text-anchor="middle">30</text><text x="227.7" y="163" text-anchor="middle">60</text><text x="318" y="163" text-anchor="middle">90</text><text x="184" y="183" text-anchor="middle" font-size="11">Minutes since meal ended</text><text transform="translate(12 86) rotate(-90)" text-anchor="middle">No next meal yet (%)</text><text x="145" y="120" text-anchor="middle" font-weight="600">Shaded area = metric</text></g></svg>';
  body.append(figure);
  add('small','Illustrative curve, not experimental data.');
  add('p','Lower values: earlier return to meals. Higher values: longer post-meal pauses.');
  add('p','Calculation: area under the Kaplan–Meier meal-free probability curve from 1 to 90 minutes. At least five initial post-meal intervals are required, with observed support through 90 minutes or survival reaching zero. Incomplete follow-up is right-censored. This is not a direct measure of physiological satiety.');
 }
 if(context==='circHour'&&m==='Numberofblocks')add('p','A completed run counts once, in the hour when the device logs its reset, even if the run began in an earlier hour.');
 if((context==='circHour'||context==='circPhase')&&circMedianMetrics.has(m))add('p','For each recording, the median is calculated from all eligible measurements in that hour or phase, not from averages of medians.');
 if(context==='circHour')add('p',circCountMetrics.has(m)?'Here, counts are divided by observed time in each clock-hour bin.':'Here, values are calculated within each clock-hour bin.');
 if(context==='circPhase')add('p',circCountMetrics.has(m)?'Here, the observed hourly rate is scaled to a 12-hour light or dark phase.':'Here, values are combined within each light or dark phase.');
 if(context==='daily'&&m==='Recording_hours')add('p','Each day is a 6 pm–6 pm window; partial days can be shorter than 24 hours.');
 if(entry&&['PeakAccuracy','Reversal_recovery_slope','Win-stay','Lose-shift','Demand_alpha_FR','Demand_beta_FR'].includes(m)){const details=document.createElement('details');add('summary','Calculation',details);add('p',entry[1],details);body.append(details)}
 openPlotMetricDialog(d);
}
const axisHelpText={
 'Meals (%)':'Percentage of qualifying meals in each meal-size category, averaged across recordings.',
 'Median subsequent interval (min)':'Median time from the end of a qualifying meal to the onset of the next qualifying meal, in minutes, within each meal-size category.',
 'Mean cumulative pellets':'Mean cumulative number of recorded pellet deliveries over elapsed recording time.',
 'Normalized consumption (%)':'Pellet consumption at each food price, expressed relative to consumption at the lowest observed price (100%).',
 'Right-choice probability':'Observed fraction of right-port choices or model-predicted probability of a right-port choice in each trial bin.',
 'Pellets':'Number of recorded pellet deliveries or cumulative pellet count, as plotted.',
 'Pellets / block':'Recorded pellet count within a block.',
 'Motor turns':'Number of motor turns recorded during pellet dispensing; unusually high values may indicate a jam.',
 'Poke counters':'Recorded cumulative left or right poke counter values.',
 'Trial':'Sequential choice number in the recording.',
 'Accuracy':'Fraction of choices at the higher-probability or active port; 0.5 is chance for a two-port task.'
};
function axisHelpKey(label){
 const s=String(label||'').replace(/<br\s*\/?>/gi,' ').replace(/<[^>]*>/g,'').trim();
 if(axisHelpText[s])return s;
 const keys=metricDefinitionRows.map(r=>r[0]);
 return keys.find(k=>k===s||axisLabel(k)===s)||s;
}
function bindPlotMetricHelp(el,m,xMetric='',context=''){
 const attach=()=>{for(const [axis,explicit] of [['y',m],['x',xMetric]]){const labels=el.querySelectorAll(axis==='y'?'text.ytitle, text[class^="y"][class$="title"]':'text.xtitle');for(const label of labels){const key=(label.classList.contains(axis+'title')&&explicit)|| (axis==='y'?axisHelpKey(Array.from(label.childNodes).filter(n=>n.nodeName.toLowerCase()!=='title').map(n=>n.textContent).join(' ')):'');if(!key)continue;label.classList.add('metric-help-axis');label.setAttribute('tabindex','0');label.setAttribute('role','button');label.setAttribute('aria-label','Explain '+axisLabel(key));label.setAttribute('aria-haspopup','dialog');label.style.pointerEvents='all';let t=label.querySelector('title');if(!t){t=document.createElementNS('http://www.w3.org/2000/svg','title');label.append(t)}t.textContent='Click for metric definition';label.onclick=e=>{e.stopPropagation();showPlotMetricHelp(key,context)};label.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showPlotMetricHelp(key,context)}}}}};
 attach();if(typeof el.on==='function'){if(el._metricHelpHandler&&typeof el.removeListener==='function')el.removeListener('plotly_afterplot',el._metricHelpHandler);el._metricHelpHandler=attach;el.on('plotly_afterplot',attach)}
}

// Text-only help badges retain desktop tooltips and open on tap or keyboard.
function openInlineHelp(el){
 const message=el.getAttribute('title')||el.getAttribute('aria-label');if(!message)return;
 const dialog=$('inlineHelpDialog');$('inlineHelpBody').textContent=message;openPlotMetricDialog(dialog);
}
document.addEventListener('click',e=>{const el=e.target.closest('.meal-warning-help');if(el){e.preventDefault();e.stopPropagation();openInlineHelp(el)}});
document.addEventListener('keydown',e=>{const el=e.target.closest('.meal-warning-help');if(el&&['Enter',' '].includes(e.key)){e.preventDefault();openInlineHelp(el)}});

function countLabel(n,singular,plural=singular+'s'){return n+' '+(n===1?singular:plural)}
