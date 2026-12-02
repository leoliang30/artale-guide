export function percent(value: number) {
  return Math.min(100, Math.max(0, value)) / 100
}

export function chanceOfSuccess(rate: number, tries: number) {
  const probability = percent(rate)
  return 1 - (1 - probability) ** Math.max(0, Math.floor(tries))
}

export function hourly(total: number, minutes: number) {
  return minutes > 0 ? total * 60 / minutes : null
}

export function remainingExperience(required: number, current: number) {
  return Math.max(0, required - current)
}

export function pointBudget(from: number, to: number, perLevel: number, bonus: number) {
  return Math.max(0, Math.floor(to) - Math.floor(from)) * Math.floor(perLevel) + Math.floor(bonus)
}

export function allowedSkillPoints(request: number, cap: number, budget: number, otherPoints: number) {
  return Math.min(Math.max(0, Math.floor(request)), cap, Math.max(0, budget - otherPoints))
}
