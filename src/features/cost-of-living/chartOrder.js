// Stacking order for expense charts. Colours are fixed per category (DESIGN_PRINCIPLES §2.6);
// the ORDER is chosen so neighbours stay distinguishable for colour-blind readers.
// Validated with the dataviz palette checker (DECISIONS D28): the default order put Misc (pink)
// next to Utilities (green), ΔE 4.9 under deuteranopia. This order's worst neighbour pair is ΔE 7.2,
// which is acceptable because every chart also has gaps, a valued legend and a table.
export const CHART_ORDER = ["rent", "food", "misc", "transport", "utilities", "other"];

export const CATEGORY_LABEL = {
  rent: "Rent",
  food: "Food",
  transport: "Transport",
  utilities: "Utilities",
  misc: "Misc",
  other: "Other",
};
