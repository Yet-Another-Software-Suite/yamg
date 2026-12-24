package first.robot;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.wpilib.units.Units.RPM;
import static org.wpilib.units.Units.Radians;
import static org.wpilib.units.Units.RadiansPerSecond;
import static org.wpilib.units.Units.Rotations;
import static org.wpilib.units.Units.Seconds;
import static org.wpilib.units.Units.Volts;

import com.revrobotics.sim.REVSim;
import com.revrobotics.sim.REVSimExtension;
import com.revrobotics.spark.SparkLowLevel.ControlType;
import com.revrobotics.spark.config.SparkMaxConfig;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.wpilib.math.system.Models;
import org.wpilib.simulation.DCMotorSim;
import org.wpilib.units.measure.Voltage;

/**
 * A NEO with a light load, driven by the simulated SPARK through DCMotorSim. MAXMotion position
 * should reach its cruise velocity in cruise / acceleration seconds and stop at the goal. It
 * doesn't, in REVLib 2027.0.0-alpha-7 to beta-1: maxMotionFollowsItsProfile fails. In beta-1 the motor
 * follows the SPARK's MAXMotion setpoint closely, but the setpoint itself speeds up at a few hundred
 * RPM/s rather than 6000, and runs past the goal. Plain velocity control with the same kV is the
 * control case, and passes.
 */
@ExtendWith(REVSimExtension.class)
class MaxMotionProfileTest {
  @AfterEach
  void closeSparks() {
    SimSpark.closeAll();
  }

  private static final double CRUISE_RPM = 3000;
  private static final double ACCELERATION_RPM_PER_S = 6000;
  private static final double GOAL_ROTATIONS = 100;

  /** The motor's physics, kept between runs so the motor carries on from where it was. */
  private final DCMotorSim physics =
      new DCMotorSim(Models.angularPositionFromPhysicalConstants(SimSpark.NEO, 0.0005, 1), SimSpark.NEO);

  /** The voltage the SPARK applied on the latest step. */
  private Voltage volts = Volts.of(0);

  /** Run the motor for some time, returning {position in rotations, velocity in RPM}. */
  private double[] run(SimSpark spark, double seconds) {
    for (int i = 0; i < Math.round(seconds / SimSpark.DT); i++) {
      physics.setInputVoltage(volts.in(Volts));
      physics.update(SimSpark.DT);
      volts = spark.sim.iterate(
          RadiansPerSecond.of(physics.getAngularVelocity()), Radians.of(physics.getAngularPosition()));
      REVSim.step(Seconds.of(SimSpark.DT));
    }
    return new double[] {
      Radians.of(physics.getAngularPosition()).in(Rotations), RadiansPerSecond.of(physics.getAngularVelocity()).in(RPM)
    };
  }

  /** kP in duty cycle per rotation for position, or per RPM for velocity, as in issue #425. */
  private static final double KP = 0.0002;

  private static SparkMaxConfig config() {
    SparkMaxConfig config = new SparkMaxConfig();
    config.closedLoop.pid(KP, 0, 0);
    // A NEO's kV: 473 RPM per volt.
    config.closedLoop.feedForward.kV(1.0 / 473);
    config.closedLoop.maxMotion.cruiseVelocity(CRUISE_RPM).maxAcceleration(ACCELERATION_RPM_PER_S);
    return config;
  }

  @Test
  void velocityControlReachesItsSetpoint() {
    SimSpark spark = new SimSpark(31, config());
    spark.spark.getClosedLoopController().setSetpoint(CRUISE_RPM, ControlType.kVelocity);
    double[] state = run(spark, 1.0);
    System.out.printf("Velocity control after 1 s: %.0f RPM%n", state[1]);
    assertEquals(CRUISE_RPM, state[1], 100, "plain velocity control with kV should hold 3000 RPM");
  }

  @Test
  void maxMotionFollowsItsProfile() {
    SimSpark spark = new SimSpark(32, config());
    spark.spark.getClosedLoopController().setSetpoint(GOAL_ROTATIONS, ControlType.kMAXMotionPositionControl);
    // 0.5 s to reach 3000 RPM, then cruise; the profile ends at the goal at about 2.5 s.
    double[] cruising = run(spark, 1.0);
    double[] settled = run(spark, 4.0);
    System.out.printf("MAXMotion after 1 s: %.1f rot, %.0f RPM; after 5 s: %.1f rot, %.0f RPM%n",
        cruising[0], cruising[1], settled[0], settled[1]);
    assertTrue(cruising[1] > CRUISE_RPM * 0.9,
        "after 1 s MAXMotion should be cruising near 3000 RPM, but was at " + Math.round(cruising[1]) + " RPM");
    assertEquals(GOAL_ROTATIONS, settled[0], 2, "after 5 s MAXMotion should have stopped at the goal");
    assertEquals(0, settled[1], 100, "after 5 s MAXMotion should have stopped");
  }
}
