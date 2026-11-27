import {isDetailed,manualJointLengths,fabricationDimensions,floFixingCount} from './detailed-model.js';
import {preparationSnapshot} from './preparation-model.js';
import {profileOf,CATALOG,nonWindowProfile} from './catalog.js?v=families-20261108';
import {isRenovation, isTotalRemoval, isAnyTotalRemoval, usesBrackets, needsCompensation, RENOVATION_CHOICES} from './renovation.js?v=families-20261108';
import {reference, projectIssues} from './model.js?v=families-20261108';
import {orderContent} from './order-model.js?v=families-20261108';

export const DOCUMENTS = Object.freeze({
  DP:{title:'Directive de pose',description:'Coordonnées, sécurité, instructions et photos par repère, copie du bon de commande.'},
  FPC:{title:'Fiche de préparation de chantier',description:'Matériel, menuiseries et fournitures, avec contrôles PDF remplissables.'},
  CO:{title:'Besoins en consommables',description:'Quantités regroupées par produit, référence, fournisseur, couleur et unité.'},
  CC:{title:'Besoins complémentaires',description:'Tasseaux, matériaux et autres approvisionnements pour le chantier.'},
  PL:{title:'Information planning',description:'Durée d’équipe et charge en heures-personnes pour la pose des fenêtres.'}
});
export const POSE_DEFAULTS={safety:'',handling:'',tools:'',instructions:'',purchaseNotes:'',supplier:'',hours:'',teamSize:'2'};
export const LINE_POSE_DEFAULTS={support:'',removal:'',disposal:'',instructions:'',fixingRef:'',anchorRef:'',fixings:'',band:'',bandRef:'',bandMargin:'',silicone:'',siliconeRef:'',siliconeColor:'',siliconeYield:'',siliconeSides:'perimeter',acrylic:'',acrylicRef:'',acrylicColor:'',acrylicYield:'',acrylicSides:'perimeter',wood:'',woodRef:'',woodSides:[],materials:[]};
const blank=value=>!String(value??'').trim();
export const validNumber=(value,{integer=false,zero=false}={})=>!blank(value) && /^\d+(?:[.,]\d+)?$/.test(String(value)) && Number.isFinite(Number(String(value).replace(',','.'))) && (zero?num(value)>=0:num(value)>0) && (!integer || Number.isSafeInteger(num(value)));
export const num=value=>Number(String(value).replace(',','.'));
export function ensurePoseData(p){
  p.pose={...POSE_DEFAULTS,...p.pose};p.documentHistory ||= [];
  for(const w of p.windows)w.pose={...structuredClone(LINE_POSE_DEFAULTS),...w.pose};
  return p;
}
export function jointLength(w,sides='perimeter',kind='band'){
  if(manualJointLengths(w) || (CATALOG[w.productFamily]?.kind && CATALOG[w.productFamily].kind!=='window'))return validNumber(w.pose?.[kind+'Length'])?num(w.pose[kind+'Length']):null;
  const dims=fabricationDimensions(w);if(!validNumber(dims.height) || !validNumber(dims.width))return null;
  const h=num(dims.height)/1000,l=num(dims.width)/1000;
  return sides==='three'?2*h+l:sides==='sides'?2*h:2*h+2*l;
}
export function woodLength(w){
  if(manualJointLengths(w) || (CATALOG[w.productFamily]?.kind && CATALOG[w.productFamily].kind!=='window'))return null;
  const dims=fabricationDimensions(w);if(!validNumber(dims.height) || !validNumber(dims.width))return null;
  return [...new Set(w.pose.woodSides)].reduce((total,side)=>total+(['top','bottom'].includes(side)?num(dims.width)/1000:['left','right'].includes(side)?num(dims.height)/1000:0),0)*1.1;
}
export const fixingsFor=w=>w.pose?.fixingMode==='flo-abaque'?floFixingCount(w):validNumber(w.pose?.fixings,{integer:true})?num(w.pose.fixings):null;
export function poseIssues(p){
  const issues=[];const add=(message,windowId=null)=>issues.push({message,windowId});
  for(const [key,label] of [['safety','Sécurité et poste de travail'],['handling','Manutention'],['tools','Outillage']])if(blank(p.pose[key]))add(`${label} : renseigner les besoins ou « RAS ».`);
  if(!validNumber(p.pose.hours))add('Renseigner une durée positive en heures d’équipe pour l’ensemble de la commande.');
  if(!validNumber(p.pose.teamSize,{integer:true}))add('Renseigner un effectif entier positif.');
  for(const [i,w] of p.windows.entries()){
    const v=w.pose;const prefix=`Repère ${reference(i)} : `;const issue=message=>add(prefix+message,w.id);
    if(nonWindowProfile(p) || manualJointLengths(w)){for(const key of ['band','silicone','acrylic'])if(v[key]==='yes' && !validNumber(v[key+'Length']))issue(`longueur réelle de joint ${key} par élément à saisir en mètres, sans conversion des cotes.`);if(v.wood==='yes')issue('tasseaux : renseigner les quantités réelles comme besoins complémentaires plutôt que déduire les cotes de commande.');}
    if(isDetailed(p) && w.manufacturing?.specPose?.startsWith('Dépose totale') && v.removal!=='yes')issue('la dépose totale exige la dépose de l’existant et sa destination.');
    if(isDetailed(p) && !nonWindowProfile(p) && !manualJointLengths(w) && (['height','width'].some(k=>!validNumber(fabricationDimensions(w)[k]))))issue('cotes de fabrication validées manquantes : les cotes tableau/passage ne sont pas utilisées pour les calculs.');
    if(v.fixingMode==='flo-abaque' && (p.family!=='rolling-flo' || floFixingCount(w)===null))issue('abaque FLO hors domaine ou réservé au volet complet. Renseigner les fixations après validation fabricant.');
    if(isAnyTotalRemoval(p) && v.removal!=='yes')issue('dépose totale du dormant existant à confirmer et destination à préciser.');
    if(isRenovation(p) && w.manufacturing?.renovationPose===RENOVATION_CHOICES.renovationPose[1] && v.removal!=='yes')issue('la variante choisie prévoit la dépose du seuil ou de la traverse basse : renseigner la dépose et sa destination.');
    if((isRenovation(p) || isDetailed(p)) && needsCompensation(w.manufacturing)){if(!validNumber(v.compensationQuantity,{integer:true}))issue('nombre de cales de compensation par fenêtre à préciser.');if(blank(v.compensationRef))issue('référence des cales de compensation à préciser.');}
    for(const [key,label] of [['support','support de fixation'],['fixingRef',usesBrackets(w.manufacturing)?'référence des pattes de fixation':'référence des vis de pose']])if(blank(v[key]))issue(`${label} à préciser.`);
    if(fixingsFor(w)===null)issue('nombre de fixations par fenêtre à préciser selon l’abaque validé.');
    if(!['yes','no'].includes(v.removal))issue('dépose de l’existant à préciser.');
    if(v.removal==='yes' && blank(v.disposal))issue('destination de l’élément déposé à préciser.');
    for(const [key,label] of [['band','bande précomprimée'],['silicone','silicone'],['acrylic','joint acrylique'],['wood','tasseaux']]){
      if(!['yes','no'].includes(v[key]))issue(`besoin en ${label} à préciser.`);
    }
    if(v.band==='yes'){
      if(blank(v.bandRef))issue('référence de bande à préciser.');
      if(!['10','15'].includes(v.bandMargin))issue('marge de bande à sélectionner : 10 % ou 15 %, à confirmer avec le métier.');
    }
    for(const [key,label] of [['silicone','silicone'],['acrylic','acrylique']])if(v[key]==='yes'){
      if(blank(v[`${key}Ref`]))issue(`référence du ${label} à préciser.`);
      if(blank(v[`${key}Color`]))issue(`coloris du ${label} à préciser.`);
      if(!validNumber(v[`${key}Yield`]))issue(`rendement du ${label} en mètres par cartouche à préciser.`);
    }
    if(v.wood==='yes'){
      if(blank(v.woodRef))issue('type et section du tasseau à préciser.');
      if(!v.woodSides.length)issue('sélectionner les côtés recevant un tasseau.');
    }
    for(const material of v.materials){
      if(blank(material.label) || !validNumber(material.quantity))issue('compléter la désignation et la quantité positive de chaque besoin ajouté.');
    }
  }
  return issues;
}
function row(w,repere,kind,label,ref,quantity,unit,{color='',supplier='',calculation='',category='CO'}={}){
  return {repere,windowId:w.id,kind,label,ref:ref?.trim() || '',quantity,unit,color:color.trim(),supplier:supplier.trim(),calculation,category};
}
export function lineNeeds(w,repere,supplier=''){
  const v=w.pose,rows=[],q=validNumber(w.quantity,{integer:true})?num(w.quantity):null;
  const multiplied=n=>n===null || q===null?null:n*q;
  const brackets=usesBrackets(w.manufacturing);
  rows.push(row(w,repere,brackets?'brackets':'screws',brackets?'Pattes de fixation':'Vis de fixation',v.fixingRef,multiplied(fixingsFor(w)),'pièce',{supplier,calculation:'Nombre saisi par fenêtre × quantité de fenêtres. Abaque à vérifier.'}));
  if(!brackets && v.anchorRef.trim())rows.push(row(w,repere,'anchors','Chevilles',v.anchorRef,multiplied(fixingsFor(w)),'pièce',{supplier,calculation:'Une cheville par fixation, selon la référence renseignée.'}));
  if(v.band==='yes')rows.push(row(w,repere,'band','Bande précomprimée',v.bandRef,multiplied(['10','15'].includes(v.bandMargin) && jointLength(w)!==null?jointLength(w)*(1+num(v.bandMargin)/100):null),'m',{supplier,calculation:`${CATALOG[w.productFamily]?.kind && CATALOG[w.productFamily].kind!=='window'?'Longueur de bande saisie':'Périmètre fabrication (2H + 2L)'} + ${v.bandMargin || '?'} % × quantité.`}));
  for(const [key,label] of [['silicone','Silicone'],['acrylic','Joint acrylique']])if(v[key]==='yes'){
    const length=jointLength(w,v[`${key}Sides`],key),yieldValue=validNumber(v[`${key}Yield`])?num(v[`${key}Yield`]):null;
    rows.push(row(w,repere,key,label,v[`${key}Ref`],multiplied(length!==null && yieldValue?length/yieldValue:null),'cartouche',{supplier,color:v[`${key}Color`],calculation:`${CATALOG[w.productFamily]?.kind && CATALOG[w.productFamily].kind!=='window'?'Longueur réelle saisie':'Longueur sur cotes fabrication'} / ${yieldValue || '?'} m par cartouche × quantité. Arrondi après regroupement chantier.`}));
  }
  if(v.wood==='yes')rows.push(row(w,repere,'wood','Tasseau',v.woodRef,multiplied(v.woodSides.length?woodLength(w):null),'m',{category:'CC',calculation:'Côtés sélectionnés sur cotes fabrication + 10 % × quantité. Hors longueurs commerciales.'}));
  if(needsCompensation(w.manufacturing))rows.push(row(w,repere,'compensation',`Cales de compensation ${w.manufacturing.specCompensationThickness || w.manufacturing.compensationThickness || '?'} mm`,v.compensationRef || '',multiplied(validNumber(v.compensationQuantity,{integer:true})?num(v.compensationQuantity):null),'pièce',{category:'CC',color:`${w.manufacturing.specCompensationThickness || w.manufacturing.compensationThickness || '?'} mm`,calculation:'Nombre de cales saisi par fenêtre × quantité de fenêtres.'}));
  for(const m of v.materials)rows.push(row(w,repere,'manual',m.label || 'Besoin à préciser',m.ref,multiplied(validNumber(m.quantity)?num(m.quantity):null),m.unit,{category:m.category==='CO'?'CO':'CC',supplier:m.supplier || (m.category==='CO'?supplier:''),color:m.color || '',calculation:'Quantité saisie par fenêtre × quantité de fenêtres.'}));
  return rows;
}
function groupKey(item){
  // Unknown references stay separate: a missing identity is never treated as an interchangeable product.
  const normal=value=>String(value||'').trim().toLocaleLowerCase('fr');
  return JSON.stringify([item.category,normal(item.ref),normal(item.supplier),normal(item.color),item.unit,...(!item.ref?[item.kind,normal(item.label),item.windowId,item.repere]:[])]);
}
export function aggregateNeeds(rows){
  const groups=new Map();
  for(const item of rows){const key=groupKey(item),existing=groups.get(key);
    if(!existing)groups.set(key,{...item,rawQuantity:item.quantity,reperes:[item.repere]});
    else{existing.rawQuantity=existing.rawQuantity===null || item.quantity===null?null:existing.rawQuantity+item.quantity;if(!existing.reperes.includes(item.repere))existing.reperes.push(item.repere);}
  }
  return [...groups.values()].map(item=>({...item,quantity:item.rawQuantity===null?null:item.unit==='cartouche'?Math.ceil(item.rawQuantity-1e-10):Math.round((item.rawQuantity+Number.EPSILON)*100)/100}));
}
export function needsForProject(p){
  const lines=p.windows.map((w,i)=>({repere:reference(i),windowId:w.id,rows:lineNeeds(w,reference(i),p.pose.supplier)}));
  return {lines,consumables:aggregateNeeds(lines.flatMap(line=>line.rows.filter(row=>row.category==='CO'))),complements:aggregateNeeds(lines.flatMap(line=>line.rows.filter(row=>row.category==='CC')))};
}
function decisionIssues(p,category){
  const result=[];for(const [i,w] of p.windows.entries()){
    const keys=category==='CO'?['band','silicone','acrylic']:['wood'];
    for(const key of keys)if(!['yes','no'].includes(w.pose[key]))result.push(`Repère ${reference(i)} : besoin ${key==='band'?'en bande précomprimée':key==='silicone'?'en silicone':key==='acrylic'?'en acrylique':'en tasseaux'} non renseigné.`);
  }return result;
}
export function documentContent(p,type){
  const needs=needsForProject(p);
  if(type==='CO')return {reference:p.site.reference,client:p.site.client,date:p.site.date,rows:needs.consumables,missing:[...decisionIssues(p,'CO'),...needs.consumables.filter(row=>row.quantity===null || !row.ref || !row.supplier).map(row=>`${row.label} : quantité, référence ou fournisseur à préciser.`)]};
  if(type==='CC')return {reference:p.site.reference,client:p.site.client,rows:needs.complements,notes:p.pose.purchaseNotes,factoryNotes:p.order?.factoryNotes || '',missing:[...decisionIssues(p,'CC'),...needs.complements.filter(row=>row.quantity===null || !row.ref).map(row=>`${row.label} : quantité ou référence à préciser.`)]};
  if(type==='PL')return {reference:p.site.reference,client:p.site.client,date:p.site.date,family:profileOf(p)?.label || 'Fenêtres',hours:validNumber(p.pose.hours)?num(p.pose.hours):null,teamSize:validNumber(p.pose.teamSize,{integer:true})?num(p.pose.teamSize):null,units:p.windows.reduce((sum,w)=>sum+(validNumber(w.quantity,{integer:true})?num(w.quantity):0),0)};
  const common={reference:p.site.reference,site:structuredClone(p.site),company:p.order?.company || '',contact:p.order?.contact || '',pose:structuredClone(p.pose),order:orderContent(p),needs,missing:poseIssues(p).map(item=>item.message)};
  if(type==='DP')return {...common,windows:p.windows.map((w,i)=>({repere:reference(i),room:w.room,height:w.height,width:w.width,quantity:w.quantity,photos:structuredClone(w.photos),pose:structuredClone(w.pose)}))};
  if(type==='FPC')return p.preparation?{...common,preparation:preparationSnapshot(p)}:common;
  throw new Error('Type de document inconnu.');
}
export const documentSignature=(p,type)=>JSON.stringify(documentContent(p,type));
export function documentSnapshot(p,type,version,createdAt=new Date().toISOString()){
  return {...documentContent(p,type),type,title:DOCUMENTS[type].title,version,createdAt,documentId:`${type}-${p.site.reference}-V${String(version).padStart(3,'0')}`,status:'Document de travail - à valider'};
}
export function nextDocumentVersion(p,type){return Math.max(0,...p.documentHistory.filter(item=>item.type===type).map(item=>item.version))+1;}
export function periodConsumables(projects,from,to){
  if(!from || !to || from>to)throw new Error('Renseignez une période de pose valide.');
  const selected=projects.filter(p=>p.site.date && p.site.date>=from && p.site.date<=to);
  const rows=selected.flatMap(p=>needsForProject(p).lines.flatMap(line=>line.rows.filter(row=>row.category==='CO').map(row=>({...row,repere:`${p.site.reference} / ${row.repere}`,windowId:`${p.id}/${row.windowId}`}))));
  return {from,to,missing:selected.flatMap(p=>[...projectIssues(p,projects).map(item=>item.message),...documentContent(p,'CO').missing].map(message=>`${p.site.reference} / ${message}`)),projects:selected.map(p=>({reference:p.site.reference,date:p.site.date})),rows:aggregateNeeds(rows),undated:projects.filter(p=>!p.site.date).map(p=>p.site.reference || 'Sans référence')};
}
