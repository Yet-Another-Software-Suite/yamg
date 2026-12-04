import { changedLines } from "@/lib/line-diff"

describe("changedLines", () => {
  it("finds nothing when the code is the same", () => {
    expect(changedLines(["a", "b", "c"], ["a", "b", "c"])).toEqual([])
  })

  it("finds a changed line", () => {
    expect(changedLines(["a", "gearing(10)", "c"], ["a", "gearing(12)", "c"])).toEqual([1])
  })

  it("finds added lines, and ignores removed ones", () => {
    expect(changedLines(["a", "b", "c"], ["a", "x", "y", "c"])).toEqual([1, 2])
    expect(changedLines(["a", "b", "c"], ["a", "c"])).toEqual([])
  })

  it("marks every line of new code as changed", () => {
    expect(changedLines([], ["a", "b"])).toEqual([0, 1])
  })
})
