import { ControlsBaseSim, type ControlsBaseSimOptions } from "@/lib/simulation/controls-base-sim"

// What WPILib's arm and turret simulations (frc-docs vertical-arm-sim.js and turret-sim.js) model
// that the controller isn't told about. Both are lossless (the turret's gains are ReCalc's at 100%).
/** How late the controller sees the angle, in seconds: 50 samples of 5 ms. */
const MEASUREMENT_DELAY = 0.25
/** The noise on the motors' voltage when noise is on, in volts. */
const NOISE_STD_DEV = 0.5

/**
 * Options specific to the arm simulation
 */
export interface ArmSimOptions extends ControlsBaseSimOptions {
  // Arm specific parameters
  length?: number
  mass?: number
  moi?: number
  minAngle?: number
  maxAngle?: number
  startingAngle?: number
  /** False for a pivot or a turret, which gravity does not pull on. */
  simulateGravity?: boolean
}

/**
 * Arm Simulation class for FRC arm mechanisms
 */
export class ArmSim extends ControlsBaseSim {
  length: number
  mass: number
  moi: number
  minAngle: number
  maxAngle: number
  startingAngle: number
  simulateGravity: boolean

  constructor(canvas: HTMLCanvasElement, options: ArmSimOptions = {}) {
    super(canvas, { measurementDelay: MEASUREMENT_DELAY, noiseStdDev: NOISE_STD_DEV, ...options })

    // Arm specific parameters
    this.length = options.length || 1.0 // meters
    this.mass = options.mass || 5.0 // kg
    this.moi = options.moi || (this.mass * this.length * this.length) / 3 // kg*m^2
    this.minAngle = options.minAngle !== undefined ? options.minAngle : -Math.PI / 2
    this.maxAngle = options.maxAngle !== undefined ? options.maxAngle : Math.PI / 2
    this.startingAngle = options.startingAngle !== undefined ? options.startingAngle : 0
    this.simulateGravity = options.simulateGravity ?? true

    // Initialize position
    this.startingPosition = this.startingAngle
    this.position = this.startingAngle
    this.arm = true
    this.restartProfile()

    // Override kG with calculated gravity compensation
    this.kG =
      options.kG !== undefined
        ? options.kG
        : this.simulateGravity
          ? (this.mass * 9.81 * this.length) / 2 / (this.motor.kt / this.motor.R)
          : 0
  }

  override updatePhysics(): void {
    // Gravity pulls hardest with the arm straight out, at 0, and not at all pointing straight up,
    // worked out as the arm turns through the step.
    const start = this.position
    const gravityTorque = (distance: number): number =>
      this.simulateGravity ? this.mass * 9.81 * (this.length / 2) * Math.cos(start + distance) : 0 // N-m

    const last = this.velocity
    const step = this.stepMotor(this.velocity, this.moi, gravityTorque)
    this.velocity = step.velocity // rad/s
    this.position += step.distance // rad
    this.acceleration = (this.velocity - last) / this.dt // rad/s^2

    // Apply limits
    if (this.position < this.minAngle) {
      this.position = this.minAngle
      this.velocity = Math.max(0, this.velocity)
    }
    if (this.position > this.maxAngle) {
      this.position = this.maxAngle
      this.velocity = Math.min(0, this.velocity)
    }

    // Debug log every 50 frames (approximately once per second)
    if (Math.round(this.time * 50) % 50 === 0) {
      console.debug("Arm sim update:", {
        position: this.position,
        velocity: this.velocity,
        acceleration: this.acceleration,
        voltage: this.voltage,
        current: this.current,
        target: this.target,
      })
    }
  }

  override draw(): void {
    const ctx = this.ctx
    const width = this.width
    const height = this.height

    // Clear canvas
    ctx.clearRect(0, 0, width, height)

    // Set origin to center-bottom of canvas
    const originX = width / 2
    const originY = height * 0.8

    // Calculate arm endpoint
    const scale = Math.min(width, height) * 0.4 // Scale arm to fit canvas
    const armLength = this.length * scale
    const endX = originX + armLength * Math.cos(this.position)
    const endY = originY - armLength * Math.sin(this.position)

    // Draw base
    ctx.fillStyle = "#333"
    ctx.beginPath()
    ctx.rect(originX - 20, originY - 10, 40, 20)
    ctx.fill()

    // Draw arm
    ctx.strokeStyle = "#2d6fbf"
    ctx.lineWidth = 10
    ctx.beginPath()
    ctx.moveTo(originX, originY - 10)
    ctx.lineTo(endX, endY)
    ctx.stroke()

    // Draw joint
    ctx.fillStyle = "#666"
    ctx.beginPath()
    ctx.arc(originX, originY - 10, 8, 0, Math.PI * 2)
    ctx.fill()

    // Draw end effector
    ctx.fillStyle = "#cc0000"
    ctx.beginPath()
    ctx.arc(endX, endY, 12, 0, Math.PI * 2)
    ctx.fill()

    // Draw angle markers
    this.drawAngleMarkers(ctx, originX, originY - 10)

    // Draw telemetry
    this.drawTelemetry(ctx)
  }

  /** How close to a hard stop a homing switch is pressed: a twentieth of a degree, as in the generated code. */
  static readonly SWITCH_TRAVEL = (0.05 * Math.PI) / 180

  override lowerSwitchPressed(): boolean {
    return this.lowerSwitch && this.position <= this.minAngle + ArmSim.SWITCH_TRAVEL
  }

  override upperSwitchPressed(): boolean {
    return this.upperSwitch && this.position >= this.maxAngle - ArmSim.SWITCH_TRAVEL
  }

  drawAngleMarkers(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const radius = 40

    // Draw angle arc
    ctx.strokeStyle = "rgba(100, 100, 100, 0.5)"
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(x, y, radius, -this.maxAngle, -this.minAngle)
    ctx.stroke()

    // Draw the homing switches at the hard stops, just outside the arc
    const switchRadius = radius + 16
    if (this.lowerSwitch) {
      this.drawSwitch(ctx, x + switchRadius * Math.cos(this.minAngle), y - switchRadius * Math.sin(this.minAngle), this.lowerSwitchPressed())
    }
    if (this.upperSwitch) {
      this.drawSwitch(ctx, x + switchRadius * Math.cos(this.maxAngle), y - switchRadius * Math.sin(this.maxAngle), this.upperSwitchPressed())
    }

    // Draw current angle marker
    ctx.strokeStyle = "#6bbf2d"
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + radius * Math.cos(this.position), y - radius * Math.sin(this.position))
    ctx.stroke()

    // Draw target angle marker
    ctx.strokeStyle = "#f2af29"
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + radius * Math.cos(this.target), y - radius * Math.sin(this.target))
    ctx.stroke()
  }

  drawTelemetry(ctx: CanvasRenderingContext2D): void {
    ctx.font = "14px Arial"
    ctx.fillStyle = "#fff"
    ctx.textAlign = "left"

    const textX = 10
    let textY = 20
    const lineHeight = 20

    // Draw telemetry data
    ctx.fillText(`Angle: ${((this.position * 180) / Math.PI).toFixed(1)}°`, textX, textY)
    textY += lineHeight
    ctx.fillText(`Target: ${((this.target * 180) / Math.PI).toFixed(1)}°`, textX, textY)
    textY += lineHeight
    ctx.fillText(`Velocity: ${((this.velocity * 180) / Math.PI).toFixed(1)}°/s`, textX, textY)
    textY += lineHeight
    ctx.fillText(`Voltage: ${this.voltage.toFixed(2)} V`, textX, textY)
    textY += lineHeight
    ctx.fillText(`Current: ${this.current.toFixed(2)} A`, textX, textY)
    for (const line of this.switchTelemetry()) {
      textY += lineHeight
      ctx.fillText(line, textX, textY)
    }
  }
}
