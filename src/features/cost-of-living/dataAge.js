/** "as of 2025" or "updated 17 Dec 2026", whichever the city record can honestly support. */
export function dataAge(city) {
  if (city?.updatedAt) {
    return `updated ${new Date(city.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`;
  }
  return city?.asOf ? `as of ${city.asOf}` : "date unknown";
}
