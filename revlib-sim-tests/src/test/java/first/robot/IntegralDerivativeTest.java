package first.robot;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.revrobotics.sim.REVSimExtension;
import com.revrobotics.spark.SparkLowLevel.ControlType;
import com.revrobotics.spark.config.SparkMaxConfig;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * kI and kD on their own. A real SPARK runs its loop every millisecond and applies them per loop. In
 * REVLib 2027.0.0-alpha-7 and alpha-8 the simulated SPARK applied them per second instead; since
 * 2027.0.0-beta-1 it runs the SPARK's own firmware and applies them per 1 ms loop, like the real one.
 * These check that, so code that scales kI and kD for the real SPARK works in simulation too.
 */
@ExtendWith(REVSimExtension.class)
class IntegralDerivativeTest {
  @AfterEach
  void closeSparks() {
    SimSpark.closeAll();
  }

  @Test
  void integralIsPerLoop() {
    SparkMaxConfig config = new SparkMaxConfig();
    config.closedLoop.pid(0, 1e-6, 0).iZone(0).iMaxAccum(1);
    SimSpark spark = new SimSpark(21, config);
    // A fixed 100 RPM error: setpoint 100 RPM, motor held still.
    spark.spark.getClosedLoopController().setSetpoint(100, ControlType.kVelocity);
    double dutyCycle = spark.heldVolts(0, 50) / SimSpark.VBUS;
    // 1 s of a 100 RPM error. Per 1 ms loop: 1e-6 * 100 * 1000 loops = 0.1. Per second it would be 1e-4.
    System.out.printf("kI: %.6f duty cycle%n", dutyCycle);
    assertEquals(0.1, dutyCycle, 0.005, "kI accumulated per 1 ms loop");
  }

  @Test
  void derivativeIsPerLoop() {
    SparkMaxConfig config = new SparkMaxConfig();
    config.closedLoop.pid(0, 0, 0.01);
    SimSpark spark = new SimSpark(22, config);
    spark.spark.getClosedLoopController().setSetpoint(0, ControlType.kPosition);
    // 60 RPM moves the position 1 rotation per second, so the error falls 1 rotation per second.
    double dutyCycle = spark.heldVolts(60, 50) / SimSpark.VBUS;
    // Per 1 ms loop: 0.01 * -0.001 rotations = -1e-5. Per second it would be -0.01.
    System.out.printf("kD: %.9f duty cycle%n", dutyCycle);
    assertEquals(-1e-5, dutyCycle, 0.5e-6, "kD on the error's change per 1 ms loop");
  }
}
