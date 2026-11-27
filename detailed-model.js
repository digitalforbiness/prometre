import belmLimits from './belm-limits.json' with {type:'json'};
import registry from './detailed-catalog.json' with {type:'json'};
export const DETAILED_VERSION='extended-20261108';
export const isDetailed=p=>p?.questionnaireVersion===DETAILED_VERSION;
export const allDetailedQuestions=p=>registry.families[p.family || 'pvc60']?.fields || [];
export const detailedProfile=p=>registry.families[p.family || 'pvc60'];
export const detailedQuestions=(p,m={})=>isDetailed(p)?(detailedProfile(p)?.fields || []).filter(q=>(p.family!=='rolling-flo' || !m.specSupply || m.specSupply==='Volet complet' || ['specSupply','specFloComponents','specFactoryNotes','specReferenceReview','specFloAction','specExtensia','specExtensiaIdentity',...(m.specSupply==='Tablier seul'?['specFloBlade']:[])].includes(q.key)) && (!q.when || Object.entries(q.when).every(([key,values])=>values.includes(m[key])))).map(q=>['specHeightBasis','specWidthBasis'].includes(q.key)?{...q,options:detailedProfile(p)?.variants?.find(v=>v.value===m.specPose)?.measurementBases || q.options}:q):[];
export const detailedLabels=(p,m={})=>Object.fromEntries(detailedQuestions(p,m).map(q=>[q.key,q.label]));
export function activateDetailed(p){p.questionnaireVersion=DETAILED_VERSION;p.installation='applique';if(p.order)p.order.pilotConfirmed=false;for(const w of p.windows){w.manufacturing ||= {};w.manufacturing.specVersion=DETAILED_VERSION;w.reviewed=false;}return p;}
export function detailedSource(p,m={}){return detailedProfile(p)?.variants?.find(v=>v.value===m.specPose)?.source || detailedProfile(p)?.sources?.[0] || '';}
export function needsFactorySketch(p,w){if(!isDetailed(p))return false;const m=w.manufacturing || {};return ['Châssis composé'].includes(m.specProduct) || ['Trapèze','Autre forme selon croquis'].includes(m.specShape) || m.specCompound==='Imposte et allège fixe' || m.specAssembly==='Composition multiple selon croquis' || m.specALUModel==='NATALIA personnalisable';}
export function manualJointLengths(w){const m=w.manufacturing || {};return m.specVersion===DETAILED_VERSION && m.specShape && m.specShape!=='Rectangulaire';}
export function fabricationDimensions(w){const m=w.manufacturing || {};return m.specVersion===DETAILED_VERSION?{height:m.specHeightBasis==='Fabrication'?w.height:m.specFabricationHeight,width:m.specWidthBasis==='Fabrication'?w.width:m.specFabricationWidth}:{height:w.height,width:w.width};}
export function detailedIssues(p){
 if(!isDetailed(p))return [];
 const result=[],issue=(w,key,label)=>result.push({key,windowId:w.id,label});
 for(const [i,w] of p.windows.entries()){
  const m=w.manufacturing || {},prefix=`Repère ${i+1} : `;
  for(const q of detailedQuestions(p,m)){
   const value=String(m[q.key] || '').trim();
   if(q.required!==false && !value)issue(w,q.key,prefix+q.label+' à renseigner.');
   if(value && q.options && !q.options.includes(value))issue(w,q.key,prefix+q.label+' : choisir une valeur proposée.');
   if(value && q.number){const number=Number(value.replace(',','.')),integer=Number.isSafeInteger(number);if(!/^\d+(?:[.,]\d+)?$/.test(value) || !Number.isFinite(number) || (q.number==='nonnegativeInteger'?number<0 || !integer:q.number==='week'?number<1 || number>53 || !integer:q.number==='positiveNumber'?number<=0:number<=0 || !integer))issue(w,q.key,prefix+q.label+' : valeur numérique hors domaine.');}
  }
  if(m.specReferenceReview!=='Devis et références vérifiés avec le fabricant')issue(w,'specReferenceReview',prefix+'références et compatibilités à vérifier avec le fabricant.');
  if(needsFactorySketch(p,w) && !w.factorySketches?.length)issue(w,'factorySketches',prefix+'joindre un croquis coté explicitement destiné à l’usine.');
  if(p.family==='pvc60' && m.specPvcColor?.startsWith('Laquage') && !/^\d{4}$/.test(m.specPvcRAL || ''))issue(w,'specPvcRAL',prefix+'RAL extérieur à quatre chiffres requis.');
  if(p.family==='mixte' && m.specProduct==='Coulissant' && m.range!=='GAEL')issue(w,'range',prefix+'les coulissants mixtes relèvent de la gamme GAEL.');
  if(p.family==='mixte' && m.range==='GAEL' && m.specProduct!=='Coulissant')issue(w,'specProduct',prefix+'la gamme GAEL correspond aux coulissants.');
  if(p.family==='rolling-flo'){
   const max={'XS 35':2500,S40:2800,L42:3200,XL42:3800,XXL55:4500,'S40 TH':2800,'PVC 40':1600}[m.specFloBlade];
   if(max && m.widthBasis==='Exécution' && Number(w.width)>max)issue(w,'specFloBlade',prefix+`largeur supérieure au maximum ${max} mm documenté pour ${m.specFloBlade}.`);
  }
  if(p.family==='entry-belm' && m.specAssembly==='Porte seule' && belmLimits[m.modelRef]){const limits=belmLimits[m.modelRef];for(const [axis,label] of [['height','hauteur'],['width','largeur']]){const n=belmDosDimensions(w)?.[axis],mins=limits[axis+'Min'];if(n===undefined){issue(w,'specBelmBasis',prefix+'conversion BEL’M dormant réduit : formules contradictoires, arbitrage Marcel requis.');continue;}if(n<Math.min(...mins) || n>limits[axis+'Max'])issue(w,axis,prefix+`${label} hors limites du modèle ${m.modelRef} dans le tarif fourni.`);else if(n<Math.max(...mins))issue(w,axis,prefix+`${label} dans l’intervalle des deux minima du tarif : arbitrage Marcel requis.`);}}
  if(p.family==='entry-belm' && m.specBelmFrame==='Recouvrement' && !['Tableau','Passage dormant existant — jeux non déduits'].includes(m.specBelmBasis))issue(w,'specBelmBasis',prefix+'dormant de recouvrement : cotes tableau ou passage uniquement.');
  if(p.family==='shutter-fpee' && m.poseMode==='Précadre aluminium' && m.specPreframe!=='Avec')issue(w,'specPreframe',prefix+'la pose sur précadre impose le précadre.');
  if(p.family==='garage-gypass' && m.windowsOption==='Avec'){
   const cells=(m.specWindowCells || '').split(';').map(s=>s.trim()).filter(Boolean);
   if(cells.length!==Number(m.windowQuantity) || new Set(cells).size!==cells.length)issue(w,'specWindowCells',prefix+'indiquer une position distincte pour chaque hublot, séparée par un point-virgule.');
  }
  if(['shutter-fpee','shutter-ehret'].includes(p.family) && m.specShutterBasis==='Tableau / maçonnerie'){
   const hs=[m.specMeasureLeftHeight,m.specMeasureRightHeight].map(Number),ws=[m.specMeasureTopWidth,m.specMeasureMiddleWidth,m.specMeasureBottomWidth].map(Number);
   if(hs.every(n=>n>0) && Number(w.height)!==Math.min(...hs))issue(w,'height',prefix+'retenir la plus petite des deux hauteurs tableau.');
   if(ws.every(n=>n>0) && Number(w.width)!==Math.min(...ws))issue(w,'width',prefix+'retenir la plus petite des trois largeurs tableau.');
  }
 }
 return result;
}
export function floFixingCount(w){if(w.manufacturing?.specVersion!==DETAILED_VERSION || w.manufacturing?.specSupply!=='Volet complet')return null;const h=Number(w.height);if(!Number.isInteger(h))return null;return [[500,1100,4],[1101,1500,6],[1501,1900,8],[1901,2300,10],[2301,2800,12],[2801,3000,14]].find(([lo,hi])=>h>=lo && h<=hi)?.[2] ?? null;}

export function clearInactiveDetailed(p,w){if(!isDetailed(p))return;for(let pass=0;pass<3;pass++){const active=new Set(detailedQuestions(p,w.manufacturing).map(q=>q.key));for(const q of allDetailedQuestions(p))if(!active.has(q.key) || detailedQuestions(p,w.manufacturing).some(v=>v.key===q.key && v.options && w.manufacturing[q.key] && !v.options.includes(w.manufacturing[q.key])))delete w.manufacturing[q.key];}}

export function belmDosDimensions(w){const m=w.manufacturing || {},h=Number(w.height),l=Number(w.width);if(m.specBelmBasis==='Dos de dormant')return {height:h,width:l};if(m.specBelmFrame==='Réduit ALU 80')return undefined;return m.specBelmBasis==='Tableau'?{height:h+47.5,width:l+95}:m.specBelmBasis==='Hors tout ailes comprises'?{height:h-15,width:l-30}:m.specBelmBasis==='Passage dormant existant — jeux non déduits'?{height:h-5,width:l-10}:undefined;}
