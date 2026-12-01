import type {LogEntry} from '../log'
import type {Point,Run} from '../instruments/types'

export type Tier=1|2|3|4
export type Dimension='Critical steps'|'Procedure'|'Safety & PPE'|'Data quality'|'Records'|'Interpretation'
export type Targets=Record<string,number>
export type Step={
  id:string, label:string, done:(entry:LogEntry,targets:Targets)=>boolean,
  after?:string[], critical?:boolean, weight?:number
}
export type Criterion={
  id:string, label:string, dimension:Dimension, critical?:boolean, weight?:number,
  test:(input:EvaluationInput)=>boolean, locate?:(input:EvaluationInput)=>LogEntry|undefined,
  question?:string
}
export type RecordField={
  key:string, label:string, unit:string, tolerance:number,
  truth:(input:EvaluationInput)=>number|null|undefined
}
export type Question={label:string,options:string[],answer:number}
export type Fault='gasket'|'height'|'meter'|'crystal'|'reference'|'unknown'
export type Protocol={
  id:string,title:string,tier:Tier,stations:string[],objective:string,timeBudget:number,
  params:Record<string,[min:number,max:number,step:number]>,labels:Record<string,string>,
  materials:string[],steps:Step[],criteria:Criterion[],records:RecordField[],report:Question,
  licence?:string[],requires?:string[],fault?:Fault
}
export type Evidence=Point & {station:string,serial:number}
export type Report={claim:string,reasoning:string,evidence:Evidence[],answer:number,criterionMet?:boolean}
export type EvaluationInput={
  targets:Targets, log:LogEntry[], runs:Record<string,Run>, records:Record<string,number>, requiredSampleId?:string,
  report:Report, startSim:number, startReal:number, endSim:number, endReal:number
}
export type Deviation={
  id:string,label:string,dimension:Dimension,critical:boolean,pass:boolean,weight:number,
  sim?:number, entry?:LogEntry, question?:string
}
