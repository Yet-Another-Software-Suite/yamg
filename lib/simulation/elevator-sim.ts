import { ControlsBaseSim, type ControlsBaseSimOptions } from "@/lib/simulation/controls-base-sim"

// What WPILib's elevator simulation (frc-docs vertical-elevator-plant.js and vertical-elevator-sim.js)
// models that the controller isn't told about. Its gains come from ReCalc at 75% efficiency.
/** The share of the motors' torque that reaches the carriage. */
const DRIVE_EFFICIENCY = 0.75
/** How late the controller sees the height, in seconds: 13 samples of 5 ms. */
const MEASUREMENT_DELAY = 0.065
/** The noise on the motors' voltage when noise is on, in volts. */
const NOISE_STD_DEV = 0.5
/**
 * Air resistance, standing in for the forces nobody models, in newtons per (m/s)²: a drag
 * coefficient of 1.42 on 1.5 m² at sea level's air density of 1.225 kg/m³, halved.
 */
const DRAG_COEFFICIENT = (1.42 * 1.225 * 1.5) / 2
/** The hard stops are a stiff spring and a damper, so the carriage bounces off them a little. */
const HARD_STOP_STIFFNESS = 100000 // m/s² per meter past the stop
const HARD_STOP_DAMPING = 100 // m/s² per m/s

/**
 * Options specific to the elevator simulation
 */
export interface ElevatorSimOptions extends ControlsBaseSimOptions {
  // Elevator specific parameters
  mass?: number
  drumRadius?: number
  minHeight?: number
  maxHeight?: number
  startingHeight?: number
  /** A level slide, with no gravity to hold against. */
  level?: boolean
}

/**
 * Elevator Simulation class for FRC elevator mechanisms
 */
export class ElevatorSim extends ControlsBaseSim {
  mass: number
  drumRadius: number
  minHeight: number
  maxHeight: number
  startingHeight: number
  level: boolean

  constructor(canvas: HTMLCanvasElement, options: ElevatorSimOptions = {}) {
    super(canvas, {
      driveEfficiency: DRIVE_EFFICIENCY,
      measurementDelay: MEASUREMENT_DELAY,
      noiseStdDev: NOISE_STD_DEV,
      ...options,
    })

    // Elevator specific parameters
    this.mass = options.mass || 5.0 // kg
    this.drumRadius = options.drumRadius || 0.0254 // meters (1 inch)
    this.minHeight = options.minHeight !== undefined ? options.minHeight : 0
    this.maxHeight = options.maxHeight !== undefined ? options.maxHeight : 1.0
    this.startingHeight = options.startingHeight !== undefined ? options.startingHeight : this.minHeight
    this.level = options.level ?? false

    // Initialize position
    this.startingPosition = this.startingHeight
    this.position = this.startingHeight
    this.restartProfile()

    // Override kG with calculated gravity compensation
    this.kG = this.level
      ? 0
      : options.kG !== undefined
        ? options.kG
        : (this.mass * 9.81 * this.drumRadius) / ((this.motor.kt * this.driveEfficiency) / this.motor.R)
  }

  override updatePhysics(): void {
    // The drum turns at the carriage's speed over its radius
    const r = this.drumRadius
    const rotVelocity = this.velocity / r // rad/s
    const start = this.position

    // The force holding the carriage back, partway through the step, as a torque on the drum.
    const load = (distance: number, omega: number): number => {
      const height = start + distance * r
      const speed = omega * r
      let force = this.level ? 0 : this.mass * 9.81
      force += Math.sign(speed) * speed * speed * DRAG_COEFFICIENT
      if (height > this.maxHeight) {
        force += this.mass * (HARD_STOP_STIFFNESS * (height - this.maxHeight) + HARD_STOP_DAMPING * speed)
      } else if (height < this.minHeight) {
        force += this.mass * (HARD_STOP_STIFFNESS * (height - this.minHeight) + HARD_STOP_DAMPING * speed)
      }
      return force * r
    }

    // Calculate rotational inertia (J = m*r²)
    const rotInertia = this.mass * r * r

    const last = this.velocity
    const step = this.stepMotor(rotVelocity, rotInertia, load)
    this.velocity = step.velocity * r // m/s
    this.position += step.distance * r // m
    this.acceleration = (this.velocity - last) / this.dt // m/s²

    // Debug log every 50 frames (approximately once per second)
    if (Math.round(this.time * 50) % 50 === 0) {
      console.debug("Elevator sim update:", {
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

    // Calculate dimensions
    const elevatorWidth = width * 0.2
    const maxElevatorHeight = height * 0.7
    const baseHeight = height * 0.1
    const leftMargin = width * 0.3

    // Calculate elevator position
    const elevatorHeight = 80
    const elevatorTravel = Math.max(1e-6, this.maxHeight - this.minHeight)
    const normalizedPosition = (this.position - this.minHeight) / elevatorTravel
    const elevatorY = height - baseHeight - elevatorHeight - normalizedPosition * maxElevatorHeight

    // Draw elevator shaft
    ctx.fillStyle = "#333"
    ctx.beginPath()
    ctx.rect(
      leftMargin,
      height - baseHeight - maxElevatorHeight - elevatorHeight,
      elevatorWidth,
      maxElevatorHeight + elevatorHeight,
    )
    ctx.fill()

    // Draw elevator carriage
    ctx.fillStyle = "#2d6fbf"
    ctx.beginPath()
    ctx.rect(leftMargin - 10, elevatorY, elevatorWidth + 20, elevatorHeight)
    ctx.fill()

    // Draw base
    ctx.fillStyle = "#555"
    ctx.beginPath()
    ctx.rect(leftMargin - 20, height - baseHeight, elevatorWidth + 40, baseHeight)
    ctx.fill()

    // Draw the homing switches beside the shaft, where the carriage presses them at the hard stops
    const switchX = leftMargin + elevatorWidth + 24
    if (this.lowerSwitch) {
      this.drawSwitch(ctx, switchX, height - baseHeight - 8, this.lowerSwitchPressed())
    }
    if (this.upperSwitch) {
      this.drawSwitch(ctx, switchX, height - baseHeight - elevatorHeight - maxElevatorHeight + 8, this.upperSwitchPressed())
    }

    // Draw height markers
    this.drawHeightMarkers(ctx, leftMargin, height - baseHeight, maxElevatorHeight)

    // Draw telemetry
    this.drawTelemetry(ctx)
  }

  /** How close to a hard stop a homing switch is pressed: half a millimeter, as in the generated code. */
  static readonly SWITCH_TRAVEL = 0.0005

  override lowerSwitchPressed(): boolean {
    return this.lowerSwitch && this.position <= this.minHeight + ElevatorSim.SWITCH_TRAVEL
  }

  override upperSwitchPressed(): boolean {
    return this.upperSwitch && this.position >= this.maxHeight - ElevatorSim.SWITCH_TRAVEL
  }

  drawHeightMarkers(ctx: CanvasRenderingContext2D, x: number, baseY: number, maxHeight: number): void {
    const markerWidth = 5
    const markerSpacing = maxHeight / 10

    // Draw height scale
    ctx.strokeStyle = "rgba(255, 255, 255, 0.5)"
    ctx.lineWidth = 1

    for (let i = 0; i <= 10; i++) {
      const y = baseY - i * markerSpacing
      ctx.beginPath()
      ctx.moveTo(x - markerWidth * 2, y)
      ctx.lineTo(x - markerWidth, y)
      ctx.stroke()

      // Add height label
      if (i % 2 === 0) {
        const heightValue = this.minHeight + (i / 10) * (this.maxHeight - this.minHeight)
        ctx.fillStyle = "#fff"
        ctx.font = "12px Arial"
        ctx.textAlign = "right"
        ctx.fillText(`${heightValue.toFixed(2)}m`, x - markerWidth * 3, y + 4)
      }
    }

    // Draw current position marker
    const travel = Math.max(1e-6, this.maxHeight - this.minHeight)
    const normalizedPosition = (this.position - this.minHeight) / travel
    const currentY = baseY - normalizedPosition * maxHeight

    ctx.strokeStyle = "#6bbf2d"
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x - markerWidth * 3, currentY)
    ctx.lineTo(x - markerWidth, currentY)
    ctx.stroke()

    // Draw target position marker
    const normalizedTarget = (this.target - this.minHeight) / travel
    const targetY = baseY - normalizedTarget * maxHeight

    ctx.strokeStyle = "#f2af29"
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x - markerWidth * 3, targetY)
    ctx.lineTo(x - markerWidth, targetY)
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
    ctx.fillText(`Height: ${this.position.toFixed(3)}m`, textX, textY)
    textY += lineHeight
    ctx.fillText(`Target: ${this.target.toFixed(3)}m`, textX, textY)
    textY += lineHeight
    ctx.fillText(`Velocity: ${this.velocity.toFixed(3)}m/s`, textX, textY)
    textY += lineHeight
    ctx.fillText(`Voltage: ${this.voltage.toFixed(2)}V`, textX, textY)
    textY += lineHeight
    ctx.fillText(`Current: ${this.current.toFixed(2)}A`, textX, textY)
    for (const line of this.switchTelemetry()) {
      textY += lineHeight
      ctx.fillText(line, textX, textY)
    }
  }
}
