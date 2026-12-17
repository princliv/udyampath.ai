import { describe, expect, test } from "vitest";
import { inSection, SECTION_PREFIXES } from "./navSections";

const sectionsOf = (path) => Object.keys(SECTION_PREFIXES).filter((section) => inSection(path, section));

describe("navSections", () => {
  test("inner pages map to exactly one section", () => {
    expect(sectionsOf("/specializations/data-science/plan")).toEqual(["courses"]);
    expect(sectionsOf("/courses/amazon-java/learn/l2")).toEqual(["courses"]);
    expect(sectionsOf("/cost-of-living/indore")).toEqual(["jobs"]);
    expect(sectionsOf("/job-simulator")).toEqual(["simulator"]);
    expect(sectionsOf("/verify/badge/abc")).toEqual(["simulator"]);
    expect(sectionsOf("/verify/certificate/abc")).toEqual(["courses"]);
    expect(sectionsOf("/pyqs")).toEqual(["notes"]);
    expect(sectionsOf("/techInterview")).toEqual(["tools"]);
  });

  test("home covers / and /homepage; profile belongs to none", () => {
    expect(sectionsOf("/")).toEqual(["home"]);
    expect(sectionsOf("/homepage")).toEqual(["home"]);
    expect(sectionsOf("/profile")).toEqual([]);
  });
});
