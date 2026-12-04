import { ControlsBaseSim, type ControlsBaseSimOptions } from "@/lib/simulation/controls-base-sim"

// What WPILib's flywheel simulation (frc-docs flywheel-plant.js and flywheel-sim.js) models that the
// controller isn't told about.
/** How late the controller sees the speed, in seconds: 9 samples of 5 ms. */
const MEASUREMENT_DELAY = 0.045
/** The noise on the motors' voltage when noise is on, in volts. */
const NOISE_STD_DEV = 4
/** Friction on the wheel, in N-m per rad/s. */
const FRICTION = 0.0005
/** The drag of a ball being shot, in N-m per rad/s, while the wheel turns a quarter turn. */
const BALL_DRAG = 0.008
const BALL_CONTACT_RADIANS = Math.PI / 2
/** A ball goes through every this many seconds, starting this long after the sim starts. */
const BALL_PERIOD = 5

/**
 * Options specific to the flywheel simulation
 */
export interface FlywheelSimOptions extends ControlsBaseSimOptions {
  // Flywheel specific parameters
  momentOfInertia?: number
  /** Friction, and a ball shot every 5 seconds, as WPILib's flywheel simulation has. On by default. */
  disturbances?: boolean
}

/**
 * Flywheel Simulation class for FRC flywheel mechanisms (shooters, launchers)
 */
export class FlywheelSim extends ControlsBaseSim {
  momentOfInertia: number
  /** Where the wheel was when the ball being shot touched it, or null with no ball in it. */
  ballEnteredAt: number | null = null
  /** How many balls have been shot. */
  ballsShot = 0
  disturbances: boolean

  constructor(canvas: HTMLCanvasElement, options: FlywheelSimOptions = {}) {
    super(canvas, { measurementDelay: MEASUREMENT_DELAY, noiseStdDev: NOISE_STD_DEV, ...options })

    // Flywheel specific parameters
    this.momentOfInertia = options.momentOfInertia || 0.0025 // kg*m^2
    this.disturbances = options.disturbances ?? true

    // Flywheels are velocity controlled and have no gravity effects
    this.controlMode = "velocity"
    this.kG = 0
  }

  override reset(): void {
    super.reset()
    this.ballEnteredAt = null
    this.ballsShot = 0
  }

  override updatePhysics(): void {
    // A ball touches the wheel every BALL_PERIOD seconds, and drags on it for a quarter turn.
    if (this.disturbances && this.ballEnteredAt === null && this.time >= BALL_PERIOD * (this.ballsShot + 1)) {
      this.ballEnteredAt = this.position
    }
    if (this.ballEnteredAt !== null && Math.abs(this.position - this.ballEnteredAt) >= BALL_CONTACT_RADIANS) {
      this.ballEnteredAt = null
      this.ballsShot++
    }
    const ball = this.ballEnteredAt !== null ? BALL_DRAG : 0
    const friction = this.disturbances ? FRICTION : 0
    const load = (_distance: number, omega: number): number => (friction + ball) * omega

    const last = this.velocity
    const step = this.stepMotor(this.velocity, this.momentOfInertia, load)
    this.velocity = step.velocity // rad/s
    this.position += step.distance // rad (unbounded, used for spin visualization only)
    this.acceleration = (this.velocity - last) / this.dt // rad/s^2

    // Debug log every 50 frames (approximately once per second)
    if (Math.round(this.time * 50) % 50 === 0) {
      console.debug("Flywheel sim update:", {
        velocity: this.velocity,
        acceleration: this.acceleration,
        voltage: this.voltage,
        current: this.current,
        targetVelocity: this.targetVelocity,
      })
    }
  }

  override draw(): void {
    const ctx = this.ctx
    const width = this.width
    const height = this.height

    // Clear canvas
    ctx.clearRect(0, 0, width, height)

    const centerX = width / 2
    const centerY = height / 2
    const radius = Math.min(width, height) * 0.3

    // Draw flywheel disc
    ctx.fillStyle = "#333"
    ctx.beginPath()
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2)
    ctx.fill()

    ctx.strokeStyle = "#666"
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2)
    ctx.stroke()

    // Draw spokes to visualize spin
    const spokeCount = 4
    ctx.strokeStyle = "#2d6fbf"
    ctx.lineWidth = 6
    for (let i = 0; i < spokeCount; i++) {
      const angle = this.position + (i * Math.PI * 2) / spokeCount
      ctx.beginPath()
      ctx.moveTo(centerX, centerY)
      ctx.lineTo(centerX + radius * Math.cos(angle), centerY + radius * Math.sin(angle))
      ctx.stroke()
    }

    // Draw hub
    ctx.fillStyle = "#cc0000"
    ctx.beginPath()
    ctx.arc(centerX, centerY, 8, 0, Math.PI * 2)
    ctx.fill()

    // Draw telemetry
    this.drawTelemetry(ctx)
  }

  drawTelemetry(ctx: CanvasRenderingContext2D): void {
    ctx.font = "14px Arial"
    ctx.fillStyle = "#fff"
    ctx.textAlign = "left"

    const textX = 10
    let textY = 20
    const lineHeight = 20

    const rpm = (this.velocity * 60) / (2 * Math.PI)
    const targetRpm = (this.targetVelocity * 60) / (2 * Math.PI)

    // Draw telemetry data
    ctx.fillText(`Velocity: ${rpm.toFixed(0)} RPM`, textX, textY)
    textY += lineHeight
    ctx.fillText(`Target: ${targetRpm.toFixed(0)} RPM`, textX, textY)
    textY += lineHeight
    ctx.fillText(`Voltage: ${this.voltage.toFixed(2)} V`, textX, textY)
    textY += lineHeight
    ctx.fillText(`Current: ${this.current.toFixed(2)} A`, textX, textY)
  }
}
