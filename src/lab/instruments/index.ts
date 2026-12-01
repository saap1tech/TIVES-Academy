import {CVD} from './cvd'
import {Raman} from './raman'
import {XRD} from './xrd'
import {SEM} from './sem'
import {ALD} from './ald'
import {FTIR} from './ftir'
import {UVVis} from './uvvis'
import {Solar} from './solar'
import {Wind} from './wind'
import {Battery} from './battery'
import {Thermal} from './thermal'
import type {Instrument} from './types'

const constructors={cvd:CVD,raman:Raman,xrd:XRD,ald:ALD,sem:SEM,ftir:FTIR,uvvis:UVVis,solar:Solar,wind:Wind,battery:Battery,thermal:Thermal}
export const stationIds=Object.keys(constructors)
export function createInstruments() {
  return new Map<string,Instrument>(Object.entries(constructors).map(([id,Model])=>[id,new Model()]))
}
