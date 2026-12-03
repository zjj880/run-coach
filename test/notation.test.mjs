import assert from 'node:assert/strict'
import test from 'node:test'
import {
  activityNotationLine, classifyActivity, formatNotation, formatPace, parseNotationBlock, parseNotationLine, parsePace, workoutTypeOf,
} from '../src/notation.ts'

const line = (text) => parseNotationLine(text)
const act = (patch = {}) => ({
  id: 'a1', date: '2026-12-03', time: '07:00', title: '轻松跑', minutes: 55, km: 10,
  averageHr: 140, role: '主课', ...patch,
})

test('parsePace understands runner, mmss and compact spellings', () => {
  assert.equal(parsePace('5′30″'), 330)
  assert.equal(parsePace("5'30\""), 330)
  assert.equal(parsePace('5:30'), 330)
  assert.equal(parsePace('345'), 225)
  assert.equal(parsePace('348'), 228)
  assert.equal(parsePace('530'), 330)
  assert.equal(parsePace('abc'), undefined)
})

test('formatPace prints 5′30″ style', () => {
  assert.equal(formatPace(330), '5′30″')
  assert.equal(formatPace(225), '3′45″')
  assert.equal(formatPace(0), '')
  assert.equal(formatPace(undefined), '')
})

test('simple distance and duration lines parse', () => {
  const easy = line('10km easy @5′30″')
  assert.equal(easy.kind, 'distance')
  assert.equal(easy.distanceKm, 10)
  assert.equal(easy.intensity, 'easy')
  assert.equal(easy.paceSecPerKm, 330)

  const rec = line('45min rec @6′30″')
  assert.equal(rec.kind, 'duration')
  assert.equal(rec.minutes, 45)
  assert.equal(rec.intensity, 'rec')
  assert.equal(rec.paceSecPerKm, 390)

  assert.equal(line('6km mod @5′00″').intensity, 'mod')
  assert.equal(line('5km tempo @4′40″').intensity, 'tempo')
})

test('interval lines parse reps, distance and recovery', () => {
  const lt = line('3×2km LT2 @4′25″ w/1km jog')
  assert.equal(lt.kind, 'intervals')
  assert.equal(lt.intervals.reps, 3)
  assert.equal(lt.intervals.distanceKm, 2)
  assert.equal(lt.intervals.recoveryKm, 1)
  assert.equal(lt.paceSecPerKm, 265)

  const vo2 = line('8×400m vo2max @3′50″ w/400m jog')
  assert.equal(vo2.intervals.reps, 8)
  assert.equal(vo2.intervals.meters, 400)
  assert.equal(vo2.intervals.recoveryMeters, 400)
  assert.equal(vo2.intensity, 'vo2max')

  const slow = line('3×2km LT2 @4′25″ w/1km慢跑')
  assert.equal(slow.intervals.recoveryLabel, 'slow')
})

test('compact spellings from the user examples parse', () => {
  const compact = line('1k6LT2@(345 w/90s) *5')
  assert.equal(compact.kind, 'intervals')
  assert.equal(compact.intervals.reps, 5)
  assert.ok(Math.abs(compact.intervals.distanceKm - 1.6) < 0.001)
  assert.equal(compact.paceSecPerKm, 225)
  assert.equal(compact.intervals.recoverySeconds, 90)

  const bracketed = line('(2k8 LT2@348 w/120s)*3')
  assert.equal(bracketed.intervals.reps, 3)
  assert.ok(Math.abs(bracketed.intervals.distanceKm - 2.8) < 0.001)
  assert.equal(bracketed.paceSecPerKm, 228)
  assert.equal(bracketed.intervals.recoverySeconds, 120)

  const withStrides = line('45min rec ➕ 100m stride*4')
  assert.equal(withStrides.kind, 'duration')
  assert.equal(withStrides.minutes, 45)
  assert.deepEqual(withStrides.strides, { reps: 4, meters: 100 })
})

test('total lines fill totals and warmup/cooldown', () => {
  const block = parseNotationBlock(`3×2km LT2 @4′25″ w/1km jog
total 12km（正课 6km ＋ 热身 4km ＋ 冷身 2km）`)
  assert.equal(block.intervals.reps, 3)
  assert.equal(block.totalKm, 12)
  assert.equal(block.mainKm, 6)
  assert.equal(block.warmupKm, 4)
  assert.equal(block.cooldownKm, 2)

  const onlyTotal = parseNotationBlock('45min rec ➕ 100m stride*4\ntotal 8.57k')
  assert.equal(onlyTotal.minutes, 45)
  assert.equal(onlyTotal.totalKm, 8.57)
  assert.deepEqual(onlyTotal.strides, { reps: 4, meters: 100 })
})

test('formatNotation round-trips canonical lines', () => {
  const parsed = parseNotationLine('3×2km LT2 @4′25″ w/1km jog')
  assert.equal(formatNotation(parsed), '3×2km LT2 @4′25″ w/1km jog')
  const strides = parseNotationLine('45min rec ➕ 100m stride*4')
  assert.equal(formatNotation(strides), '45min rec ➕ 100m stride*4')
  const easy = parseNotationLine('10km easy @5′30″')
  assert.equal(formatNotation(easy), '10km easy @5′30″')
})

test('classifyActivity derives zones from heart-rate percentage', () => {
  const easy = classifyActivity(act({ averageHr: 135 }), { maxHr: 200 })
  assert.equal(easy.intensity, 'easy')
  assert.equal(easy.distanceKm, 10)
  assert.equal(easy.paceSecPerKm, 330)

  const hard = classifyActivity(act({ averageHr: 176, minutes: 40, km: 8 }), { maxHr: 200 })
  assert.equal(hard.intensity, 'LT2')

  const recovery = classifyActivity(act({ averageHr: 118, minutes: 30, km: 4 }), { maxHr: 200 })
  assert.equal(recovery.intensity, 'rec')
})

test('classifyActivity recognises strength and interval workouts', () => {
  const strength = classifyActivity(act({ title: '力量训练', km: 0, minutes: 35 }))
  assert.equal(strength.kind, 'strength')
  assert.equal(strength.intensity, 'strength')

  const laps = [
    { number: 1, meters: 2000, timerSeconds: 600 },   // 5:00/km warmup
    { number: 2, meters: 400, timerSeconds: 92 },     // 3:50/km
    { number: 3, meters: 400, timerSeconds: 140 },    // 5:50/km jog
    { number: 4, meters: 400, timerSeconds: 92 },
    { number: 5, meters: 400, timerSeconds: 140 },
    { number: 6, meters: 400, timerSeconds: 92 },
    { number: 7, meters: 400, timerSeconds: 140 },
    { number: 8, meters: 400, timerSeconds: 92 },
    { number: 9, meters: 400, timerSeconds: 140 },
  ]
  const interval = classifyActivity(act({ title: '间歇跑', minutes: 60, km: 10, fit: { laps } }), { maxHr: 200 })
  assert.equal(interval.kind, 'intervals')
  assert.equal(interval.intervals.reps, 4)
  assert.equal(interval.intervals.meters, 400)
  assert.equal(interval.intervals.recoveryMeters, 400)
})

test('activityNotationLine prefers a manually stored notation', () => {
  const stored = act({ detail: { notation: '5km tempo @4′40″' } })
  assert.equal(activityNotationLine(stored), '5km tempo @4′40″')
  const derived = activityNotationLine(act({ averageHr: 150 }), { maxHr: 200 })
  assert.match(derived, /^10km /)
})

test('workoutTypeOf maps intensity back to plan types', () => {
  assert.equal(workoutTypeOf({ kind: 'distance', intensity: 'easy' }), '轻松跑')
  assert.equal(workoutTypeOf({ kind: 'intervals', intensity: 'vo2max' }), '间歇跑')
  assert.equal(workoutTypeOf({ kind: 'distance', intensity: 'tempo' }), '节奏跑')
  assert.equal(workoutTypeOf({ kind: 'intervals', intensity: 'LT2' }), '节奏跑')
  assert.equal(workoutTypeOf({ kind: 'strength', intensity: 'strength' }), '力量训练')
  assert.equal(workoutTypeOf({ kind: 'rest', intensity: 'rest' }), '休息')
})
