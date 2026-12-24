package first.robot;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.revrobotics.sim.REVSimExtension;
import com.revrobotics.spark.SparkLowLevel.ControlType;
import com.revrobotics.spark.config.SparkMaxConfig;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/**
 * kCos "is multiplied by the cosine of the absolute position of the mechanism", and kCosRatio turns
 * the encoder's position into that. With kCos 1 V and kCosRatio 1 (position in rotations), the output
 * should be cos(position) volts wherever the setpoint is.
 *
 * <p>REVLib 2027.0.0-alpha-7 and alpha-8 gave cos(setpoint, read as degrees) and ignored the position.
 * 2027.0.0-beta-1 follows the position, but reads position x kCosRatio as degrees, so the cases away
 * from 0 rotations fail: at a quarter turn it gives cos(0.25 degrees), nearly 1, not cos(90 degrees).
 * {@link #kCosRatioInDegreesFollowsThePosition} shows the workaround, a kCosRatio of 360.
 *
 * <p>The setpoints are never equal to the position: with the error exactly 0, beta-1 applies no
 * feedforward at all, kG included.
 */
@ExtendWith(REVSimExtension.class)
class KCosTest {
  @AfterEach
  void closeSparks() {
    SimSpark.closeAll();
  }

  /** Each case needs its own CAN ID (1 to 62), since they share a JVM. */
  private static final AtomicInteger canId = new AtomicInteger(1);

  private static double volts(double kCosRatio, double position, double setpoint) {
    SparkMaxConfig config = SimSpark.noPid();
    config.closedLoop.feedForward.kCos(1.0).kCosRatio(kCosRatio);
    SimSpark spark = new SimSpark(canId.getAndIncrement(), config);
    spark.spark.getClosedLoopController().setSetpoint(setpoint, ControlType.kPosition);
    return spark.heldVoltsAt(position, 50);
  }

  @ParameterizedTest(name = "motor at {0} rot, setpoint {1}")
  @CsvSource({
    "0, 0.25",
    "0, 90",
    "0.125, 1",
    "0.25, 0.5",
    "0.25, 90",
    "0.5, 0.25",
    "0.5, 180",
  })
  void followsThePosition(double position, double setpoint) {
    double volts = volts(1.0, position, setpoint);
    double expected = Math.cos(2 * Math.PI * position);
    System.out.printf("at %.3f rot, setpoint %.2f: %.4f V, cos(position) %.4f, cos(position in degrees) %.4f%n",
        position, setpoint, volts, expected, Math.cos(Math.toRadians(position)));
    assertEquals(expected, volts, 0.01, "kCos should follow cos(position)");
  }

  @ParameterizedTest(name = "motor at {0} rot, kCosRatio 360")
  @CsvSource({"0", "0.125", "0.25", "0.5", "0.75"})
  void kCosRatioInDegreesFollowsThePosition(double position) {
    double volts = volts(360.0, position, position + 1);
    assertEquals(Math.cos(2 * Math.PI * position), volts, 0.01, "kCosRatio 360 turns rotations into degrees");
  }
}
