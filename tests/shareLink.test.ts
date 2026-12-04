import { DEFAULT_VALUES, SHARE_LINK_DEFAULTS, formSchema } from "@/components/useCodeGeneratorForm";
import { decodeForm, diffFromDefaults, encodeForm, mergeOntoDefaults, shareParam } from "@/lib/share-link";

describe("share links", () => {
  const changed = {
    ...DEFAULT_VALUES,
    subsystemName: "ArmMechanism",
    mechanismType: "Arm" as const,
    commandsVersion: "v3" as const,
    motorControllerType: "TalonFX" as const,
    motorType: "Krakenx60" as const,
    pidValues: { kP: 12.5, kI: 0, kD: 0.2 },
    armParams: { ...DEFAULT_VALUES.armParams, length: 0.6, hardLimitMax: 110 },
  };

  it("loads the same form it was made from", async () => {
    const encoded = await encodeForm(changed, DEFAULT_VALUES);
    const loaded = await decodeForm(encoded, DEFAULT_VALUES);
    expect(loaded).toEqual(changed);
    expect(formSchema.safeParse(loaded).success).toBe(true);
  });

  it("keeps only what differs from the defaults", () => {
    expect(diffFromDefaults(DEFAULT_VALUES, DEFAULT_VALUES)).toBeUndefined();
    expect(diffFromDefaults(changed, DEFAULT_VALUES)).toEqual({
      subsystemName: "ArmMechanism",
      mechanismType: "Arm",
      commandsVersion: "v3",
      motorControllerType: "TalonFX",
      motorType: "Krakenx60",
      pidValues: { kP: 12.5, kD: 0.2 },
      armParams: { length: 0.6, hardLimitMax: 110 },
    });
    expect(mergeOntoDefaults({}, DEFAULT_VALUES)).toEqual(DEFAULT_VALUES);
  });

  it("is short and safe in a URL", async () => {
    const encoded = await encodeForm(changed, DEFAULT_VALUES);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    // Eight changed fields: 212 characters of JSON become about 210 of link.
    expect(encoded.length).toBeLessThan(220);
    expect(await decodeForm(await encodeForm(DEFAULT_VALUES, DEFAULT_VALUES), DEFAULT_VALUES)).toEqual(DEFAULT_VALUES);
  });

  it("keeps old vendor links as vendor, now that the form starts on YAMS", async () => {
    expect(DEFAULT_VALUES.outputType).toBe("yams");
    // A link made before YAMS was the default left out outputType for vendor code.
    const vendor = { ...changed, outputType: "vendor" as const };
    const oldLink = await encodeForm(vendor, SHARE_LINK_DEFAULTS);
    expect(await decodeForm(oldLink, SHARE_LINK_DEFAULTS)).toEqual(vendor);
    // A YAMS form's link names YAMS, so it loads as YAMS.
    const yams = { ...changed, outputType: "yams" as const };
    expect(await decodeForm(await encodeForm(yams, SHARE_LINK_DEFAULTS), SHARE_LINK_DEFAULTS)).toEqual(yams);
  });

  it("keeps old links' gear ratio of 15, now that the form starts at 1:1", async () => {
    expect(DEFAULT_VALUES.gearRatio).toBe(1);
    // A link made when the form started at 15 left out a gear ratio of 15.
    const old = { ...DEFAULT_VALUES, outputType: "vendor" as const, gearRatio: 15 };
    expect(await decodeForm(await encodeForm(old, SHARE_LINK_DEFAULTS), SHARE_LINK_DEFAULTS)).toEqual(old);
    // A 1:1 form's link names its gear ratio, so it loads as 1:1.
    expect(await decodeForm(await encodeForm(DEFAULT_VALUES, SHARE_LINK_DEFAULTS), SHARE_LINK_DEFAULTS)).toEqual(DEFAULT_VALUES);
  });

  it("reads the form from the URL hash", () => {
    expect(shareParam("#config=abc_-1")).toBe("abc_-1");
    expect(shareParam("")).toBeUndefined();
    expect(shareParam("#other=1")).toBeUndefined();
  });

  it("refuses text that is not a share link", async () => {
    await expect(decodeForm("not-a-link", DEFAULT_VALUES)).rejects.toThrow();
  });
});
