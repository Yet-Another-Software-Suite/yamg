"use client"

import { useEffect, useRef, useState, useLayoutEffect } from "react"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import { Checkbox } from "@/components/ui/checkbox"
import { Play, Pause, RefreshCw, ChevronUp, ChevronDown } from "lucide-react"
import type { FormValues } from "@/lib/types"
import type { ControlsBaseSim } from "@/lib/simulation/controls-base-sim"
import { ArmSim } from "@/lib/simulation/arm-sim"
import { ElevatorSim } from "@/lib/simulation/elevator-sim"
import { FlywheelSim } from "@/lib/simulation/flywheel-sim"
import { createSimulationOptions, getSliderRangeConfig, convertTargetValue, chartUnits } from "@/lib/simulation/simulation-config"
import { drawChart } from "@/lib/simulation/sim-chart"

// Add this function right after the imports but before the component definition
function suppressResizeObserverErrors() {
  // This suppresses the specific ResizeObserver error
  const originalConsoleError = console.error
  console.error = (...args) => {
    if (
      args[0]?.includes?.("ResizeObserver loop") ||
      (typeof args[0] === "string" && args[0].includes("ResizeObserver loop"))
    ) {
      // Ignore ResizeObserver loop errors
      return
    }
    originalConsoleError.apply(console, args)
  }
}

interface SimulationComponentProps {
  formValues: FormValues
  simType: string
  motorCount: number
}

export default function SimulationComponent({ formValues, simType, motorCount }: SimulationComponentProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const chartRef = useRef<HTMLCanvasElement>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [simInstance, setSimInstance] = useState<ControlsBaseSim | null>(null)
  const animationRef = useRef<number | null>(null)
  const [targetValue, setTargetValue] = useState(0)
  const [error, setError] = useState<string | null>(null)
  // Noise on the motors' voltage, off by default as in WPILib's simulations.
  const [systemNoise, setSystemNoise] = useState(false)

  // Store the latest form values and motor count for reset functionality
  const latestFormValuesRef = useRef(formValues)
  const latestMotorCountRef = useRef(motorCount)

  // Update refs when props change
  useEffect(() => {
    latestFormValuesRef.current = formValues
    latestMotorCountRef.current = motorCount
  }, [formValues, motorCount])

  // Add this hook inside the SimulationComponent function, near the top after the state declarations
  useLayoutEffect(() => {
    suppressResizeObserverErrors()

    // Clean up
    return () => {
      console.error = console.error
    }
  }, [])

  // Draw the mechanism, and the chart of its last 15 seconds beside it.
  const renderAll = (sim: ControlsBaseSim) => {
    sim.render()
    const chart = chartRef.current
    const ctx = chart?.getContext("2d")
    if (chart && ctx) {
      drawChart(ctx, chart.width, chart.height, sim.history, chartUnits(latestFormValuesRef.current, simType), sim.statorCurrentLimit)
    }
  }

  // Function to create/recreate simulation instance
  const createSimulationInstance = (useLatestValues = false) => {
    if (!canvasRef.current) return null

    try {
      const canvas = canvasRef.current
      const currentFormValues = useLatestValues ? latestFormValuesRef.current : formValues
      const currentMotorCount = useLatestValues ? latestMotorCountRef.current : motorCount

      const { simType: simClassName, options } = createSimulationOptions(currentFormValues, canvas, currentMotorCount)

      let sim: ControlsBaseSim | null = null

      // Create the appropriate simulation instance
      if (simClassName === "ArmSim") {
        sim = new ArmSim(canvas, options)
      } else if (simClassName === "ElevatorSim") {
        sim = new ElevatorSim(canvas, options)
      } else if (simClassName === "FlywheelSim") {
        sim = new FlywheelSim(canvas, options)
      }

      if (sim) {
        sim.setControlMode(simType)
        renderAll(sim) // Initial draw
        setError(null)

        // Set initial target value
        const sliderConfig = getSliderRangeConfig(currentFormValues, simType)
        setTargetValue(sliderConfig.initialValue)

        console.log("Created simulation instance with motor count:", currentMotorCount)
        return sim
      }
    } catch (error) {
      console.error("Error creating simulation:", error)
      setError(`Failed to create simulation: ${error instanceof Error ? error.message : String(error)}`)
    }

    return null
  }

  // Initialize simulation
  useEffect(() => {
    const sim = createSimulationInstance()
    if (sim) {
      setSimInstance(sim)
    }
  }, [formValues, simType, motorCount])

  useEffect(() => {
    simInstance?.setSystemNoise(systemNoise)
  }, [simInstance, systemNoise])

  // Fix the animation loop to ensure consistent updates
  // Replace the entire animation loop useEffect with this improved version
  // Handle animation loop
  useEffect(() => {
    if (!simInstance) return

    // Animation function that gets called repeatedly
    const animate = () => {
      // Update simulation with fixed time step for consistent physics
      simInstance.update(0.02) // 20ms fixed time step

      // Draw the updated state
      renderAll(simInstance)

      // Continue the animation loop
      if (isRunning) {
        animationRef.current = requestAnimationFrame(animate)
      }
    }

    // Start or stop the animation loop based on isRunning state
    if (isRunning) {
      console.log("Starting animation loop")
      // Start the animation loop
      animationRef.current = requestAnimationFrame(animate)
    } else if (animationRef.current) {
      console.log("Stopping animation loop")
      // Stop the animation loop
      cancelAnimationFrame(animationRef.current)
      animationRef.current = null
    }

    // Clean up when component unmounts or dependencies change
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
        animationRef.current = null
      }
    }
  }, [isRunning, simInstance])

  // Update control mode when simType changes
  useEffect(() => {
    if (simInstance) {
      simInstance.setControlMode(simType)
    }
  }, [simType, simInstance])

  const toggleSimulation = () => {
    // When starting the simulation, ensure we have a valid target
    if (!isRunning && simInstance) {
      // Set the target based on the current slider value
      if (simType === "position") {
        simInstance.setTarget(convertTargetValue(targetValue, formValues, simType))
      } else {
        simInstance.setTargetVelocity(convertTargetValue(targetValue, formValues, simType))
      }

      // Force an initial update to get things moving
      simInstance.update(0.02)
      renderAll(simInstance)

      console.log("Starting simulation with target:", targetValue)
    }

    setIsRunning((prev) => !prev)
  }

  const resetSimulation = () => {
    // Stop the simulation if it's running
    setIsRunning(false)

    // Create a new simulation instance with the latest form values
    const newSim = createSimulationInstance(true)
    if (newSim) {
      setSimInstance(newSim)

      // Reset target value to initial position based on latest form values
      const sliderConfig = getSliderRangeConfig(latestFormValuesRef.current, simType)
      setTargetValue(sliderConfig.initialValue)

      console.log("Reset simulation with latest form values and motor count:", latestMotorCountRef.current)
    }
  }

  const handleTargetChange = (value: number[]) => {
    if (!simInstance) return

    const newTarget = value[0]
    setTargetValue(newTarget)

    try {
      if (simType === "position") {
        simInstance.setTarget(convertTargetValue(newTarget, formValues, simType))
      } else {
        simInstance.setTargetVelocity(convertTargetValue(newTarget, formValues, simType))
      }

      // Redraw if not running
      if (!isRunning) {
        renderAll(simInstance)
      }
    } catch (error) {
      console.error("Error setting target:", error)
    }
  }

  // Get min/max values for slider based on mechanism type
  const sliderRange = getSliderRangeConfig(formValues, simType)

  if (error) {
    return (
      <div className="p-4 bg-red-100 text-red-800 rounded-md">
        <p className="font-semibold">Error:</p>
        <p>{error}</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-2">
        <canvas
          ref={canvasRef}
          width={600}
          height={400}
          className="border border-border rounded-sm bg-background w-full h-auto"
        ></canvas>
        <canvas
          ref={chartRef}
          width={600}
          height={400}
          aria-label="The last 15 seconds of the mechanism's position and setpoint, with its stator current"
          className="border border-border rounded-sm bg-background w-full h-auto"
        ></canvas>
      </div>

      <div className="flex items-center space-x-4 py-2">
        <Button
          variant="outline"
          size="icon"
          onClick={() => handleTargetChange([Math.max(sliderRange.min, targetValue - sliderRange.step)])}
        >
          <ChevronDown className="h-4 w-4" />
        </Button>

        <div className="flex-1">
          <Slider
            value={[targetValue]}
            min={sliderRange.min}
            max={sliderRange.max}
            step={sliderRange.step}
            onValueChange={handleTargetChange}
          />
        </div>

        <Button
          variant="outline"
          size="icon"
          onClick={() => handleTargetChange([Math.min(sliderRange.max, targetValue + sliderRange.step)])}
        >
          <ChevronUp className="h-4 w-4" />
        </Button>

        <div className="w-20 text-center">
          {targetValue.toFixed(2)}
          {sliderRange.unit}
        </div>
      </div>

      <div className="flex justify-center space-x-4">
        <Button onClick={toggleSimulation}>
          {isRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {isRunning ? "Pause" : "Run"}
        </Button>
        <Button onClick={resetSimulation} variant="outline">
          <RefreshCw className="h-4 w-4" />
          Reset
        </Button>
      </div>

      <div className="flex items-center justify-center gap-2 text-sm">
        <Checkbox id="system-noise" checked={systemNoise} onCheckedChange={(checked) => setSystemNoise(checked === true)} />
        <label htmlFor="system-noise">System noise</label>
      </div>

      <TuningGuide mechanismType={formValues.mechanismType} />

      <div className="text-sm text-muted-foreground mt-4">
        <p>{IMPERFECTIONS[formValues.mechanismType] ?? IMPERFECTIONS.Elevator}</p>
        <p>
          The simulation parameters are derived from your form inputs and motor count ({motorCount} motor
          {motorCount !== 1 ? "s" : ""}).
        </p>
        <p>Use the slider to adjust the target {simType === "position" ? "position" : "velocity"}.</p>
        <p>
          <strong>Reset button</strong> applies all latest changes from the main form.
        </p>
      </div>
    </div>
  )
}

/**
 * What the simulation does that the controller isn't told about, from WPILib's documentation
 * simulation of the same kind of mechanism.
 */
const IMPERFECTIONS: Record<FormValues["mechanismType"], string> = {
  Elevator:
    "Like WPILib's elevator simulation, this one isn't perfect on purpose: only 75% of the motors' torque reaches the carriage, air drag slows it, it bounces off its hard stops, and the controller sees its height 65 ms late. System noise adds 0.5 V of noise to the motors.",
  Arm: "Like WPILib's arm simulation, this one isn't perfect on purpose: the controller sees the arm's angle 250 ms late. System noise adds 0.5 V of noise to the motors.",
  Pivot:
    "Like WPILib's turret simulation, this one isn't perfect on purpose: the controller sees the angle 250 ms late. System noise adds 0.5 V of noise to the motors.",
  Turret:
    "Like WPILib's turret simulation, this one isn't perfect on purpose: the controller sees the angle 250 ms late. System noise adds 0.5 V of noise to the motors.",
  Flywheel:
    "Like WPILib's flywheel simulation, this one isn't perfect on purpose: friction slows the wheel, a ball goes through it every 5 seconds and drags it down, and the controller sees its speed 45 ms late. System noise adds 4 V of noise to the motors.",
}

/** WPILib's guide to tuning each kind of mechanism, and the order to tune its gains in. */
const TUNING: Record<FormValues["mechanismType"], { guide: string; steps: string[] }> = {
  Elevator: {
    guide: "https://docs.wpilib.org/en/stable/docs/software/advanced-controls/introduction/tuning-elevator.html",
    steps: [
      "Raise kG until the elevator holds still wherever it is.",
      "Turn on the motion profile, then raise kV, and kA if it lags when it speeds up, until it follows the profile.",
      "Add kP to correct what's left, and kD if it overshoots.",
    ],
  },
  Arm: {
    guide: "https://docs.wpilib.org/en/stable/docs/software/advanced-controls/introduction/tuning-vertical-arm.html",
    steps: [
      "Raise kG until the arm holds still when it's level.",
      "Turn on the motion profile, then raise kV, and kA if it lags when it speeds up, until it follows the profile.",
      "Add kP to correct what's left, and kD if it overshoots.",
    ],
  },
  Pivot: {
    guide: "https://docs.wpilib.org/en/stable/docs/software/advanced-controls/introduction/tuning-turret.html",
    steps: [
      "Turn on the motion profile, then raise kV, and kA if it lags when it speeds up, until it follows the profile.",
      "Add kP to correct what's left, and kD if it overshoots.",
    ],
  },
  Turret: {
    guide: "https://docs.wpilib.org/en/stable/docs/software/advanced-controls/introduction/tuning-turret.html",
    steps: [
      "Turn on the motion profile, then raise kV, and kA if it lags when it speeds up, until it follows the profile.",
      "Add kP to correct what's left, and kD if it overshoots.",
    ],
  },
  Flywheel: {
    guide: "https://docs.wpilib.org/en/stable/docs/software/advanced-controls/introduction/tuning-flywheel.html",
    steps: [
      "Raise kV until the flywheel settles close to the target speed.",
      "Add kP to close the rest of the gap, and to recover faster when it slows down.",
    ],
  },
}

/** The gains start at zero, so the mechanism won't reach its target until it's tuned: how to tune it. */
function TuningGuide({ mechanismType }: { mechanismType: FormValues["mechanismType"] }) {
  const tuning = TUNING[mechanismType] ?? TUNING.Elevator
  return (
    <div className="text-sm mt-4 rounded-md border p-3">
      <p className="font-semibold">The gains start at zero: tune them here</p>
      <p className="text-muted-foreground mt-1">
        Until it&apos;s tuned, the {mechanismType.toLowerCase()} won&apos;t reach its target. Tune the feedforward first,
        then the feedback:
      </p>
      <ol className="list-decimal pl-5 mt-1 space-y-0.5">
        {tuning.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p className="text-muted-foreground mt-1">
        <a className="underline" href={tuning.guide} target="_blank" rel="noopener noreferrer">
          WPILib&apos;s guide to tuning{" "}
          {mechanismType === "Pivot"
            ? "a turret, which a pivot tunes like"
            : `${/^[AEIOU]/.test(mechanismType) ? "an" : "a"} ${mechanismType.toLowerCase()}`}
        </a>{" "}
        walks through it, and has a simulation to practice on.
      </p>
    </div>
  )
}
