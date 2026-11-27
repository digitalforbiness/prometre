import {isDetailed,detailedProfile} from './detailed-model.js';
import {CATALOG,profileOf,nonWindowProfile} from './catalog.js?v=families-20261108';
import {windowColor} from './colors.js?v=families-20261108';
import {isRenovation, isTotalRemoval, isLinedTotalRemoval, installationLabel, frameLabel} from './renovation.js?v=families-20261108';
export const CONFIG = Object.freeze({family: 'Fenêtres PVC 60', supplier: 'A&F / FPEE', frame: 'Dormant neuf', installation: 'Applique avec doublage', color: 'Blanc', dimensions: 'Fabrication · mm'});
export function reference(index) {
  let result = ''; let n = index + 1;
  while (n > 0) { n--; result = String.fromCharCode(65 + n % 26) + result; n = Math.floor(n / 26); }
  return result;
}
export function createProject(id, now = new Date().toISOString()) {
  return {id, createdAt: now, updatedAt: now, site: {reference: '', client: '', phone: '', address: '', date: '', access: ''}, windows: []};
}
export function createWindow(id) {
  return {id, room: '', quantity: '1', height: '', width: '', sill: '', opening: '', ventilation: 'none', ventSide: '', notes: '', photos: []};
}
export function duplicateWindow(window, id) {
  return {...structuredClone(window), id, room: '', photos: [], ...(window.factorySketches?{factorySketches:[]}:{}), reviewed: false};
}
export function siteErrors(project, projects = []) {
  const s = project.site; const errors = {};
  for (const [key, label] of [['reference','La référence du dossier'],['client','Le nom du client'],['phone','Le téléphone'],['address','L’adresse du chantier']]) {
    if (!s[key]?.trim()) errors[key] = `${label} est obligatoire.`;
  }
  if (s.phone?.trim() && !/^[+\d\s().-]{6,25}$/.test(s.phone.trim())) errors.phone = 'Renseignez un numéro de téléphone valide.';
  if (s.reference?.trim() && projects.flatMap(p=>[p,...(p.additionalOrders || [])]).some(p => p.id !== project.id && p.site.reference.trim().toLocaleLowerCase('fr') === s.reference.trim().toLocaleLowerCase('fr'))) errors.reference = 'Cette référence est déjà utilisée par un autre chantier.';
  return errors;
}
export function windowErrors(window,project={}) {
  const errors = {};
  if (!window.room.trim()) errors.room = 'Indiquez la pièce ou la localisation.';
  if (!Number.isInteger(Number(window.quantity)) || Number(window.quantity) < 1) errors.quantity = 'Saisissez une quantité entière supérieure à zéro.';
  for (const field of ['height','width']) if (!/^\d+$/.test(String(window[field])) || Number(window[field]) <= 0) errors[field] = 'Saisissez une dimension entière positive en mm.';
  if (window.sill !== '' && (!/^\d+$/.test(String(window.sill)) || Number(window.sill) < 0)) errors.sill = 'Saisissez une hauteur d’allège positive ou nulle en mm.';
  if (!isDetailed(project) && !nonWindowProfile(project) && !['left','right'].includes(window.opening)) errors.opening = 'Précisez le vantail principal, vu de l’intérieur.';
  if (!isDetailed(project) && !nonWindowProfile(project) && !['none','mortise'].includes(window.ventilation)) errors.ventilation = 'Sélectionnez une ventilation proposée.';
  if (!isDetailed(project) && !nonWindowProfile(project) && window.ventilation !== 'none' && !['left','right'].includes(window.ventSide)) errors.ventSide = 'Précisez le vantail concerné par la ventilation.';
  if (window.reviewed === false) errors.reviewed = 'Confirmez les caractéristiques recopiées avant de terminer ce repère.';
  return errors;
}
export function projectIssues(project, projects = []) {
  const issues = Object.values(siteErrors(project, projects)).map(message => ({section: 'site', message}));
  if (!Object.hasOwn(FAMILIES,familyOf(project))) issues.push({section:'site',message:'Choisissez une gamme proposée.'});
  if (!['applique','renovation','total-removal','total-removal-lined'].includes(project.installation || 'applique') || (project.installation && project.installation!=='applique' && familyOf(project)!=='pvc70')) issues.push({section:'site',message:'Choisissez un type de pose proposé pour cette gamme.'});
  if (!project.windows.length) issues.push({section: 'windows', message: 'Ajoutez au moins une fenêtre.'});
  project.windows.forEach((w,i) => Object.values(windowErrors(w,project)).forEach(message => issues.push({section: 'windows', windowId: w.id, message: `Repère ${reference(i)} — ${message}`})));
  return issues;
}
export function totals(project) {
  return {lines: project.windows.length, units: project.windows.reduce((n,w) => n + (Number.isInteger(Number(w.quantity)) && Number(w.quantity)>0 ? Number(w.quantity) : 0),0)};
}

export const FAMILIES = Object.freeze({pvc60:'PVC 60',pvc70:'PVC 70',...Object.fromEntries(Object.entries(CATALOG).map(([k,v])=>[k,v.label]))});
export const PVC70_RANGES = ['ESSENTIELLE 70','SERENITE 70','PLENITUDE 70'];
export const PVC70_DEPTHS = ['70','85','105','125','145','165'];
export function familyOf(p){return p.family || 'pvc60';}
export function familyLabel(p){return FAMILIES[familyOf(p)] || 'Gamme inconnue';}
export function configuration(p){if(isDetailed(p))return `${FAMILIES[familyOf(p)]} : questionnaire détaillé ; produits, formes, poses, référentiels de mesure et options définis par repère. Références et compatibilités à valider selon le devis fabricant.`;if(profileOf(p))return `${profileOf(p).label} : ${profileOf(p).scope} Coloris et références par repère.`;return `${familyLabel(p)} ${familyOf(p)==='pvc70' && p.windows.some(w=>windowColor(w)!=='Blanc')?'coloris par repère':'blanc'}, fenêtre rectangulaire 2 vantaux, ${isLinedTotalRemoval(p)?'dormant rénovation, dépose totale avec doublage et tapées selon devis':isTotalRemoval(p)?'dormant rénovation, dépose totale sans doublage (position par repère)':isRenovation(p)?'dormant rénovation, pose rénovation sur dormant existant (variante par repère)':'dormant neuf, pose A en applique avec doublage'} ; sans volet roulant, store, persiennes, petits bois, soubassement, serrure, imposte ou allège fixe.`;}
export function changeFamily(p,family){
  if(!Object.hasOwn(FAMILIES,family))throw new Error('Gamme inconnue');
  if(familyOf(p)===family)return;
  const previousSupplier=profileOf(p)?.supplier || CONFIG.supplier;
  p.family=family;
  p.installation='applique';
  if(p.order){p.order.pilotConfirmed=false;if(previousSupplier!==(profileOf(p)?.supplier || CONFIG.supplier)){p.order.supplier=profileOf(p)?.supplier || CONFIG.supplier;p.order.account='';}}
  for(const w of p.windows){delete w.productFamily;w.color='Blanc';w.manufacturing={};w.reviewed=false;if(w.pose)w.pose.bandMargin='';}
}

export function changeInstallation(p,installation){
  if(!['applique','renovation','total-removal','total-removal-lined'].includes(installation) || (installation!=='applique' && familyOf(p)!=='pvc70'))throw new Error('Pose non proposée pour cette gamme.');
  if((p.installation || 'applique')===installation)return;
  p.installation=installation;
  if(p.order)p.order.pilotConfirmed=false;
  for(const w of p.windows){w.manufacturing={};w.reviewed=false;if(w.pose){w.pose.removal='';w.pose.disposal='';w.pose.fixingRef='';w.pose.anchorRef='';w.pose.fixings='';w.pose.bandMargin='';w.pose.compensationQuantity='';w.pose.compensationRef='';}}
}
