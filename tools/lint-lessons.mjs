import {readFile, readdir} from 'node:fs/promises'
import {resolveTimeline} from '../src/board/timeline.mjs'

const root = new URL('../courses/', import.meta.url)
const folders = await readdir(root, {withFileTypes: true})
let invalid = false
for (const folder of folders.filter(entry => entry.isDirectory())) {
  const lessonRoot = new URL(folder.name + '/lessons/', root)
  const files = await readdir(lessonRoot)
  for (const file of files.filter(name => name.endsWith('.json'))) {
    try {
      const plan = resolveTimeline(JSON.parse(await readFile(new URL(file, lessonRoot), 'utf8')))
      console.log(plan.id + ' · ' + plan.segments.length + ' segments')
    } catch (error) {
      console.error(file + ' · ' + error.message)
      invalid = true
    }
  }
}
if (invalid) process.exitCode = 1
