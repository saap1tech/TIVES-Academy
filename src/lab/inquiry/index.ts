export type Script = {
  elicit:string, observe:string, feature:string, contrast:string,
  partial:string, full:string, transfer:string, misconceptions?:[RegExp,string][]
}

export const inquiry:Record<string,Script>={
  cvd:{
    elicit:'How will coverage change over time?',observe:'Why did the needle stop above zero?',
    feature:'Where does your trace begin to flatten?',contrast:'What changes between 8 and 24 minutes?',
    partial:'What happens when exposed copper runs out?',full:'Domains grow and merge until little exposed copper remains.',
    transfer:'What would change at 1040 °C?',misconceptions:[[/linear|constant rate/i,'Does equal time always add equal coverage?'],[/oxid|air leak/i,'What did the gauge show before gas?']]
  },
  raman:{
    elicit:'Which band will be tallest?',observe:'What changes as focus passes its optimum?',
    feature:'How tall is 2D compared with G?',contrast:'How does reference foil compare with yours?',
    partial:'What might cause a stronger defect band?',full:'The D band strengthens with defects. Multilayer patches lower 2D/G.',
    transfer:'What would twice the accumulations change?',misconceptions:[[/focus.*shift|shift.*focus/i,'Did focus change height or band position?']]
  },
  xrd:{
    elicit:'Will larger domains change width or angle?',observe:'What sets the scatter between adjacent points?',
    feature:'Where is the (101) half-height crossing?',contrast:'What changes after leveling the same powder?',
    partial:'What determines angle if plane spacing stays fixed?',full:'Larger coherent domains narrow peaks. Sample height can shift them.',
    transfer:'What would ball milling do to width?',misconceptions:[[/bigger|larger|size|crystallite/i,'If spacing stays fixed, what sets angle?']]
  },
  ald:{
    elicit:'What happens when cycle count doubles?',observe:'What changes during each purge?',
    feature:'How evenly does the QCM thickness grow?',contrast:'How do short and long pulses compare?',
    partial:'What happens when surface sites fill?',full:'Saturated surface reactions add a nearly constant thickness per cycle.',
    transfer:'What would halving the purge change?'
  },
  sem:{
    elicit:'Will magnification change measured diameters?',observe:'What does the scale bar represent?',
    feature:'Where do your diameter measurements cluster?',contrast:'How do two magnifications compare?',
    partial:'What does the scale bar correct for?',full:'Magnification changes the field of view. Calibrated diameters remain comparable.',
    transfer:'How would you sample more fairly?'
  },
  ftir:{
    elicit:'Which dip deepens with more water?',observe:'Why collect an empty-crystal background?',
    feature:'What happens near 3420 cm⁻¹?',contrast:'How does clamp torque change the dips?',
    partial:'What does lower transmission imply about absorption?',full:'OH groups absorb near 3420 cm⁻¹. Their absorption lowers transmission.',
    transfer:'What would more scans change?'
  },
  uvvis:{
    elicit:'Which way will the absorption edge move?',observe:'Why measure a white reference first?',
    feature:'Where does your Tauc tangent meet zero?',contrast:'How do the two powder edges compare?',
    partial:'How are photon energy and wavelength related?',full:'A larger band gap puts the absorption edge at shorter wavelength.',
    transfer:'Where would a 3.1 eV edge land?'
  },
  solar:{
    elicit:'What will one shaded substring change?',observe:'Where does power peak during the sweep?',
    feature:'How far did the power peak fall?',contrast:'How does full illumination compare with shade?',
    partial:'What current can series-connected cells share?',full:'A shaded substring limits series current until its bypass conducts.',
    transfer:'How would shade across every substring compare?'
  },
  wind:{
    elicit:'What if the wind speed doubles?',observe:'Where does the curve first leave zero?',
    feature:'How does power change near rated speed?',contrast:'How do 5 and 10 m/s compare?',
    partial:'How does cubing a speed ratio help?',full:'Below rated speed, doubling speed gives eight times the power at fixed efficiency.',
    transfer:'What happens above 11 m/s?'
  },
  battery:{
    elicit:'How will higher current change voltage?',observe:'Why does voltage drop under load?',
    feature:'How far apart are the voltage plateaus?',contrast:'How does 0.5 C compare with 4 C?',
    partial:'How does current change internal voltage loss?',full:'Greater current increases internal voltage losses at the same discharged capacity.',
    transfer:'What if the load is disconnected?'
  },
  thermal:{
    elicit:'How will insulation change cooling?',observe:'What temperature bounds the cooling curve?',
    feature:'Where is cooling fastest?',contrast:'How does the bare tank compare?',
    partial:'What drives heat transfer across the jacket?',full:'Insulation lowers heat transfer and slows the approach to ambient temperature.',
    transfer:'How would a colder room change cooling?'
  }
}
