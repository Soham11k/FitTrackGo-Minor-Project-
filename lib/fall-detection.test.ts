import { beforeEach, describe, expect, it } from "vitest"
import { detectFall, resetFallDetection, type LandmarkPoint } from "./fall-detection"

const FRAMES_REQUIRED = 12

function pose(shoulder: { x: number; y: number }, hip: { x: number; y: number }, visibility = 0.9): LandmarkPoint[] {
  const lm: LandmarkPoint[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.1 }))
  lm[11] = { x: shoulder.x - 0.02, y: shoulder.y, visibility }
  lm[12] = { x: shoulder.x + 0.02, y: shoulder.y, visibility }
  lm[23] = { x: hip.x - 0.02, y: hip.y, visibility }
  lm[24] = { x: hip.x + 0.02, y: hip.y, visibility }
  return lm
}

const standing = pose({ x: 0.5, y: 0.3 }, { x: 0.5, y: 0.55 })
const lyingFlat = pose({ x: 0.3, y: 0.9 }, { x: 0.6, y: 0.9 })

function framesUntilAlarm(lm: LandmarkPoint[], exercise: string, frames = 60): number | null {
  for (let i = 1; i <= frames; i++) {
    if (detectFall(lm, exercise)) return i
  }
  return null
}

const HORIZONTAL_EXERCISES = [
  "plank",
  "side_plank",
  "pushup",
  "pushup_wide",
  "pushup_diamond",
  "pushup_knee",
  "pushup_incline",
  "crunch",
  "bicycle_crunch",
  "sit_up",
  "dead_bug",
  "bird_dog",
  "glute_bridge",
  "hip_thrust",
  "mountain_climber",
  "burpee",
  "deadlift",
  "rdl",
  "dip",
  "bench_dip",
]

describe("detectFall", () => {
  beforeEach(() => resetFallDetection())

  it("never alarms while the user is standing", () => {
    expect(framesUntilAlarm(standing, "squat")).toBeNull()
  })

  it("alarms once the body stays flat and low for the required frames", () => {
    expect(framesUntilAlarm(lyingFlat, "squat")).toBe(FRAMES_REQUIRED)
  })

  it("restarts the count when the user gets back up", () => {
    for (let i = 0; i < FRAMES_REQUIRED - 1; i++) expect(detectFall(lyingFlat, "squat")).toBe(false)
    expect(detectFall(standing, "squat")).toBe(false)
    expect(framesUntilAlarm(lyingFlat, "squat")).toBe(FRAMES_REQUIRED)
  })

  it("ignores frames where the hips or shoulders are not visible", () => {
    expect(framesUntilAlarm(pose({ x: 0.3, y: 0.9 }, { x: 0.6, y: 0.9 }, 0.2), "squat")).toBeNull()
  })

  it.each(HORIZONTAL_EXERCISES)("does not alarm during %s, where a horizontal body is normal", (exercise) => {
    expect(framesUntilAlarm(lyingFlat, exercise)).toBeNull()
  })
})
