import { describe, expect, it } from 'vitest'
import {
  createGuestState, createState, emptyCharacter, emptyCode, emptyEvent, emptyTask, eventStatus, getDashboard, getNextReset,
  getPeriod, isExpired, isTaskAvailable, isTaskDone, moveTask, placeTask, readState, resetProgress, toggleTask,
} from './model'
import type { Task, TrackerState } from './model'

const daily: Task = { ...emptyTask('daily'), id: 'daily', name: '每日副本', resetTime: '08:00' }
const shared: Task = { ...daily, id: 'shared', name: '帳號獎勵', scope: 'shared', priority: 'high', resetTime: '09:00' }
const weekly: Task = { ...emptyTask('weekly'), id: 'weekly', name: '每週突襲', resetDay: 2, resetTime: '08:00' }
const first = { ...emptyCharacter, id: 'first', name: '弓手', job: '獵人', jobFamily: '弓箭手', level: 30 }
const second = { ...emptyCharacter, id: 'second', name: '法師', job: '僧侶', jobFamily: '魔法師', level: 15 }
const now = new Date('2026-12-08T00:30:00Z')

function fixture(): TrackerState {
  return {
    ...createState(), tasks: [daily, shared, weekly], activeCharacterId: first.id, characters: [first, second],
    codes: [{ ...emptyCode, id: 'code', code: 'CODE123', redeemed: true }],
  }
}

describe('Taipei task periods', () => {
  it('changes daily periods at the configured minute, even across month boundaries', () => {
    const before = new Date('2026-11-30T23:59:59Z')
    const after = new Date('2026-12-01T00:00:00Z')
    expect(getPeriod(daily, before)).toBe('2026-11-30')
    expect(getPeriod(daily, after)).toBe('2026-12-01')
    expect(getPeriod(shared, after)).toBe('2026-11-30')
    expect(getNextReset(shared, after).toISOString()).toBe('2026-12-01T01:00:00.000Z')
  })

  it('changes the weekly period at Tuesday 08:00 Taipei', () => {
    expect(getPeriod(weekly, new Date('2026-12-07T23:59:59Z'))).toBe('2026-12-01')
    expect(getPeriod(weekly, new Date('2026-12-08T00:00:00Z'))).toBe('2026-12-08')
    expect(getNextReset(weekly, now).toISOString()).toBe('2026-12-15T00:00:00.000Z')
  })
})

describe('guest tracker', () => {
  it('isolates character checks and shares account checks through a storage round trip', () => {
    const checked = toggleTask(toggleTask(fixture(), daily, now), shared, now)
    const restored = readState(JSON.stringify(checked))
    expect(isTaskDone(restored, daily, now)).toBe(true)
    const switched = { ...restored, activeCharacterId: second.id }
    expect(isTaskDone(switched, daily, now)).toBe(false)
    expect(isTaskDone(switched, shared, now)).toBe(true)
    expect(getDashboard(switched, now).pendingTasks.map(task => task.frequency)).toEqual(['daily', 'weekly'])
  })

  it('starts a fresh period and clears only the current role and shared marks within the selected frequency', () => {
    const yesterday = new Date('2026-12-07T00:30:00Z')
    let state = toggleTask(fixture(), daily, yesterday)
    expect(isTaskDone(state, daily, now)).toBe(false)
    state = toggleTask(toggleTask(toggleTask(state, daily, now), shared, now), weekly, now)
    const secondChecked = toggleTask({ ...state, activeCharacterId: second.id }, daily, now)
    const cleared = resetProgress({ ...secondChecked, activeCharacterId: first.id }, 'daily', now)
    expect(isTaskDone(cleared, daily, now)).toBe(false)
    expect(isTaskDone(cleared, shared, now)).toBe(false)
    expect(isTaskDone(cleared, weekly, now)).toBe(true)
    expect(isTaskDone(cleared, daily, now, second)).toBe(true)
    expect(isTaskDone(cleared, daily, yesterday)).toBe(true)
    expect(cleared.codes[0].redeemed).toBe(true)
    expect(cleared.characters).toEqual(state.characters)
    expect(cleared.tasks).toEqual(state.tasks)
    expect(cleared.completions.filter(entry => entry.clearedAt)).toHaveLength(2)
    expect(cleared.completions).toHaveLength(secondChecked.completions.length)
    const rechecked = toggleTask(cleared, daily, now)
    expect(isTaskDone(rechecked, daily, now)).toBe(true)
    expect(rechecked.completions.filter(entry => entry.taskId === daily.id && entry.owner === first.id && entry.period === '2026-12-08')).toHaveLength(2)
  })

  it('unlocks one character by level and job family and pauses linked tasks when their event ends', () => {
    const task = { ...daily, minLevel: 30, job: '弓箭手、劍士', eventId: 'event' }
    const state = { ...fixture(), events: [{ ...emptyEvent, id: 'event', start: '2026-12-01', end: '2026-12-08' }] }
    expect(isTaskAvailable(state, task, now, first)).toBe(true)
    expect(isTaskAvailable(state, task, now, second)).toBe(false)
    expect(isTaskAvailable(state, task, new Date('2026-12-08T16:00:00Z'), first)).toBe(false)
  })

  it('reorders within each frequency without shifting the other frequency', () => {
    const order = [daily, weekly, shared]
    expect(moveTask(order, daily.id, 1).map(task => task.id)).toEqual([shared.id, weekly.id, daily.id])
    expect(placeTask(order, shared.id, daily.id).map(task => task.id)).toEqual([shared.id, weekly.id, daily.id])
    expect(placeTask(order, shared.id, weekly.id)).toBe(order)
  })
})

describe('official seed and expiry', () => {
  it('ships the dated source and 35 unique codes for an empty installation', () => {
    const seeded = createGuestState()
    expect(seeded.codes).toHaveLength(35)
    expect(new Set(seeded.codes.map(code => code.code))).toHaveProperty('size', 35)
    expect(seeded.codes.every(code => code.source && code.expirySource)).toBe(true)
    expect(seeded.events.find(event => event.id === 'official-books-week4')?.endLabel).toBe('維護前')
    expect(readState(null).codes).toEqual(seeded.codes)
  })

  it('expires date-only and official 23:59 records at the end of the Taipei date', () => {
    const lastMinute = new Date('2026-12-31T15:59:59Z')
    const midnight = new Date('2026-12-31T16:00:00Z')
    expect(isExpired('2026-12-31', lastMinute)).toBe(false)
    expect(isExpired('2026-12-31', lastMinute, '23:59')).toBe(false)
    expect(isExpired('2026-12-31', midnight)).toBe(true)
    expect(isExpired('2026-12-31', midnight, '23:59')).toBe(true)
    const event = { ...emptyEvent, id: 'new-year', start: '2026-12-25', end: '2026-12-31' }
    expect(eventStatus(event, new Date('2026-12-23T16:00:00Z'))).toBe('尚未開始')
    expect(eventStatus(event, lastMinute)).toBe('即將結束')
    expect(eventStatus(event, midnight)).toBe('已結束')
  })
})
