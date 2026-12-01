import {readFileSync} from 'node:fs'
import {gradeAttempt} from '../dist/tools/protocol-grade.js'

try {
  const {protocol,attempt}=JSON.parse(readFileSync(0,'utf8'))
  process.stdout.write(JSON.stringify(gradeAttempt(protocol,attempt)))
} catch(error) {
  process.stderr.write(error.message+'\n')
  process.exitCode=1
}
