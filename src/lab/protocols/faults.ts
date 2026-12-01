import {CVD} from '../instruments/cvd'
import {XRD} from '../instruments/xrd'
import {randomSource} from '../noise'
import type {Fault} from './schema'
import type {Instrument} from '../instruments/types'
import {specimen} from '../sample'

export function injectFault(kind:Fault|undefined,i:Instrument,seed:number) {
  const rng=randomSource(seed^0xa12b93cd)
  if(kind==='gasket'&&i instanceof CVD) i.leakRate=4.6+.8*rng()
  else if(kind==='meter'&&i instanceof CVD) i.meterGain=1.35+.2*rng()
  else if(kind==='height'&&i instanceof XRD) i.heightOffset=.24+.02*Math.floor(rng()*6)
  else if(kind==='crystal'&&'crystalResidue' in i) i.crystalResidue=.7
  else if(kind==='reference'&&'referenceAge' in i) i.referenceAge=180
  else return
  i.record('fault','injected',kind)
}

export function unknownSample(seed:number) {
  const rng=randomSource(seed^0x734f1169)
  const size=18+2*Math.floor(rng()*18)
  const gap=3.08+.02*Math.floor(rng()*11)
  return specimen('zno','Vial X',{size,strain:.04,height:.48,gap,tail:35})
}
