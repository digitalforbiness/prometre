import {isDetailed,DETAILED_VERSION,detailedSource} from './detailed-model.js';
import {profileOf,profileBaseFields,dimensionLabel,profileFieldLabels,profileQuestions,profileIssues,profileColor} from './catalog.js?v=families-20261108';
import {PVC70_COLORS,windowColor} from './colors.js?v=families-20261108';
import {isRenovation, isTotalRemoval, isLinedTotalRemoval, linedRemovalFields, LINED_REMOVAL_CHOICES, totalRemovalFields, TOTAL_REMOVAL_CHOICES, renovationFields, RENOVATION_CHOICES} from './renovation.js?v=families-20261108';
import {CONFIG, reference, familyOf, configuration, PVC70_RANGES, PVC70_DEPTHS} from './model.js?v=families-20261108';

export const ORDER_FIELDS = Object.freeze({
  company: 'Entreprise commanditaire', companyAddress: 'Adresse de facturation',
  contact: 'Contact / métreur', companyPhone: 'Téléphone du contact', companyEmail: 'E-mail du contact',
  supplier: 'Destinataire usine', account: 'Code client usine', deliveryDate: 'Livraison souhaitée',
  deliveryAddress: 'Adresse de livraison', factoryNotes: 'Observations destinées à l’usine'
});
export const PRODUCT_FIELDS = Object.freeze({
  typeCode:'Code usine du type de menuiserie', frameRef:'Référence du dormant / épaisseur',
  sillRef:'Référence de l’appui', glazingRef:'Référence et composition du vitrage',
  hardwareRef:'Ferrage et poignée', finishRef:'Finition', fixingRef:'Fixations / préperçage',
  interiorTrim:'Habillages intérieurs ou « Sans »', exteriorTrim:'Habillages extérieurs ou « Sans »'
});
const ORDER_DEFAULTS = {...Object.fromEntries(Object.keys(ORDER_FIELDS).map(key=>[key,''])),supplier:CONFIG.supplier, deliveryMode:'company', pilotConfirmed:false};
export const PILOT_CONFIGURATION = 'PVC 60 blanc, fenêtre rectangulaire 2 vantaux, dormant neuf, pose A en applique avec doublage ; sans volet roulant, store, persiennes, petits bois, soubassement, serrure, imposte ou allège fixe.';

export function productFields(p,m){if(isDetailed(p))return {...(profileOf(p)?profileBaseFields(p):PRODUCT_FIELDS),...(p.family==='pvc70'?{range:'Gamme PVC 70'}:{}),...profileFieldLabels(p,m)};if(profileOf(p))return {...profileBaseFields(p),...profileFieldLabels(p,m)};if(isLinedTotalRemoval(p))return {...PRODUCT_FIELDS,range:'Gamme PVC 70',...linedRemovalFields(m)};if(isTotalRemoval(p))return {...PRODUCT_FIELDS,range:'Gamme PVC 70',...totalRemovalFields(m)};if(isRenovation(p))return {...PRODUCT_FIELDS,range:'Gamme PVC 70',...renovationFields(m)};return familyOf(p)==='pvc70'?{...PRODUCT_FIELDS,range:'Gamme PVC 70',frameDepth:'Épaisseur totale du dormant (mm)'}:PRODUCT_FIELDS;}
export function ensureOrderData(p) {
  p.order = {...ORDER_DEFAULTS,supplier:profileOf(p)?.supplier || CONFIG.supplier,...p.order};
  p.pdfHistory ||= [];
  for(const w of p.windows){if(profileOf(p))w.productFamily=p.family;else delete w.productFamily;w.manufacturing = {...Object.fromEntries(Object.keys(productFields(p,w.manufacturing)).map(key=>[key,''])),...w.manufacturing};if(isDetailed(p))w.manufacturing.specVersion=DETAILED_VERSION;}
  return p;
}
export function deliveryAddress(p) {
  const o={...ORDER_DEFAULTS,...p.order};
  return o.deliveryMode==='site'?p.site.address:o.deliveryMode==='company'?o.companyAddress:o.deliveryAddress;
}
export function orderMissing(p) {
  const o={...ORDER_DEFAULTS,...p.order}; const missing=[];
  for(const key of ['company','companyAddress','contact','companyPhone','companyEmail','supplier','account','deliveryDate']) {
    if(!String(o[key]).trim())missing.push({key,label:ORDER_FIELDS[key]});
  }
  if(o.companyEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.companyEmail))missing.push({key:'companyEmail',label:'E-mail du contact à corriger'});
  if(!deliveryAddress(p)?.trim())missing.push({key:'deliveryAddress',label:'Adresse de livraison'});
  if(!o.pilotConfirmed)missing.push({key:'pilotConfirmed',label:'Configuration du parcours pilote à confirmer'});
  p.windows.forEach((w,i)=>Object.entries(productFields(p,w.manufacturing)).forEach(([key,label])=>{
    if(isDetailed(p) && profileQuestions(p,w.manufacturing).some(q=>q.key===key))return;
    if(!w.manufacturing?.[key]?.trim())missing.push({key,windowId:w.id,label:`Repère ${reference(i)} : ${label}`});
  }));
  if(!isDetailed(p) && familyOf(p)==='pvc70')for(const [i,w] of p.windows.entries()){
    if(!PVC70_COLORS.includes(windowColor(w)))missing.push({key:'color',windowId:w.id,label:`Repère ${reference(i)} : coloris PVC 70 à choisir`});
    if(!PVC70_RANGES.includes(w.manufacturing?.range))missing.push({key:'range',label:`Repère ${reference(i)} : gamme PVC 70 à choisir`});
    if(!isRenovation(p) && !isTotalRemoval(p) && !isLinedTotalRemoval(p) && !PVC70_DEPTHS.includes(w.manufacturing?.frameDepth))missing.push({key:'frameDepth',label:`Repère ${reference(i)} : épaisseur PVC 70 à choisir`});
  }
  if(!isDetailed(p) && isRenovation(p))for(const [i,w] of p.windows.entries())for(const key of Object.keys(renovationFields(w.manufacturing))){
    if(w.manufacturing?.[key]?.trim() && !RENOVATION_CHOICES[key].includes(w.manufacturing[key]))missing.push({key,windowId:w.id,label:`Repère ${reference(i)} : ${renovationFields(w.manufacturing)[key]} à choisir`});
  }
  if(!isDetailed(p) && isTotalRemoval(p))for(const [i,w] of p.windows.entries())for(const key of Object.keys(totalRemovalFields(w.manufacturing))){
    const values=TOTAL_REMOVAL_CHOICES[key] || RENOVATION_CHOICES[key];
    if(w.manufacturing?.[key]?.trim() && !values.includes(w.manufacturing[key]))missing.push({key,windowId:w.id,label:`Repère ${reference(i)} : ${totalRemovalFields(w.manufacturing)[key]} à choisir`});
  }
  if(!isDetailed(p) && isLinedTotalRemoval(p))for(const [i,w] of p.windows.entries())for(const key of Object.keys(linedRemovalFields(w.manufacturing))){
    const values=LINED_REMOVAL_CHOICES[key] || RENOVATION_CHOICES[key];
    if(values && w.manufacturing?.[key]?.trim() && !values.includes(w.manufacturing[key]))missing.push({key,windowId:w.id,label:`Repère ${reference(i)} : ${linedRemovalFields(w.manufacturing)[key]} à choisir`});
  }
  missing.push(...profileIssues(p));
  return missing;
}
export function orderContent(p) {
  const o={...ORDER_DEFAULTS,...p.order};
  return {
    reference:p.site.reference,
    configuration:configuration(p),
    ...(profileOf(p) || isDetailed(p)?{family:p.family || 'pvc60',familyLabel:profileOf(p)?.label || (p.family==='pvc70'?'PVC 70':'PVC 60'),source:profileOf(p)?.source || detailedSource(p)}:{}),
    ...(isDetailed(p)?{questionnaireVersion:DETAILED_VERSION}:{}),
    order:{...Object.fromEntries(Object.keys(ORDER_FIELDS).map(key=>[key,o[key]])),deliveryMode:o.deliveryMode,deliveryAddress:deliveryAddress(p),pilotConfirmed:o.pilotConfirmed},
    lines:p.windows.map((w,i)=>({repere:reference(i),...(isDetailed(p)?{dimensionLabel:dimensionLabel(p,w),color:profileOf(p) || p.family!=='pvc70'?profileColor(p,w):windowColor(w),source:detailedSource(p,w.manufacturing),fieldLabels:productFields(p,w.manufacturing),factorySketches:structuredClone(w.factorySketches || [])}:{}),...(profileOf(p)?{color:profileColor(p,w),dimensionLabel:dimensionLabel(p,w),...(profileOf(p).kind==='shutter' && /^\d+$/.test(w.manufacturing?.leafCount || '')?{totalLeaves:Number(w.manufacturing.leafCount)*Number(w.quantity)}:{})}:{}),...(familyOf(p)==='pvc70' && windowColor(w)!=='Blanc'?{color:windowColor(w)}:{}),quantity:w.quantity,height:w.height,width:w.width,sill:w.sill,opening:w.opening,ventilation:w.ventilation,ventSide:w.ventilation==='none'?'':w.ventSide,manufacturing:{...Object.fromEntries(Object.keys(productFields(p,w.manufacturing)).map(key=>[key,w.manufacturing?.[key] || ''])),...(isDetailed(p)?{specVersion:DETAILED_VERSION}:{})}})),
    missing:orderMissing(p).map(item=>item.label)
  };
}
export function orderSignature(p) {return JSON.stringify(orderContent(p));}
export function orderSnapshot(p,version,createdAt=new Date().toISOString()) {
  return {...orderContent(p),version,createdAt,documentId:`CU-${p.site.reference}-V${String(version).padStart(3,'0')}`,status:'Document de travail - à valider',template:profileOf(p)?`prometre-${p.family}-v1`:isLinedTotalRemoval(p)?'prometre-pvc70-total-removal-lined-v1':isTotalRemoval(p)?'prometre-pvc70-total-removal-v1':isRenovation(p)?'prometre-pvc70-renovation-v1':`prometre-${familyOf(p)}-v1`};
}
export function nextVersion(p) {return Math.max(0,...(p.pdfHistory || []).map(item=>Number(item.version)||0))+1;}
export function pdfFilename(snapshot) {
  return `${snapshot.documentId.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]/g,'-')}.pdf`;
}
