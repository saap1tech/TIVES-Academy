const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const blend = (a, b, p) => a.map((value, index) => value + (b[index] - value) * p)

export function teachingArms(action, seconds, emphasis = 0) {
  const beat = clamp(emphasis, 0, 1)
  switch (action) {
    case 'welcome':
      return {right:null,left:[-.72,.19,.62],roll:[0,.32]}
    case 'explain': {
      const phrase = Math.sin(Math.min(seconds/1.65,1)*Math.PI)
      return {
        right:[.85,.03+.30*phrase+.16*beat,.48+.20*phrase],
        left:[-.83,-.13+.20*phrase+.07*beat,.51],
        roll:[-.18-.19*phrase,.26],
      }
    }
    case 'compare': {
      const balance = (1 - Math.cos(Math.PI * clamp(seconds / 1.55, 0, 1))) / 2
      return {
        right:blend([.50,.64,.68],[.89,.01,.42],balance),
        left:blend([-.89,.02,.43],[-.50,.62,.67],balance),
        roll:[-.42,.37],
      }
    }
    case 'invite':
      return {right:[.46,.32,.95],left:[-.57,.11,.84],roll:[-.56,.33]}
    case 'write':
      return {right:null,left:[-.37,-.65,.50],roll:[0,.13]}
    case 'point':
      return {right:null,left:[-.68,-.17,.64],roll:[0,.32]}
    case 'correct':
      return {right:[.49,.58+.25*beat,.63],left:[-.61,-.25,.66],roll:[-.35,.16]}
    case 'think':
      return {right:[.32,-.47,.61],left:[-.14,.61,.71],roll:[-.1,.47]}
    case 'observe':
      return {right:[.31,-.57,.69],left:[-.41,-.41,.65],roll:[-.06,.15]}
    case 'walk': {
      const stride = Math.sin(seconds * 9.3)
      return {right:null,left:[-.24,-.78,.43+.23*stride],roll:[0,.07]}
    }
    default:
      return {right:[.31,-.71,.53],left:[-.35,-.68,.52],roll:[-.09,.10]}
  }
}
