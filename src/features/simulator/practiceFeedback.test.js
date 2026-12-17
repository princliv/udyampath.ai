import { describe, expect, test } from "vitest";
import { practiceFeedback } from "./practiceFeedback";

describe("practiceFeedback", () => {
  test("no more canned praise: an empty answer gets no ticks", () => {
    const result = practiceFeedback("Behavioral Interview", "");
    expect(result.met).toBe(0);
    expect(result.tooShort).toBe(true);
    expect(result.summary).not.toMatch(/great job/i);
  });

  test("a STAR answer ticks the behavioural checklist", () => {
    const answer = `During my final-year project our team of four was two weeks behind. I listed every open task, I split them by
      skill and I set up a daily 10-minute stand-up. I also took over the testing myself. As a result we shipped on time and our
      guide said it was the most organised project in the batch. I learned that a short plan shared early saves a lot of stress
      later, and I now do this for every group project I join, even small ones with only two people involved in total work here.`;
    const result = practiceFeedback("Behavioral Interview", answer);
    expect(result.met).toBe(4);
    expect(result.summary).toMatch(/covers everything/);
  });

  test("code with a return, an edge case and complexity ticks all technical checks", () => {
    const code = "function maxOf(nums) { if (nums.length === 0) return null; let best = nums[0]; for (const n of nums) if (n > best) best = n; return best; } // O(n) time";
    expect(practiceFeedback("Technical Screening", code).met).toBe(4);
    expect(practiceFeedback("Technical Screening", "I would loop over it").met).toBe(0);
  });

  test("system design rewards components, scaling, failure and numbers", () => {
    const design = "An API service in front of a Postgres database with a Redis cache. A load balancer spreads traffic over replicas. Retries and backups handle failure. Assume 2 million users and 500 requests per second at peak.";
    expect(practiceFeedback("System Design", design).met).toBe(4);
  });

  test("an unknown round returns an empty checklist", () => {
    expect(practiceFeedback("Other", "text").total).toBe(0);
  });
});
