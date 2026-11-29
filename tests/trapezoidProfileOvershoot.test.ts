import { TrapezoidProfile } from "@/lib/simulation/trapezoid-profile";

describe("TrapezoidProfile overshoot braking", () => {
  it("brakes smoothly forward instead of teleporting backward when stopping distance exceeds goal", () => {
    const profile = new TrapezoidProfile(3.0, 1.0);
    const next = profile.calculate(0.02, { position: 0.9, velocity: 2.0 }, { position: 1.0, velocity: 0.0 });
    expect(next.position).toBeGreaterThan(0.9);
    expect(next.velocity).toBeCloseTo(1.98, 6);
  });

  it("holds position safely when maxVelocity or maxAcceleration is non-positive", () => {
    const zeroProfile = new TrapezoidProfile(0, 0);
    const next = zeroProfile.calculate(0.02, { position: 0.5, velocity: 1.0 }, { position: 1.0, velocity: 0.0 });
    expect(next).toEqual({ position: 0.5, velocity: 0 });
  });
});
