import { describe, it, expect } from "vitest";
import { initialVisibleCategories, otherCategory } from "@/features/booking/category";

describe("booking category context", () => {
  it("entering from Hair shows Hair only", () => {
    expect(initialVisibleCategories("hair")).toEqual(["hair"]);
  });
  it("entering from Makeup shows Makeup only", () => {
    expect(initialVisibleCategories("makeup")).toEqual(["makeup"]);
  });
  it("preselected service implies its category", () => {
    expect(initialVisibleCategories(undefined, "hair")).toEqual(["hair"]);
    expect(initialVisibleCategories(undefined, "makeup")).toEqual(["makeup"]);
  });
  it("generic entry shows both for combined booking", () => {
    expect(initialVisibleCategories()).toEqual(["hair", "makeup"]);
    expect(initialVisibleCategories("bogus")).toEqual(["hair", "makeup"]);
  });
  it("otherCategory flips", () => {
    expect(otherCategory("hair")).toBe("makeup");
    expect(otherCategory("makeup")).toBe("hair");
  });
});
