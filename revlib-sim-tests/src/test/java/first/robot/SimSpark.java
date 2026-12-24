package first.robot;

import static org.wpilib.units.Units.Ohms;
import static org.wpilib.units.Units.RPM;
import static org.wpilib.units.Units.Rotations;
import static org.wpilib.units.Units.Seconds;
import static org.wpilib.units.Units.Volts;

import com.revrobotics.PersistMode;
import com.revrobotics.ResetMode;
import com.revrobotics.sim.REVSim;
import com.revrobotics.sim.SparkMaxSim;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.config.SparkMaxConfig;
import java.util.ArrayList;
import java.util.List;
import org.wpilib.hardware.bus.CANPort;
import org.wpilib.math.system.DCMotor;

/**
 * A simulated SPARK MAX with a NEO, configured and enabled, for the tests. The test classes use
 * REVLib's {@code REVSimExtension}, which pauses WPILib's clock, so {@link #hold} steps it.
 */
final class SimSpark {
  static final double VBUS = 12;
  static final double DT = 0.02;
  static final DCMotor NEO = DCMotor.getNeo(1);

  private static final List<SparkMax> open = new ArrayList<>();

  final SparkMax spark;
  final SparkMaxSim sim;

  SimSpark(int canId, SparkMaxConfig config) {
    // A 12 V battery with no sag, so the expected voltages are exact.
    REVSim.battery().setNominalVoltage(Volts.of(VBUS));
    REVSim.battery().setResistance(Ohms.of(0));
    spark = new SparkMax(CANPort.CAN_S0, canId, MotorType.kBrushless);
    open.add(spark);
    spark.configure(config, ResetMode.kResetSafeParameters, PersistMode.kNoPersistParameters);
    sim = new SparkMaxSim(spark, NEO);
    // In a test there is no Driver Station, so the simulated SPARK would stay disabled.
    sim.enable();
  }

  /** Closes every SPARK the test opened. Call it from the test's @AfterEach. */
  static void closeAll() {
    open.forEach(SparkMax::close);
    open.clear();
  }

  /** A config with P, I and D at 0, so only the gain under test makes an output. */
  static SparkMaxConfig noPid() {
    SparkMaxConfig config = new SparkMaxConfig();
    config.closedLoop.pid(0, 0, 0);
    return config;
  }

  /**
   * Hold the motor at a speed for some 20 ms steps, letting its position move with that speed, and
   * return the voltage the SPARK applied at the end.
   */
  double heldVolts(double rpm, int steps) {
    for (int i = 0; i < steps; i++) {
      sim.iterate(RPM.of(rpm));
      REVSim.step(Seconds.of(DT));
    }
    return sim.iterate(RPM.of(rpm)).in(Volts);
  }

  /** Hold the motor still at a position for some 20 ms steps, and return the voltage it applied. */
  double heldVoltsAt(double rotations, int steps) {
    for (int i = 0; i < steps; i++) {
      sim.iterate(RPM.of(0), Rotations.of(rotations));
      REVSim.step(Seconds.of(DT));
    }
    return sim.iterate(RPM.of(0), Rotations.of(rotations)).in(Volts);
  }
}
