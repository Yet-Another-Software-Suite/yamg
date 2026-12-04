import { DEFAULT_VALUES } from "@/components/useCodeGeneratorForm"
import { DEFAULT_GEAR_RATIO, DEFAULT_PID, pidForMechanism } from "@/lib/default-gains"

describe("default gains", () => {
  it("starts every mechanism with no gains, so it has to be tuned", () => {
    expect(DEFAULT_VALUES.mechanismType).toBe("Elevator")
    expect(DEFAULT_VALUES.pidValues).toEqual({ kP: 0, kI: 0, kD: 0 })
    expect(DEFAULT_VALUES.feedforward).toEqual({ kS: 0, kV: 0, kA: 0, kG: 0 })
    for (const pid of Object.values(DEFAULT_PID)) expect(pid).toEqual({ kP: 0, kI: 0, kD: 0 })
  })

  it("follows the mechanism type while the gains are untouched", () => {
    expect(pidForMechanism(DEFAULT_PID.Elevator, "Elevator", "Flywheel")).toEqual(DEFAULT_PID.Flywheel)
    expect(pidForMechanism(DEFAULT_PID.Flywheel, "Flywheel", "Arm")).toEqual(DEFAULT_PID.Arm)
  })

  it("keeps gains that were edited", () => {
    const edited = { kP: 12, kI: 0, kD: 0.5 }
    expect(pidForMechanism(edited, "Elevator", "Arm")).toBe(edited)
  })

  it("starts every mechanism with a 1:1 gear ratio", () => {
    expect(DEFAULT_GEAR_RATIO).toBe(1)
    expect(DEFAULT_VALUES.gearRatio).toBe(1)
  })
})
