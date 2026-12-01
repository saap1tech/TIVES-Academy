export const labs = [
  ['cvd','Graphene CVD','Deposition','hex'],
  ['ald','Atomic layer deposition','Deposition','layers'],
  ['raman','Raman spectroscopy','Characterization','peaks'],
  ['xrd','X-ray diffraction','Characterization','peaks'],
  ['sem','SEM morphology','Characterization','dots'],
  ['ftir','FTIR spectroscopy','Characterization','wave'],
  ['uvvis','UV–Vis spectroscopy','Characterization','wave'],
  ['solar','Solar module','Energy','sun'],
  ['wind','Wind tunnel','Energy','wind'],
  ['battery','Battery discharge','Energy','battery'],
  ['thermal','Thermal storage','Energy','heat']
].map(([id,name,group,icon])=>({id,name,group,icon}))

export const fmt=n=>n==null?'—':Number(n.toPrecision(5)).toLocaleString('en-US',{maximumFractionDigits:4})
