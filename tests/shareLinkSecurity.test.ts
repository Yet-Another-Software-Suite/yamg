import { mergeOntoDefaults } from "@/lib/share-link";

describe("share-link prototype pollution protection", () => {
  it("ignores __proto__, constructor, prototype, and unknown keys", () => {
    const defaults = { subsystemName: "Arm", pid: { kP: 1 } };
    const malicious = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"prototype":{"x":1}},"extra":42,"subsystemName":"Elevator"}');
    const merged = mergeOntoDefaults(malicious, defaults) as Record<string, unknown>;
    expect(merged.subsystemName).toBe("Elevator");
    expect(merged.extra).toBeUndefined();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
