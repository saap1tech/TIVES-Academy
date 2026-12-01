import {evaluate,parameterise} from './evaluate'
import {protocols} from './library/index'
import type {EvaluationInput} from './schema'

export function gradeAttempt(id:string, attempt:EvaluationInput & {seed:number, protocol:string, aborted:boolean}) {
  const protocol=protocols.find(item=>item.id===id)
  if(!protocol||attempt?.protocol!==protocol.id||!Number.isInteger(attempt.seed)||attempt.seed<1)throw Error('Unknown protocol or seed')
  if(attempt.aborted)return {pass:false}
  if(!Array.isArray(attempt.log)||attempt.log.length>20000||!attempt.runs||!attempt.report) throw Error('Incomplete attempt')
  const targets=parameterise(protocol,attempt.seed)
  if(Object.keys(targets).some(key=>targets[key]!==attempt.targets?.[key]))throw Error('Run settings do not match the seed')
  let previous=-Infinity
  for(const entry of attempt.log) {
    if(!entry?.snapshot?.state||!Number.isFinite(entry.sim)||entry.sim<previous)throw Error('Invalid simulation log')
    previous=entry.sim
  }
  const result=evaluate(protocol,{...attempt,targets})
  return {pass:result.pass,breakdown:result.breakdown}
}
