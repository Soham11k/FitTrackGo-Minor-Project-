import "fake-indexeddb/auto"
import { IDBFactory } from "fake-indexeddb"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { uploaded, network, commit } = vi.hoisted(() => {
  const uploaded: string[] = []
  const network = { failRate: 0, seed: 42 }
  // Deterministic LCG so the failure pattern is identical on every run.
  const random = () => {
    network.seed = (network.seed * 1103515245 + 12345) % 2 ** 31
    return network.seed / 2 ** 31
  }
  const commit = (kind: string) => async (payload: { title: string }) => {
    if (random() < network.failRate) throw new TypeError("Failed to fetch")
    uploaded.push(`${kind}:${payload.title}`)
  }
  return { uploaded, network, commit }
})

vi.mock("@/lib/store-supabase", () => ({
  commitWorkoutInsert: commit("workout"),
  commitRunInsert: commit("run"),
  commitCoachInsert: commit("coach"),
}))

import { enqueuePendingWrite, listPendingWrites, type PendingWrite } from "@/lib/offline-queue"
import { flushOfflineWrites } from "@/lib/offline-sync"

const SESSIONS = 100
const KINDS = ["workout", "run", "coach"] as const

function setOnline(online: boolean) {
  Object.defineProperty(navigator, "onLine", { value: online, configurable: true })
}

async function logSessionsOffline(count: number) {
  for (let i = 0; i < count; i++) {
    await enqueuePendingWrite({
      id: `pending-${i}`,
      kind: KINDS[i % KINDS.length],
      payload: { title: `session-${i}` },
      createdAt: i,
    } as unknown as PendingWrite)
  }
}

describe("offline sync", () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory()
    uploaded.length = 0
    network.failRate = 0
    network.seed = 42
  })

  it("keeps sessions queued on the device while offline", async () => {
    await logSessionsOffline(SESSIONS)
    setOnline(false)

    await flushOfflineWrites()

    expect(uploaded).toHaveLength(0)
    expect(await listPendingWrites()).toHaveLength(SESSIONS)
  })

  it("uploads all 100 sessions exactly once when 40% of uploads fail", async () => {
    await logSessionsOffline(SESSIONS)
    setOnline(true)
    network.failRate = 0.4

    let syncRounds = 0
    while ((await listPendingWrites()).length > 0 && syncRounds < 50) {
      await flushOfflineWrites()
      syncRounds++
    }

    expect(await listPendingWrites()).toHaveLength(0)
    expect(uploaded).toHaveLength(SESSIONS)
    expect(new Set(uploaded).size).toBe(SESSIONS)
    expect(syncRounds).toBeGreaterThan(1)
  })
})
