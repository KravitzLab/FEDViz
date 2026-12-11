# Meals

[Guide home](README.md)

This tab shows how pellets are organized into meals rather than just how many are delivered.

## Set your meal definition

- **Minutes between meals:** how long a pause must be to separate meals.
- **Minimum pellets per meal:** how many pellets a group of events needs to count as a meal.

![Example meal grouping](figures/meals.svg)

With a one-minute gap and two-pellet minimum, three pellets close together make one meal. An isolated pellet does not qualify. Try changing the sliders and watch the plots update.

## Read the plots

- **Inter-pellet interval:** time between successive eligible pellets.
- **Meal count, size and outside-meal percentage:** how often mice eat, how much they obtain per meal, and how many pellets fall outside the meal definition.
- **Meal microstructure:** meal-size distribution and timing within meals.
- **Satiety analysis:** typical waiting time after meals of different sizes. A positive satiety index means larger meals tend to be followed by longer pauses; it does not directly measure fullness.

Use the same meal definition across groups. Files missing timestamp seconds cannot be used for meal analysis; try replacing them with original raw CSVs.

For a closer look at waiting for the next meal, see [Meal initiation](meal-initiation.md).
