// Which top-level section a path belongs to, shared by the header and the mobile dock so the right
// tab stays highlighted on inner pages (DESIGN_PRINCIPLES §1.2 "always show where you are").
// Prefixes never collide across sections (e.g. "/job-simulator" doesn't start with "/jobs"), so startsWith is enough.

export const SECTION_PREFIXES = {
  courses: ["/explore", "/courses", "/coursepage", "/coursedetail", "/specialization", "/learn", "/module", "/test", "/verify/certificate"],
  jobs: ["/jobs", "/jobpage", "/jobDetails", "/intern-apply", "/cost-of-living", "/base", "/basedetails"],
  tools: ["/toolspage", "/techInterview", "/hrInterview", "/groupdiscussion", "/placementpapers", "/placeTest", "/communication", "/adaptability", "/timemanage", "/Pdetails", "/projectModal", "/resume-check", "/interview-checklist"],
  notes: ["/notespage", "/notes", "/flashcards", "/pyqs", "/books"],
  simulator: ["/simulator", "/job-simulator", "/verify/badge"],
  home: ["/homepage"],
};

export function inSection(pathname, section) {
  if (section === "home" && pathname === "/") return true;
  return (SECTION_PREFIXES[section] || []).some((prefix) => pathname.startsWith(prefix));
}
