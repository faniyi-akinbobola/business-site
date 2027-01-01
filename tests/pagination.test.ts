import { describe, expect, it } from "vitest";
import { PAGE_SIZE, pageNumbers, paginate } from "@/features/admin/pagination";

const items = Array.from({ length: 25 }, (_, i) => i + 1);

describe("admin pagination", () => {
  it("pages 10 at a time", () => {
    expect(PAGE_SIZE).toBe(10);
    expect(paginate(items, 1).items).toEqual(items.slice(0, 10));
    expect(paginate(items, 3).items).toEqual([21, 22, 23, 24, 25]);
    expect(paginate(items, 3)).toMatchObject({ page: 3, pageCount: 3, total: 25, from: 21, to: 25 });
  });
  it("clamps out-of-range pages", () => {
    expect(paginate(items, 99).page).toBe(3);
    expect(paginate(items, 0).page).toBe(1);
    expect(paginate(items, -4).page).toBe(1);
  });
  it("handles empty lists", () => {
    expect(paginate([], 2)).toMatchObject({ items: [], page: 1, pageCount: 1, total: 0, from: 0, to: 0 });
  });
  it("builds compact page numbers", () => {
    expect(pageNumbers(1, 3)).toEqual([1, 2, 3]);
    expect(pageNumbers(6, 12)).toEqual([1, 2, "…", 5, 6, 7, "…", 11, 12]);
    expect(pageNumbers(12, 12)).toEqual([1, 2, "…", 11, 12]);
  });
});
