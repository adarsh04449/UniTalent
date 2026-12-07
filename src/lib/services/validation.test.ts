import { describe, expect, it } from "vitest";

import {
  centsToUsdInput,
  formatAvailabilityTime,
  formatServicePrice,
  normalizeSkillName,
  parseUsdToCents,
  validateAvailability,
  validateSkillNames,
  validateService,
} from "./validation";

describe("service validation", () => {
  it("converts USD input to whole cents", () => {
    expect(parseUsdToCents("0")).toBe(0);
    expect(parseUsdToCents("25")).toBe(2500);
    expect(parseUsdToCents("25.5")).toBe(2550);
    expect(parseUsdToCents("25.50")).toBe(2550);
    expect(centsToUsdInput(2550)).toBe("25.50");
  });

  it("rejects malformed prices", () => {
    expect(parseUsdToCents("-1")).toBeNull();
    expect(parseUsdToCents("1.999")).toBeNull();
    expect(parseUsdToCents("free")).toBeNull();
    expect(parseUsdToCents("")).toBeNull();
  });

  it("validates and normalizes a service draft", () => {
    expect(
      validateService(
        "  Portrait   photography  ",
        "I create relaxed campus portraits for students.",
        "40",
        "hour",
      ),
    ).toEqual({
      data: {
        title: "Portrait photography",
        description: "I create relaxed campus portraits for students.",
        price: "40",
        priceCents: 4000,
        priceUnit: "hour",
      },
    });
  });

  it("accepts free services without acknowledgement", () => {
    const result = validateService(
      "Free peer tutoring",
      "I offer a free introductory tutoring session.",
      "0",
      "hour",
    );

    expect(result.data?.priceCents).toBe(0);
  });

  it("rejects a pricing unit outside the supported options", () => {
    expect(
      validateService(
        "Portrait photography",
        "I create relaxed campus portraits for students.",
        "40",
        "day",
      ).error,
    ).toMatch(/per hour or per service/);
  });

  it("formats service prices for display", () => {
    expect(formatServicePrice(0, "project")).toBe("Free");
    expect(formatServicePrice(2500, "hour")).toBe("$25/hour");
    expect(formatServicePrice(2550, "project")).toBe("$25.50/service");
  });

  it("accepts optional availability and normalizes selected days", () => {
    expect(validateAvailability([])).toEqual({ slots: [] });
    expect(
      validateAvailability([
        { day: 4, startTime: "13:00:00", endTime: "17:30:00" },
        { day: 0, startTime: "09:00", endTime: "12:00" },
      ]),
    ).toEqual({
      slots: [
        { day: 0, startTime: "09:00", endTime: "12:00" },
        { day: 4, startTime: "13:00", endTime: "17:30" },
      ],
    });
    expect(formatAvailabilityTime("13:05:00")).toBe("1:05 PM");
  });

  it("rejects duplicate or backwards availability", () => {
    expect(
      validateAvailability([
        { day: 1, startTime: "09:00", endTime: "10:00" },
        { day: 1, startTime: "11:00", endTime: "12:00" },
      ]).error,
    ).toMatch(/only once/);
    expect(
      validateAvailability([{ day: 2, startTime: "15:00", endTime: "09:00" }])
        .error,
    ).toMatch(/after its start time/);
  });

  it("normalizes and validates up to five unique skills", () => {
    expect(normalizeSkillName("  Graphic   Design ")).toBe("graphic design");
    expect(validateSkillNames(["Photography", " Graphic   Design "])).toEqual({
      names: ["Photography", "Graphic Design"],
    });
    expect(
      validateSkillNames(["One", "Two", "Three", "Four", "Five", "Six"]).error,
    ).toMatch(/no more than 5/);
    expect(validateSkillNames(["Design", " design "]).error).toMatch(
      /only once/,
    );
  });
  it("rejects service titles outside the allowed length", () => {
    expect(
      validateService(
        "Test",
        "This description is long enough to be valid.",
        "25",
        "hour",
      ).error,
    ).toMatch(/between 5 and 100 characters/i);

    expect(
      validateService(
        "x".repeat(101),
        "This description is long enough to be valid.",
        "25",
        "hour",
      ).error,
    ).toMatch(/between 5 and 100 characters/i);
  });

  it("rejects service descriptions outside the allowed length", () => {
    expect(
      validateService("Tutoring service", "Too short", "25", "hour").error,
    ).toMatch(/between 20 and 2000 characters/i);

    expect(
      validateService("Tutoring service", "x".repeat(2001), "25", "hour").error,
    ).toMatch(/between 20 and 2000 characters/i);
  });

  it("rejects prices that exceed the supported database range", () => {
    expect(parseUsdToCents("21474836.48")).toBeNull();
  });

  it("rejects invalid availability days and times", () => {
    expect(
      validateAvailability([{ day: 7, startTime: "09:00", endTime: "10:00" }])
        .error,
    ).toMatch(/valid day/i);

    expect(
      validateAvailability([{ day: 1, startTime: "25:00", endTime: "26:00" }])
        .error,
    ).toMatch(/end time after its start time/i);
  });

  it("rejects skill names longer than 50 characters", () => {
    expect(validateSkillNames(["x".repeat(51)]).error).toMatch(
      /between 1 and 50 characters/i,
    );
  });
});
