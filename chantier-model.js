import {createProject,FAMILIES,familyLabel,totals,projectIssues} from './model.js?v=families-20261108';
import {ensureOrderData,orderMissing,orderSignature} from './order-model.js?v=families-20261108';
import {ensurePoseData,needsForProject,aggregateNeeds,validNumber,num,documentContent} from './pose-model.js?v=families-20261108';
import {profileOf} from './catalog.js?v=families-20261108';
import {preparationState} from './preparation-model.js';
export const ordersOf=p=>[p,...(p.additionalOrders || [])];
export const flattenOrders=projects=>projects.flatMap(ordersOf);
export const ownerOf=(projects,orderId)=>projects.find(p=>ordersOf(p).some(c=>c.id===orderId));
const SHARED_SITE=['client','phone','address','access'];
export function updateSite(root,command,key,value){
 if(!ordersOf(root).includes(command))throw new Error('Commande inaccessible.');
 if(SHARED_SITE.includes(key))for(const c of ordersOf(root))c.site[key]=value;
 else command.site[key]=value;
}
export function addOrder(root,family,id,projects=[root],now=new Date().toISOString()){
 if(!Object.hasOwn(FAMILIES,family))throw new Error('Famille inconnue.');
 if(ordersOf(root).length>=50)throw new Error('Un chantier peut contenir au maximum 50 commandes.');
 if(flattenOrders(projects).some(c=>c.id===id))throw new Error('Identifiant de commande déjà utilisé.');
 const used=new Set(flattenOrders(projects).map(c=>c.site.reference.trim().toLocaleLowerCase('fr')));
 const base=root.site.reference.trim() || 'CHANTIER';let n=2,reference;
 do{const suffix=`-C${String(n++).padStart(2,'0')}`;reference=base.slice(0,60-suffix.length)+suffix;}while(used.has(reference.toLocaleLowerCase('fr')));
 const c=createProject(id,now);c.family=family;c.site={...root.site,reference};
 ensureOrderData(c);ensurePoseData(c);
 // Only reusable business identity is copied. Factory account and technical data remain independent.
 for(const key of ['company','companyAddress','contact','companyPhone','companyEmail'])if(root.order?.[key])c.order[key]=root.order[key];
 root.additionalOrders ||= [];root.additionalOrders.push(c);root.updatedAt=now;return c;
}
export function chantierNeeds(root){
 const rows=ordersOf(root).flatMap(c=>needsForProject(c).lines.flatMap(line=>line.rows.map(r=>({...r,repere:`${c.site.reference} / ${r.repere}`,windowId:`${c.id}/${r.windowId}`}))));
 return {consumables:aggregateNeeds(rows.filter(r=>r.category==='CO')),complements:aggregateNeeds(rows.filter(r=>r.category==='CC'))};
}
export function competence(c){return {entry:'Portes d’entrée',shutter:'Volets battants / coulissants',rolling:'Volets roulants',garage:'Portes de garage'}[profileOf(c)?.kind] || 'Fenêtres et portes-fenêtres';}
export function chantierPlanning(root){
 const groups=new Map();
 for(const c of ordersOf(root)){
  const key=competence(c),hours=validNumber(c.pose?.hours)?num(c.pose.hours):null,team=validNumber(c.pose?.teamSize,{integer:true})?num(c.pose.teamSize):null;
  if(!groups.has(key))groups.set(key,{competence:key,units:0,hours:0,personHours:0,missing:[],orders:[]});
  const row=groups.get(key);row.units+=totals(c).units;row.orders.push(c.site.reference);
  if(hours===null || team===null)row.missing.push(c.site.reference || 'Sans référence');
  row.hours=hours===null || row.hours===null?null:row.hours+hours;
  row.personHours=hours===null || team===null || row.personHours===null?null:row.personHours+hours*team;
 }
 return [...groups.values()];
}
export function chantierSummary(root,projects=[root]){
 const commands=ordersOf(root).map(c=>({id:c.id,reference:c.site.reference,family:familyLabel(c),supplier:c.order?.supplier || profileOf(c)?.supplier || 'A&F / FPEE',date:c.site.date,units:totals(c).units,missing:projectIssues(c,flattenOrders(projects)).length+orderMissing(c).length,preparation:preparationState(c),pdfCurrent:(c.pdfHistory || []).some(r=>r.signature===orderSignature(c))}));
 return {commands,units:commands.reduce((n,c)=>n+c.units,0),needs:chantierNeeds(root),planning:chantierPlanning(root)};
}
export function chantierDocumentContent(root,type){
 if(!['CO','CC','PL'].includes(type))throw new Error('Document global inconnu.');
 const summary=chantierSummary(root),commands=ordersOf(root);
 const base={reference:root.site.reference,client:root.site.client,commands:commands.map(c=>({reference:c.site.reference,family:familyLabel(c),supplier:c.order?.supplier || '',date:c.site.date})),scope:'chantier'};
 if(type==='PL')return {...base,planning:summary.planning};
 const rows=type==='CO'?summary.needs.consumables:summary.needs.complements;
 const missing=commands.flatMap(c=>[...projectIssues(c).map(i=>i.message),...documentContent(c,type).missing].map(message=>`${c.site.reference} / ${message}`));
 for(const c of commands)for(const row of needsForProject(c)[type==='CO'?'consumables':'complements'])if(row.quantity===null || !row.ref || !row.supplier)missing.push(`${c.site.reference} / ${row.label} : quantité, référence ou fournisseur à préciser.`);
 return {...base,rows,missing,notes:commands.filter(c=>c.pose.purchaseNotes).map(c=>`${c.site.reference} : ${c.pose.purchaseNotes}`).join('\n')};
}
export const chantierDocumentSignature=(root,type)=>JSON.stringify(chantierDocumentContent(root,type));
