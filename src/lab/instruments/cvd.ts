import {sampleCoverage} from '../../deposition'
import {saveSample, type Sample} from '../sample'
import {Instrument, check, dial, hinge, slide, toggle} from './types'

export class CVD extends Instrument {
  leakRate = 0
  meterGain = 1
  temperature = 25
  pressure = 101.3
  elapsed = 0
  annealSeconds = 0
  released: Sample|null = null
  private recorded = -1
  private growthTemperature = 0
  private methaneDose = 0
  private hydrogenDose = 0
  private pumpNotice = false
  private gasActive = false

  constructor() {
    super('cvd',[
      toggle('gloves','Wear gloves','PPE_Hook',{position:[-1.12,1.77,.39]}),
      slide('boat','Boat carrier','Boat_Carrier','x',-.63,{initial:0,target:'Boat_Handle'}),
      slide('cap','End cap','End_Cap','x',.18,{initial:1,target:'Cap_Target'}),
      toggle('clamp','Cap clamp','End_Cap_Clamp',{axis:'z',motion:.85,target:'Clamp_Target'}),
      toggle('pump','Vacuum pump','Pump_Switch',{target:'Pump_Target',axis:'x',motion:.42}),
      toggle('gasket','Cap gasket','Gasket_Target',{position:[.93,1.08,.51]}),
      toggle('vent','Vent valve','Vent_Switch',{position:[1.15,1.15,.49],axis:'z',motion:1}),
      ...['H2','Ar','CH4'].flatMap((gas,i)=>[
        dial('cylinder'+gas,gas+' regulator','Cylinder_'+gas+'_Knob',0,1,.05,0,'',{position:[-.96+i*.30,1.92,-.37]}),
        hinge('valve'+gas,gas+' valve','Valve_'+gas,-1.6,{axis:'z',target:'Valve_'+gas+'_Target'}),
        dial(gas,gas+' flow','MFC_'+gas+'_Knob',0,gas==='Ar'?200:80,1,0,'sccm')
      ]),
      dial('setpoint','Furnace setpoint','Controller_Knob',25,1040,5,25,'°C'),
      dial('minutes','Growth timer','Growth_Knob',1,40,1,12,'min',{position:[.26,1.15,.46]}),
      hinge('lid','Furnace lid','Furnace_Lid',-1.45,{target:'Lid_Target'})
    ])
  }

  get sealed() {return this.values.cap<.1 && this.values.clamp>.5}
  get inserted() {return this.values.boat>.88}
  flow(gas:string) {return this.values['cylinder'+gas]*this.values['valve'+gas]*this.values[gas]*(gas==='CH4'?this.meterGain:1)}
  accepts(s:Sample) {return s.kind==='copper' && !this.inserted && this.values.boat<.16 && this.values.cap>.85}
  removable() {return this.values.boat<.16 && this.values.cap>.85}
  place(s:Sample) {
    if(!this.sample&&this.accepts(s)&&!this.values.gloves) this.markFoil(s)
    if(!super.place(s)) return false
    if(this.run?.complete) this.released = null
    this.elapsed = this.annealSeconds = 0
    return true
  }
  markFoil(s:Sample) {
    if(!this.values.gloves&&!s.history.fingerprints) {
      s.history.fingerprints=1
      this.record('event','bareFoil',s.id)
    }
  }
  take() {
    const s = super.take()
    if(s && this.run?.complete && this.run.sampleId===s.id) {
      this.released = s
      this.run.parameters.ventTempC=s.history.ventTempC??25
      this.run.parameters.airLeak=Number(s.history.airLeak??false)
      this.event = 'released'
      saveSample(s)
    }
    return s
  }
  protected apply(key:string,value:number) {
    if(key==='gasket') {
      if(this.temperature>50||this.pressure<95||this.values.cap<.85) {
        this.message='Cool and open the tube'
        return
      }
      if(this.leakRate) {
        this.leakRate=0
        this.message='Gasket replaced'
        this.record('event','faultCorrected','gasket')
      } else this.message='Gasket seated'
      return
    }
    if((key==='cap' && this.values.clamp>.5 && value>.1) ||
      (key==='boat' && this.values.cap<.85 && Math.abs(value-this.values.boat)>.01)) {
      this.message = key==='cap' ? 'Release cap clamp' : 'Open end cap'
      return
    }
    const gases=['CH4','H2','Ar']
    const gasBefore=gases.map(g=>this.flow(g)>.1)
    const sealedBefore=this.sealed&&this.values.vent<=.5
    this.message=''
    super.apply(key,value)
    if(gases.some((g,n)=>!gasBefore[n]&&this.flow(g)>.1)) {
      this.record('event','gasAdmitted',this.pressure)
      if(this.sample&&this.inserted&&(this.pressure>=1||!this.sealed)) this.sample.history.airLeak=true
    }
    if(this.temperature>200&&sealedBefore&&(!this.sealed||this.values.vent>.5)) this.notify('hotVent',this.temperature)
    if(key==='gloves' && value>0) this.event='gloves'
    if(key==='pump'&&value>.5&&this.sealed&&!this.values.vent&&this.pressure>=1) this.notify('pumpDown',this.pressure)
  }
  readout() {
    const sample=this.sample??this.released
    const status=sample?.history.airLeak?'Oxidised copper':this.elapsed>0&&!this.run?.complete?'Growing':this.temperature>200?'Hot tube':'Ready'
    return ['CVD',this.message || status]
  }
  checklist() {
    const v=this.values
    const run=this.run?.sampleId===(this.sample??this.released)?.id?this.run:null
    const started=run?.parameters
    const finished=!!run?.complete
    return [
      check('gloves','Wear gloves',v.gloves),
      check(this.sample?'boat':'stock','Load copper boat',this.sample||finished),
      check('boat','Insert boat fully',this.inserted||finished),
      check('cap','Seal and clamp',this.sealed||(started&&started.cap<.1&&started.clamp>.5)),
      check('pump','Evacuate tube',this.pressure<1||(started&&started.pressureKPa<1)),
      check('cylinderH2','Set carrier gas',(this.flow('H2')>0&&this.flow('Ar')>0)||(started&&started.meanHydrogenSccm>0&&started.Ar>0)),
      check('setpoint','Heat to setpoint',(v.setpoint>=900&&this.temperature>=v.setpoint-3)||(started&&started.meanTemperatureC>=started.setpoint-3&&started.setpoint>=900)),
      check('valveH2','Anneal in hydrogen',this.annealSeconds>=300||this.sample?.history.annealed||this.released?.history.annealed),
      check('valveCH4','Grow graphene film',finished),
      check('lid','Cool below 200°C',finished&&this.temperature<200),
      check('vent','Vent and unload',this.released)
    ]
  }
  tick(dt:number) {
    const v=this.values, s=this.sample
    const methane=this.flow('CH4'), hydrogen=this.flow('H2'), argon=this.flow('Ar')
    const gas=methane+hydrogen+argon
    const venting=v.vent>.5 || !this.sealed
    const pumping=!venting && v.pump>.5
    const base=.035+gas*.003+this.leakRate
    const targetPressure=pumping?base:venting?101.3:Math.min(101.3,this.pressure+gas*.025*dt)
    const tau=pumping?8.4:venting?3.8:1
    const gasOnSample=!!s&&this.inserted&&gas>.1
    if(s&&gasOnSample&&((!this.gasActive&&this.pressure>1)||venting)) s.history.airLeak=true
    this.gasActive=gasOnSample
    if(s && this.inserted && venting && this.temperature>200) {
      s.history.ventTempC=Math.max(s.history.ventTempC??25,this.temperature)
      if(s.kind==='graphene-on-Cu'&&!s.history.airLeak) s.label='Heat-oxidised foil'
    }
    this.pressure=targetPressure+(this.pressure-targetPressure)*Math.exp(-dt/tau)
    if(this.pressure<1 && !this.pumpNotice) {
      this.pumpNotice=true
      if(this.run?.complete!==false) this.event='vacuum'
    }
    if(!pumping) this.pumpNotice=false
    const targetTemperature=v.lid>.25?25:v.setpoint
    this.temperature += targetTemperature>this.temperature
      ? Math.min(targetTemperature-this.temperature,25/60*dt)
      : (targetTemperature-this.temperature)*(1-Math.exp(-dt/(v.lid>.25?125:420)))

    if(s && s.kind==='copper' && this.inserted && methane<.1 && hydrogen>=5 && this.temperature>=900 &&
      this.temperature>=v.setpoint-3 && this.pressure<2 && this.sealed) {
      const before=this.annealSeconds
      this.annealSeconds+=dt
      s.history.annealed=this.annealSeconds>=300
      if(before<300 && s.history.annealed) this.event='annealed'
    }

    if(methane>.1 && this.inserted && s?.kind==='copper' && this.run?.sampleId!==s.id) {
      this.elapsed=0
      this.growthTemperature=this.methaneDose=this.hydrogenDose=0
      this.recorded=-1
      this.start('Surface coverage','%',[0,v.minutes])
      this.run!.parameters={...v,startingTemperatureC:this.temperature,pressureKPa:this.pressure}
    }
    const run=this.run
    if(!run || !s || run.sampleId!==s.id) return
    if(run.complete) {
      if(venting) s.coverage=sampleCoverage(s.history)
      return
    }
    const duration=run.parameters.minutes*60
    const step=methane>.1&&this.inserted?Math.min(duration-this.elapsed,dt):0
    if(step>0) {
      this.elapsed+=step
      this.growthTemperature+=this.temperature*step
      this.methaneDose+=methane*step
      this.hydrogenDose+=hydrogen*step
      Object.assign(s.history,{time_min:this.elapsed/60,growthC:this.growthTemperature/this.elapsed,
        ch4_sccm:this.methaneDose/this.elapsed,h2_sccm:this.hydrogenDose/this.elapsed})
    }
    s.coverage=sampleCoverage(s.history)
    const over=step===0||this.elapsed>=duration
    if(this.recorded<0) {run.points.push({x:0,y:0});this.recorded=0}
    if(this.elapsed>this.recorded && (this.elapsed-this.recorded>=4 || over)) {
      run.points.push({x:this.elapsed/60,y:s.coverage*100})
      this.recorded=this.elapsed
    }
    if(over) {
      run.domain=[0,Math.max(1/60,this.elapsed/60)]
      Object.assign(run.parameters,{meanTemperatureC:s.history.growthC,meanMethaneSccm:s.history.ch4_sccm,meanHydrogenSccm:s.history.h2_sccm,annealed:Number(s.history.annealed),airLeak:Number(s.history.airLeak??false)})
      s.kind='graphene-on-Cu'
      s.label=s.history.airLeak?'Oxidised copper':'Graphene on copper'
      this.finish(s.coverage*100)
      saveSample(s)
    }
  }
}
