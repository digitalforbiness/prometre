import {documentContent,poseIssues} from './pose-model.js?v=families-20261108';
import {orderMissing} from './order-model.js?v=families-20261108';
import {projectIssues} from './model.js?v=families-20261108';
export const PREPARATION_CHECKS={securite:'Sécurité, accès, manutention et outillage',menuiseries:'Éléments et accessoires',consommables:'Consommables',complements:'Produits complémentaires'};
export function preparationData(p){return {checks:Object.fromEntries(Object.keys(PREPARATION_CHECKS).map(k=>[k,{status:'',missing:''}])),preparer:'',date:'',validatedAt:'',signature:'',...structuredClone(p.preparation || {})};}
export const preparationBasis=p=>JSON.stringify(documentContent(p,'DP'));
export function preparationState(p){const v=preparationData(p);return v.validatedAt?(v.signature===preparationBasis(p)?'validated':'outdated'):'draft';}
export function preparationIssues(p){
 const v=preparationData(p),issues=[];
 for(const [key,label] of Object.entries(PREPARATION_CHECKS))if(v.checks[key]?.status!=='complete')issues.push(`${label} : contrôle à terminer.`);
 if(!v.preparer.trim())issues.push('Indiquez le nom du préparateur.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(v.date) || !Number.isFinite(Date.parse(v.date+'T12:00:00Z')) || new Date(v.date+'T12:00:00Z').toISOString().slice(0,10)!==v.date)issues.push('Indiquez une date de préparation valide.');
 issues.push(...projectIssues(p).map(x=>x.message),...orderMissing(p).map(x=>x.label),...poseIssues(p).map(x=>x.message));
 return issues;
}
export function validatePreparation(p,now=new Date().toISOString()){
 const issues=preparationIssues(p);if(issues.length)throw new Error(issues[0]);
 p.preparation={...preparationData(p),validatedAt:now,signature:preparationBasis(p)};return p.preparation;
}
export function editPreparation(p,key,value,check=null){
 p.preparation=preparationData(p);
 if(check){if(!Object.hasOwn(PREPARATION_CHECKS,check) || !['status','missing'].includes(key))throw new Error('Contrôle inconnu.');p.preparation.checks[check][key]=value;}
 else {if(!['preparer','date'].includes(key))throw new Error('Champ inconnu.');p.preparation[key]=value;}
 p.preparation.validatedAt='';p.preparation.signature='';
}
export function preparationSnapshot(p){const v=preparationData(p);return {...v,signature:undefined,state:preparationState(p)};}
export function checkPreparationPayload(v){
 if(!v || Array.isArray(v) || typeof v!=='object' || Object.keys(v).some(k=>!['checks','preparer','date','validatedAt','signature'].includes(k)))throw new Error('Préparation invalide.');
 for(const k of ['preparer','date','validatedAt','signature'])if(typeof v[k]!=='string' || v[k].length>(k==='signature'?40*1024*1024:300))throw new Error('Préparation invalide.');
 if(!v.checks || Object.keys(v.checks).sort().join()!==Object.keys(PREPARATION_CHECKS).sort().join())throw new Error('Contrôles invalides.');
 for(const c of Object.values(v.checks))if(!c || Object.keys(c).sort().join()!=='missing,status' || !['','complete','incomplete'].includes(c.status) || typeof c.missing!=='string' || c.missing.length>2000)throw new Error('Contrôles invalides.');
}
