import {checkPreparationPayload} from './preparation-model.js';
import {CATALOG} from './catalog.js?v=families-20261108';
import {createProject} from './model.js?v=families-20261108';
const ordersOf=p=>[p,...(p.additionalOrders || [])];
function validateOrder(p){
 if(p?.questionnaireVersion!==undefined && p.questionnaireVersion!=='extended-20261108')throw new Error('Version de questionnaire non prise en charge.');
 if(!p || typeof p.id!=='string' || !p.site || typeof p.site!=='object' || Array.isArray(p.site) || !Array.isArray(p.windows) || p.windows.length>500 || !['pvc60','pvc70',...Object.keys(CATALOG)].includes(p.family || 'pvc60'))throw new Error('Commande invalide.');
 for(const key of ['reference','client','phone','address','date','access'])if(typeof(p.site[key] ?? '')!=='string')throw new Error('Coordonnées de chantier invalides.');
 for(const key of ['reference','client','phone','address','date','access'])p.site[key] ??= '';
 for(const key of ['order','pose'])if(p[key]!==undefined && (!p[key] || Array.isArray(p[key]) || typeof p[key]!=='object' || Object.values(p[key]).some(v=>!['string','boolean'].includes(typeof v))))throw new Error('Configuration de dossier invalide.');
 if(p.preparation!==undefined)checkPreparationPayload(p.preparation);
 const windowIds=new Set();
 for(const w of p.windows){
  if(!w || typeof w.id!=='string' || windowIds.has(w.id) || typeof w.room!=='string' || !Array.isArray(w.photos) || w.photos.length>4)throw new Error('Repères invalides.');windowIds.add(w.id);
  for(const key of ['room','quantity','height','width','sill','opening','ventilation','ventSide','notes'])if(w[key]!==undefined && typeof w[key]!=='string')throw new Error('Champ de repère invalide.');
  if(w.manufacturing!==undefined && (!w.manufacturing || Array.isArray(w.manufacturing) || typeof w.manufacturing!=='object' || Object.values(w.manufacturing).some(v=>typeof v!=='string')))throw new Error('Références de fabrication invalides.');
  if(w.pose!==undefined){
   if(!w.pose || Array.isArray(w.pose) || typeof w.pose!=='object')throw new Error('Instructions de pose invalides.');
   for(const [key,value] of Object.entries(w.pose)){
    if(key==='materials'){if(!Array.isArray(value) || value.some(m=>!m || typeof m.id!=='string' || Object.values(m).some(v=>typeof v!=='string')))throw new Error('Fournitures invalides.');}
    else if(key==='woodSides'){if(!Array.isArray(value) || value.some(v=>!['top','bottom','left','right'].includes(v)))throw new Error('Emplacements de tasseaux invalides.');}
    else if(typeof value!=='string')throw new Error('Champ de pose invalide.');
   }
  }
  if(w.factorySketches!==undefined && (!Array.isArray(w.factorySketches) || w.factorySketches.length>2))throw new Error('Croquis usine invalides.');
  for(const photo of [...w.photos,...(w.factorySketches || [])])if(typeof photo.name!=='string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo.data || ''))throw new Error('Une photo du dossier est invalide.');
 }
 for(const key of ['pdfHistory','documentHistory']){
  if(p[key]!==undefined && !Array.isArray(p[key]))throw new Error('Historique invalide.');
  for(const record of p[key] || [])if(typeof record.id!=='string' || !record.snapshot || !Number.isInteger(record.version) || !Number.isFinite(Date.parse(record.createdAt)) || !/^JVBERi0[A-Za-z0-9+/=]*$/.test(record.pdf || ''))throw new Error('Une version PDF est invalide.');
 }
}
export function importProject(text,projects,id,now=new Date().toISOString()){
 if(typeof text!=='string' || text.length>50*1024*1024)throw new Error('Le fichier dépasse la limite de 50 Mo.');
 let payload;try{payload=JSON.parse(text,(key,value)=>{if(['__proto__','constructor','prototype'].includes(key))throw new Error();return value;});}catch{throw new Error('Le fichier JSON est invalide.');}
 const p=payload?.project;
 if(!['prometre-releve-v1','prometre-chantier-v2'].includes(payload?.format) || !p || typeof p!=='object')throw new Error('Ce fichier n’est pas un export Prométré compatible.');
 if(p.additionalOrders!==undefined && (payload.format!=='prometre-chantier-v2' || !Array.isArray(p.additionalOrders) || p.additionalOrders.length>49))throw new Error('Liste des commandes invalide.');
 const ids=new Set();
 for(const c of ordersOf(p)){
  if(c!==p && c?.additionalOrders!==undefined)throw new Error('Les commandes imbriquées ne sont pas autorisées.');
  validateOrder(c);if(ids.has(c.id))throw new Error('Identifiants de commande dupliqués.');ids.add(c.id);
  if(c!==p && ['client','phone','address','access'].some(k=>(c.site[k] || '')!==(p.site[k] || '')))throw new Error('Les coordonnées du chantier diffèrent entre les commandes.');
 }
 if(ordersOf(p).reduce((n,c)=>n+c.windows.length,0)>500)throw new Error('Le chantier dépasse 500 repères.');
 const used=new Set(projects.flatMap(ordersOf).map(c=>c.site.reference.trim().toLocaleLowerCase('fr')));
 const copy=structuredClone(p);
 for(const [index,c] of ordersOf(copy).entries()){
  const original=c.site.reference.trim().slice(0,60) || 'IMPORT';let reference=original,n=1;
  while(used.has(reference.toLocaleLowerCase('fr'))){const suffix=`-IMPORT-${n++}`;reference=original.slice(0,60-suffix.length)+suffix;}
  used.add(reference.toLocaleLowerCase('fr'));c.site.reference=reference;
  c.importSourceId=c.id;c.id=index===0?id:crypto.randomUUID();c.updatedAt=now;c.importedAt=now;
  if(c.preparation){c.preparation.validatedAt='';c.preparation.signature='';}
 }
 return {...createProject(id,now),...copy};
}
