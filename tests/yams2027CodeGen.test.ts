import fs from "fs";
import path from "path";
import { generateFiles, setTemplateLoader } from "@/lib/code-generator";
import type { FormValues } from "@/lib/types";

jest.mock("@/lib/format-java", () => ({ formatJava: async (java: string) => java }));

const TEMPLATES_ROOT = path.join(__dirname, "..", "public", "templates");
setTemplateLoader(async (relPath) =>
  fs.readFileSync(path.join(TEMPLATES_ROOT, relPath), "utf-8"),
);

function baseElevatorValues(overrides: Partial<FormValues> = {}): FormValues {
  return {
    subsystemName: "Lift",
    outputType: "yams",
    commandsVersion: "v3",
    mechanismType: "Elevator",
    motorControllerType: "SparkMAX",
    motorType: "NEO",
    canId: 3,
    canBus: 0,
    pidValues: { kP: 2, kI: 0, kD: 0.1 },
    useMotionProfile: true,
    maxVelocity: 2,
    maxAcceleration: 4,
    feedforward: { kS: 0.1, kV: 1.2, kA: 0, kG: 0.3 },
    gearRatio: 25,
    softLimits: { forward: 1.0, reverse: 0 },
    brakeMode: true,
    currentLimits: { stator: 40 },
    rampRates: { openLoop: 0, closedLoop: 0 },
    telemetry: {
      logger: "telemetry",
      ntKey: "Lift",
      position: true,
      velocity: true,
      voltage: false,
      temperature: false,
      current: false,
    },
    elevatorParams: {
      startingHeight: 0,
      hardLimitMin: 0,
      hardLimitMax: 1.0,
      mass: 5,
      drumRadius: 0.025,
    },
    ...overrides,
  } as unknown as FormValues;
}

describe("YAMS 2027 code generation", () => {
  it("emits ADRCConfig when useAdrc is enabled without affecting default PID output", async () => {
    const defaultFiles = await generateFiles(baseElevatorValues());
    const defaultCode = defaultFiles.map((f) => f.content).join("\n");
    expect(defaultCode).toContain(".withClosedLoopController(");
    expect(defaultCode).not.toContain("ADRCConfig");

    const adrcFiles = await generateFiles(
      baseElevatorValues({
        useAdrc: true,
        adrcSettlingTimeSec: 0.25,
        adrcBandwidthScale: 5.0,
      }),
    );
    const adrcCode = adrcFiles.map((f) => f.content).join("\n");
    expect(adrcCode).toContain("import yams.core.math.ADRCConfig;");
    expect(adrcCode).toContain(
      ".withADRCController(new ADRCConfig().withSettlingTime(Seconds.of(0.25)).withBandwidthScale(5))",
    );
    expect(adrcCode).not.toContain(".withClosedLoopController(");
  });

  it("emits ElevatorConfig.withStages and MechanismPositionConfig when configured", async () => {
    const files = await generateFiles(
      baseElevatorValues({
        elevatorStageHeightsMeters: [0.5, 0.5],
        mechanismPositionMeters: { x: 0.25, y: 0, z: 0.3 },
      }),
    );
    const code = files.map((f) => f.content).join("\n");
    expect(code).toContain(".withStages(Meters.of(0.5), Meters.of(0.5))");
    expect(code).toContain("import org.wpilib.math.geometry.Translation3d;");
    expect(code).toContain("import yams.core.mechanisms.config.MechanismPositionConfig;");
    expect(code).toContain(
      ".withMechanismPositionConfig(new MechanismPositionConfig().withRelativePosition(new Translation3d(Meters.of(0.25), Meters.of(0), Meters.of(0.3))))",
    );
  });

  it("ships a valid A301Wrapper Handlebars controller template", () => {
    const template = fs.readFileSync(
      path.join(TEMPLATES_ROOT, "yams", "controllers", "A301.hbs"),
      "utf-8",
    );
    expect(template).toContain("import com.revrobotics.spark.A301;");
    expect(template).toContain("import yams.core.motorcontrollers.local.A301Wrapper;");
    expect(template).toContain("new A301(CANPort.{{canPort}}, {{canId}})");
    expect(template).toContain("new A301Wrapper(a301, smcConfig)");
  });
});
