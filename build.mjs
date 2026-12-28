import {pathToFileURL} from 'node:url'
import {dirname,resolve,join} from 'node:path'
import {copyFileSync,mkdirSync,existsSync,readFileSync,writeFileSync,readdirSync,unlinkSync} from 'node:fs'
const modules=resolve(process.env.FAHIM_BUILD_MODULES||'node_modules')
const {rolldown}=await import(pathToFileURL(join(modules,'rolldown/dist/index.mjs')))
const bundle=await rolldown({
 input:{room:'src/room.ts',equations:'src/equations.ts'},
 resolve:{modules:[modules,'node_modules'],conditionNames:['browser','import','default']},
 platform:'browser'
})
const {output}=await bundle.write({dir:'web/assets',entryFileNames:'[name].js',chunkFileNames:'engine/[name]-[hash].js',format:'esm',minify:true})
await bundle.close()
const classroom=await rolldown({input:'src/board/player.mjs',platform:'browser'})
const xblock='xblocks/tives-blocks/tives_blocks/public'
mkdirSync(xblock,{recursive:true})
for(const dir of ['web/assets',xblock]) {
 await classroom.write({dir,entryFileNames:'classroom.js',format:'esm',minify:true})
}
await classroom.close()
copyFileSync('web/academy.css',join(xblock,'academy.css'))
copyFileSync('web/brand.css','gateway/demo/brand.css')
const teacher=await rolldown({input:'src/board/teacher.ts',platform:'browser'})
for(const dir of ['web/assets',xblock]) {
 await teacher.write({dir,entryFileNames:'teacher.js',format:'esm',minify:true})
}
await teacher.close()
const chatStage=await rolldown({input:'src/board/chat-stage.ts',platform:'browser'})
await chatStage.write({dir:'web/assets',entryFileNames:'chat-stage.js',format:'esm',minify:true})
await chatStage.close()
copyFileSync('web/assets/guide.glb',join(xblock,'guide.glb'))
copyFileSync('web/assets/guide.webp',join(xblock,'guide.webp'))
const grading=await rolldown({input:'src/lab/protocols/grade.ts',platform:'node'})
await grading.write({dir:'dist/tools',entryFileNames:'protocol-grade.js',format:'esm'})
await grading.close()
const outputFiles=new Set(output.map(file=>file.fileName))
for(const name of readdirSync('web/assets/engine')) {
 if(/^[A-Za-z][\w-]*-[A-Za-z0-9_-]{8}\.js$/.test(name)&&!outputFiles.has('engine/'+name)) unlinkSync(join('web/assets/engine',name))
}
const licenses=new Map()
for(const chunk of output.filter(c=>c.type==='chunk'))for(const file of Object.keys(chunk.modules)){
 if(!file.includes('node_modules/'))continue
 let dir=dirname(file)
 while(dir!==dirname(dir)){
  if(existsSync(join(dir,'package.json'))){
   const pkg=JSON.parse(readFileSync(join(dir,'package.json'),'utf8'))
   if(pkg.name&&pkg.version){if(!licenses.has(pkg.name)){
    const files=readdirSync(dir).filter(f=>/^(licen[cs]e|copying|notice)(\.|$)/i.test(f))
    licenses.set(pkg.name,[pkg.name+' '+pkg.version+' · '+(pkg.license||''),...files.map(f=>readFileSync(join(dir,f),'utf8'))].join('\n'))
   }break}
  }dir=dirname(dir)
 }
}
writeFileSync('THIRD-PARTY-NOTICES.txt',Array.from(licenses.values()).join('\n\n─────────────────────────────────────\n\n')+'\nFont licenses are in web/assets.\n')
