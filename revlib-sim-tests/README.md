# REVLib SPARK simulation tests

A small WPILib 2027 robot project for trying REVLib's simulated SPARK MAX closed loop, both by hand
in the simulator and with JUnit tests. It goes with
[wpilibsuite/SystemcoreTesting#425](https://github.com/wpilibsuite/SystemcoreTesting/issues/425).

Built with WPILib / GradleRIO `2027.1-1.0-beta` and REVLib `2027.0.0-beta-1`. (It was first written
for GradleRIO `2027.0.0-alpha-7` and REVLib `2027.0.0-alpha-8`; the tables show both.)

## What it shows

| | alpha-7 and alpha-8 | beta-1 |
| --- | --- | --- |
| kS, kV, kG in the modes REV documents | applied correctly | applied correctly |
| kA in MAXMotion | applied correctly | applied correctly |
| kI and kD | per second, where a real SPARK applies them per 1 ms loop | **fixed**: per 1 ms loop |
| MAXMotion position | accelerates far slower than configured, and doesn't stop at the goal | still: the motor now follows the SPARK's MAXMotion setpoint, but the setpoint speeds up at a few hundred RPM/s, not 6000, and runs past the goal |
| kCos | cos(setpoint, read as degrees), not cos(position) | half fixed: follows the position, but reads position x kCosRatio as **degrees** |
| kV in closed loop slots 1 to 3 | not applied at all | **fixed** |
| kP in closed loop slot 1 | about 8% too much | **fixed** |

Two more things changed in beta-1's simulation that matter when you write tests:

- The simulated SPARK only works on CAN IDs 1 to 62, like a real one. On 63 and up it gives no
  output and reports a 0 V bus.
- With the position error exactly 0, it applies no feedforward at all, not even kG.

Until kCos is fixed, a kCosRatio in degrees works: 360 / gear ratio, not 1 / gear ratio.

## Driving it in the simulator

```
./gradlew simulateJava
```

Plug in a gamepad (or use the keyboard gamepad in the sim GUI) on port 0 and put the robot in
teleop. There are two simulated SPARK MAXs, each with real physics:

- **Slide**: a NEO with a light load (DCMotorSim), on CAN ID 1.
- **Arm**: a NEO through 50:1 driving a 2 kg, 0.5 m arm (SingleJointedArmSim, with gravity), on
  CAN ID 2. 0 degrees is level, and it starts hanging straight down.

| Button | What it does |
| --- | --- |
| A (face down) | Slide to 100 rotations with **MAXMotion** (REV's way) |
| B (face right) | Slide back to 0 with **MAXMotion** |
| X (face left) | Slide to 100 rotations with the **workaround**: a `TrapezoidProfile` on the SystemCore, each step sent with `kPosition`, and kV x velocity as an arbitrary feedforward |
| Y (face up) | Slide back to 0 with the workaround |
| Start | Slide at 3000 RPM with plain **velocity control**, the control case |
| Right bumper | Arm to 45 degrees with **kCos** (REV's way) |
| Left bumper | Arm to 45 degrees with the **workaround**: kCos 0, and kG x cos(angle) as an arbitrary feedforward |
| Back | Stop both |

Both use the same constraints (3000 RPM cruise, 6000 RPM/s), so A and X should look the same. They
don't: X lands on 100 rotations in about 2.5 s, A crawls up to speed and runs well past the goal.
The right bumper holds the arm about 5 degrees high (49.8 rather than 45 in beta-1), because kCos gives nearly the full kG at every
angle.

Everything is published with Telemetry, so it can be graphed in AdvantageScope or Glass:

- `Slide/Position (rot)`, `Slide/Velocity (RPM)` and `Slide/Applied (V)`, from the simulated SPARK.
- `Slide/Profile position (rot)`, `Slide/Profile velocity (RPM)` and
  `Slide/Profile acceleration (RPM per s)`: what MAXMotion should be doing, for comparison.
- `Slide/Mode` and `Slide/Goal (rot)`.
- `Arm/Angle (deg)`, `Arm/Goal (deg)`, `Arm/Applied (V)` and `Arm/Mode`.
- `Arm/Gravity it needs (V)`: kG x cos(angle). `Arm/Mechanism` draws the arm.

## Tests

```
./gradlew test
```

Each test checks the documented behaviour, so the failures are the bugs:

| Test | beta-1 |
| --- | --- |
| `FeedforwardGainTest` | passes |
| `IntegralDerivativeTest` | passes; kI and kD are per 1 ms loop, like a real SPARK |
| `MaxMotionProfileTest` | the velocity control case passes; MAXMotion fails |
| `KCosTest` | 5 of 7 position cases fail; the 2 at 0 rotations pass, where cos is 1 either way. The kCosRatio 360 workaround passes |
| `ClosedLoopSlotTest` | passes in all four slots |
| `RobotControlsTest` | passes; drives the robot program from a simulated gamepad and checks the workaround and velocity control |

Every test except `RobotControlsTest` sets P, I and D to 0 (apart from the gain under test), holds
the motor still, and reads the voltage the SPARK applied after 50 steps of 20 ms. Since beta-1 the
simulated SPARK runs on the simulation's clock, so the tests use REVLib's `REVSimExtension`, which
pauses WPILib's clock, and step it with `REVSim.step`. They also close their SPARKs at the end, as
`REVSim.reset()` asks.

You don't need the WPILib beta installer to run them: GradleRIO `2027.1-1.0-beta` comes from the
Gradle plugin portal. Gradle needs Java 25 (the JDK of WPILib 2027 alpha 7 works).
