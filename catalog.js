import {isDetailed,detailedQuestions,detailedIssues} from './detailed-model.js';
import profiles from './catalog.json' with {type:'json'};
export const CATALOG=Object.freeze(profiles);
export const profileOf=p=>CATALOG[p.family];
export const profileQuestions=(p,m={})=>{const base=(profileOf(p)?.fields || []).filter(q=>(!isDetailed(p) || !['factoryOptions','manualMechanism'].includes(q.key)) && !(isDetailed(p) && p.family==='rolling-flo' && m.specSupply && m.specSupply!=='Volet complet' && !['heightBasis','widthBasis','bladeColor','finalBladeColor','guidesRef'].includes(q.key)) && !(isDetailed(p) && m.specPose?.includes('dormant rénovation') && ['frameProfile','frameDepth'].includes(q.key)) && (!q.when || Object.entries(q.when).every(([key,values])=>values.includes(m[key]))));return [...new Map([...base,...detailedQuestions(p,m)].map(q=>[q.key,q])).values()];};
export const profileFieldLabels=(p,m={})=>Object.fromEntries(profileQuestions(p,m).map(q=>[q.key,q.label]));
export function profileColor(p,w){
 const m=w.manufacturing || {};
 if(isDetailed(p) && (p.family || 'pvc60')==='pvc60')return m.specPvcColor?.startsWith('Laquage')?`${m.specPvcColor} / RAL ${m.specPvcRAL || '?'}`:m.specPvcColor || 'À préciser';
 if(['shutter','garage'].includes(profileOf(p)?.kind))return m.colorOutside || 'À préciser';
 if(profileOf(p)?.kind==='rolling')return `Tablier ${m.bladeColor || '?'} ; coffre ${m.boxColor || '?'} ; coulisses ${m.guideColor || '?'} ; lame finale ${m.finalBladeColor || '?'}`;
 if(p.family==='rfp')return m.profileColor==='Laqué face EXT RAL à préciser'?`Blanc INT / Laqué EXT ${m.lacquerRAL || 'à préciser'}`:m.profileColor || 'À préciser';
 if(p.family==='alu-authentique')return m.colorMode==='Bicolore INT blanc RAL 9210'?`Blanc RAL 9210 INT / ${m.colorOutside || 'EXT à préciser'}`:m.colorOutside || 'À préciser';
 if(p.family==='mixte')return `${m.woodSpecies || 'Bois à préciser'} / ${m.woodFinish || 'finition à préciser'} INT ; ${m.colorOutside || 'EXT à préciser'}`;
 return `${m.colorInside || 'INT à préciser'} INT / ${m.colorOutside || 'EXT à préciser'} EXT`;
}
export function profileIssues(p){
 if(!profileOf(p) && !isDetailed(p))return [];
 const result=[...detailedIssues(p)];
 for(const [i,w] of p.windows.entries()){
  const m=w.manufacturing || {};
  for(const q of profileQuestions(p,m).filter(q=>!q.key.startsWith('spec')))if(!String(m[q.key] || '').trim() || (q.options && !q.options.includes(m[q.key])))result.push({key:q.key,windowId:w.id,label:`Repère ${i+1} : ${q.label} à renseigner selon le devis`});
  if(p.family==='rfp' && m.interiorFinish==='Traditionnelle INT' && m.profileColor!=='Blanc' && !m.profileColor?.includes('Blanc INT') && m.profileColor!=='Laqué face EXT RAL à préciser')result.push({key:'interiorFinish',windowId:w.id,label:`Repère ${i+1} : la finition traditionnelle RFP exige une face intérieure blanche.`});
  for(const key of ['leafCount','windowQuantity','wicketWidth','lintelHeight','sideLeft','sideRight','ceilingDepth'])if(m[key]!==undefined && profileQuestions(p,m).some(q=>q.key===key) && (!/^\d+$/.test(m[key]) || Number(m[key])<=0))result.push({key,windowId:w.id,label:`Repère ${i+1} : ${key} doit être un entier positif.`});
  if(m.wicket==='Avec' && Number(m.wicketWidth)>890)result.push({key:'wicketWidth',windowId:w.id,label:`Repère ${i+1} : passage de portillon supérieur à 890 mm.`});
  if(p.family==='mixte' && m.woodFinish && m.woodSpecies && m.woodFinish!=='Prépeint non verni' && !m.woodFinish.startsWith(m.woodSpecies))result.push({key:'woodFinish',windowId:w.id,label:`Repère ${i+1} : la finition ne correspond pas à l’essence de bois.`});
 }
 return result;
}
export function clearInactiveProfileFields(p,w){
 const allowed=new Set(profileQuestions(p,w.manufacturing).map(q=>q.key));
 for(const q of profileOf(p)?.fields || [])if(!allowed.has(q.key))delete w.manufacturing[q.key];
}
export const nonWindowProfile=p=>Boolean(profileOf(p) && profileOf(p).kind!=='window');
export const profileBaseFields=p=>['shutter','rolling','garage'].includes(profileOf(p)?.kind)?{typeCode:'Code usine du produit',finishRef:'Finition selon devis',fixingRef:'Fixations usine selon devis',interiorTrim:'Habillages intérieurs ou Sans',exteriorTrim:'Habillages extérieurs ou Sans'}:{typeCode:'Code usine du type de menuiserie',frameRef:'Référence du dormant / épaisseur',sillRef:'Référence de l’appui',glazingRef:'Référence et composition du vitrage',hardwareRef:'Ferrage et poignée',finishRef:'Finition',fixingRef:'Fixations / préperçage',interiorTrim:'Habillages intérieurs ou « Sans »',exteriorTrim:'Habillages extérieurs ou « Sans »'};
export function dimensionLabel(p,w={}){
 const kind=profileOf(p)?.kind,m=w.manufacturing || {};
 if(isDetailed(p) && (!kind || kind==='window'))return `H : ${m.specHeightBasis || 'à préciser'} / L : ${m.specWidthBasis || 'à préciser'}`;
 if(isDetailed(p) && kind==='shutter')return m.specShutterBasis || 'Référentiel à préciser';
 if(kind==='shutter')return 'Cotes tableau';
 if(kind==='rolling')return `H : ${m.heightBasis || 'référentiel à préciser'} / L : ${m.widthBasis || 'référentiel à préciser'}`;
 if(kind==='garage')return 'Cotes de commande souhaitées';
 if(p.family==='entry-belm')return isDetailed(p)?m.specBelmBasis || 'Référentiel à préciser':'Dos de dormant, ailes non comprises';
 return 'Cotes de fabrication';
}
