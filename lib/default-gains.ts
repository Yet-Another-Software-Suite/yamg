import type { FormValues } from "./types";

type PidValues = FormValues["pidValues"];

/**
 * The PID gains each mechanism starts with: none. As in WPILib's documentation simulations, a new
 * mechanism doesn't reach its target until it's tuned, so teams learn to tune it: the feedforward
 * first (kG to hold it, then kV and kA to follow the profile), then the feedback to correct what's
 * left. An elevator's gains are in volts per meter, an arm's, pivot's and turret's in volts per
 * rotation, and a flywheel's in volts per rotation per second.
 */
export const DEFAULT_PID: Record<FormValues["mechanismType"], PidValues> = {
  Elevator: { kP: 0, kI: 0, kD: 0 },
  Arm: { kP: 0, kI: 0, kD: 0 },
  Pivot: { kP: 0, kI: 0, kD: 0 },
  Turret: { kP: 0, kI: 0, kD: 0 },
  Flywheel: { kP: 0, kI: 0, kD: 0 },
};

/** The gear ratio every mechanism starts with: 1:1, until it is set to the real gearing. */
export const DEFAULT_GEAR_RATIO = 1;

/**
 * The gains to use after the mechanism type changes from `from` to `to`: that mechanism's defaults
 * while the gains are still the old mechanism's defaults, or the gains as they are once edited.
 */
export function pidForMechanism(pid: PidValues, from: FormValues["mechanismType"], to: FormValues["mechanismType"]): PidValues {
  const old = DEFAULT_PID[from];
  const untouched = old !== undefined && pid.kP === old.kP && pid.kI === old.kI && pid.kD === old.kD;
  return untouched ? { ...DEFAULT_PID[to] } : pid;
}
