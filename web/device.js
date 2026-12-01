let port,reader,writer,pending='',state='IDLE',licence='',heartbeat,handshakeTimeout,identified=false,queue=Promise.resolve(),generation=0
let station='LAB',tier=1
export const benchCodes=Object.freeze({cvd:'CVD',ald:'ALD',raman:'RAMAN',xrd:'XRD',sem:'SEM',ftir:'FTIR',uvvis:'UVVIS',solar:'SOLAR',wind:'WIND',battery:'BAT',thermal:'HEAT'})
export const device={info:'Disconnected',optic:'',onChange:()=>{},onSlide:()=>{}}
function info(text){if(device.info!==text){device.info=text;device.onChange()}}
function send(text){const w=writer;queue=queue.then(()=>w&&w===writer?w.write(new TextEncoder().encode(text+'\n')):undefined).catch(()=>{});return queue}
export function displayState(next){state=next;if(identified)send('STATE '+state)}
export function displayLicence(next) {
 licence=/^(CVD|XRD|RAMAN|UVVIS)$/.test(next)?next:''
 if(identified) send('STATE LICENCE '+(licence||'NONE'))
}
export function displayBench(id,nextTier) {
 const code=Object.hasOwn(benchCodes,id)?benchCodes[id]:'LAB'
 if(code===station&&nextTier===tier)return
 station=code;tier=nextTier
 if(device.optic)sendBench()
}
function sendBench(){send(`STATE BENCH ${station} ${tier}`)}
export async function disconnect(){
 generation++;clearInterval(heartbeat);clearTimeout(handshakeTimeout);identified=false;device.optic=''
 const p=port,r=reader,w=writer;port=null;reader=null;writer=null
 if(r){try{await r.cancel()}catch{}}
 await queue
 if(w){try{w.releaseLock()}catch{}}
 if(p){try{await p.close()}catch{}}
 info('Disconnected')
}
export async function connect(){
 if(!navigator.serial){info('USB requires desktop Chrome or Edge. The onscreen preview works here.');return}
 if(port){await disconnect();return}
 const serial=await navigator.serial.requestPort()
 await serial.open({baudRate:115200});port=serial;const token=++generation
 writer=serial.writable.getWriter();const r=reader=serial.readable.getReader();pending=''
 info('Checking Fahim firmware…');await send('HELLO')
 heartbeat=setInterval(()=>send(identified&&!device.optic?'STATE '+state:'HELLO'),2200)
 handshakeTimeout=setTimeout(()=>{if(!identified&&port===serial)info('No Fahim handshake. Check firmware and cable, or disconnect.')},6500)
 const decoder=new TextDecoder()
 ;(async()=>{try{while(port===serial){const {value,done}=await r.read();if(done)break
   pending+=decoder.decode(value,{stream:true});const lines=pending.split('\n');pending=lines.pop().slice(-128)
   for(let l of lines){l=l.trim();const ready=/^Fahim\/(?:1 READY (OLED|NO_OLED)|2 READY (OLED|NO_OLED) (REFLECTOR|AERIAL|UPWARD))$/.exec(l);if(ready){
    clearTimeout(handshakeTimeout)
    identified=true;device.optic=ready[3]??''
    const screen={UPWARD:'Mirage Up ready',AERIAL:'Mirage ready',REFLECTOR:'reflector ready'}[device.optic]??'OLED ready'
    info('Connected · '+((ready[1]??ready[2])==='NO_OLED'?'screen missing':screen))
    send('STATE '+state);send('STATE LICENCE '+(licence||'NONE'));if(device.optic)sendBench()
   }
    if(identified&&l==='SLIDE FOCUS')device.onSlide('focus');if(identified&&l==='SLIDE HOME')device.onSlide('home')
    if(identified&&!device.optic&&l==='FAULT')info('Both end sensors closed. Reseat the shuttle.')}
 }}catch{}finally{try{r.releaseLock()}catch{}if(token===generation)await disconnect()}})()
}
export const plugged=()=>!!port
