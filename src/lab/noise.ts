export function randomSource(seed: number) {
  let state = seed >>> 0 || 1
  return () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
}

export function normal(random: () => number) {
  return Math.sqrt(-2*Math.log(1-random())) * Math.cos(2*Math.PI*random())
}

export function poisson(mean: number, random: () => number) {
  if (mean >= 30) return Math.max(0, Math.round(mean + Math.sqrt(mean)*normal(random)))
  let product = 1, count = 0
  const limit = Math.exp(-mean)
  do { product *= random(); count++ } while (product > limit)
  return count-1
}

export function counted(signal: number, exposure: number, random: () => number) {
  return poisson(Math.max(0,signal)*exposure, random)/exposure
}
