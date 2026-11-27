import {isDetailed,activateDetailed,clearInactiveDetailed,allDetailedQuestions} from './detailed-model.js';
import {ordersOf,flattenOrders,ownerOf,addOrder,updateSite,chantierDocumentContent,chantierDocumentSignature} from './chantier-model.js';
import {commandBar,chantierPage} from './chantier-ui.js';
import {editPreparation,validatePreparation} from './preparation-model.js';
import {CATALOG,profileOf,profileColor,clearInactiveProfileFields,nonWindowProfile,dimensionLabel} from './catalog.js?v=families-20261108';
import {importProject} from './import-model.js';
import {serverMode,account,applyAccountUi} from './server-store.js';
import {PVC70_COLORS,windowColor,colorSummary} from './colors.js?v=families-20261108';
import {isRenovation, isTotalRemoval, installationLabel, frameLabel, needsSillNose, needsCompensation} from './renovation.js?v=families-20261108';
import {CONFIG, FAMILIES, familyLabel, changeFamily, changeInstallation, createProject, createWindow, duplicateWindow, reference, siteErrors, windowErrors, projectIssues, totals} from './model.js?v=families-20261108';
import {openStore, saveProject} from './storage.js';
import {ensureOrderData, orderSignature, orderSnapshot, nextVersion} from './order-model.js?v=families-20261108';
import {orderPage, refreshOrderCompleteness} from './order-ui.js?v=families-20261108';
import {generateOrderPdf} from './order-pdf.js?v=families-20261108';
import {bytesToBase64, openPdfPreview, closePdfPreview, downloadPdf} from './pdf-preview.js';
import {DOCUMENTS, ensurePoseData, LINE_POSE_DEFAULTS, documentSignature, documentSnapshot, nextDocumentVersion, periodConsumables} from './pose-model.js?v=families-20261108';
import {posePage, documentsPage, refreshPreparation, refreshPoseChecks} from './pose-ui.js?v=families-20261108';
import {generateDocumentPdf} from './document-pdf.js?v=families-20261108';

const root = document.querySelector('#app');
let projects = [], currentId = null, currentCommandId = null, step = 'dashboard', activeWindow = null, errors = {}, query = '', saveSequence = 0;
let saveFailed = false, photoBusy = false, pendingSaves = 0, pdfBusy = false;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = (name, cls='') => {
  const paths = {plus:'M12 5v14M5 12h14',home:'m3 10 9-7 9 7v10H3ZM9 20v-7h6v7',folder:'M3 6h6l2 2h10v12H3ZM3 6V4h6l2 2',arrow:'M5 12h14m-5-5 5 5-5 5',back:'M19 12H5m5-5-5 5 5 5',check:'m5 12 4 4L19 6',copy:'M9 9h12v12H9ZM15 9V3H3v12h6',camera:'M3 7h5l2-3h4l2 3h5v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',close:'m6 6 12 12M6 18 18 6',download:'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4',search:'M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',clock:'M12 7v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',window:'M4 3h16v18H4ZM12 3v18M4 17h16',info:'M12 11v6M12 7h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'};
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name] || paths.folder}"/></svg>`;
};
const chantier = () => projects.find(p => p.id === currentId);
const project = () => {const p=chantier();return p?ordersOf(p).find(c=>c.id===currentCommandId) || p:undefined;};
const windowItem = () => project()?.windows.find(w => w.id === activeWindow);
function notify(message) { const n=document.querySelector('#notice'); n.textContent=message; n.classList.add('visible'); clearTimeout(notify.timer); notify.timer=setTimeout(()=>n.classList.remove('visible'),5000); }
function setSaveStatus(text, failed=false) { const s=document.querySelector('#save-status'); if(s){s.textContent=text;s.classList.toggle('failed',failed);} }
async function persist(p=project()) {
  if (!p) return true;
  if(serverMode && (!['admin','editor','preparer'].includes(account?.role) || account?.billing?.can_write===false))return true;
  const sequence=++saveSequence; pendingSaves++; p.updatedAt=new Date().toISOString(); const owner=ownerOf(projects,p.id) || p;owner.updatedAt=p.updatedAt;setSaveStatus('Enregistrement…');
  try { await saveProject(owner); if(sequence===saveSequence){ saveFailed=false;setSaveStatus(serverMode?'Enregistré sur le serveur':'Enregistré sur cet appareil');} return true; }
  catch(error) { if(sequence===saveSequence){saveFailed=true;setSaveStatus('Échec de sauvegarde · réessayer',true);} notify(error.message || 'Le brouillon n’a pas pu être enregistré. Gardez cet onglet ouvert et exportez une copie du dossier.'); return false; }
  finally { pendingSaves--; }
}
function navigate(next, windowId=null) {
  closePdfPreview(); step=next; if(windowId) activeWindow=windowId; errors={}; render(); window.scrollTo({top:0,behavior:'instant'}); document.querySelector('#main')?.focus({preventScroll:true});
}
function heading(eyebrow,title,subtitle,actions='') {return `<div class="page-heading"><div><p class="eyebrow">${eyebrow}</p><h1>${title}</h1><p class="subtitle">${subtitle}</p></div>${actions}</div>`;}
function blueprint() { return `<svg class="blueprint" viewBox="0 0 420 340" fill="none" aria-hidden="true"><defs><pattern id="grid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" stroke="currentColor" stroke-opacity=".09"/></pattern></defs><rect width="420" height="340" fill="url(#grid)"/><g stroke="currentColor" stroke-width="2"><path d="M100 65h220v225H100zM110 75h200v205H110zM210 75v205M203 75v205M112 278l88-11V88l-88-11M218 88l88-11v201l-88-11zM189 170v17M230 170v17M86 296h248M93 290v12m234-12v12M74 57v235M68 65h12m-12 225h12"/><path d="m90 294 5 4m229-4 5 4"/></g><text x="210" y="320" text-anchor="middle" fill="currentColor" font-size="12" font-family="sans-serif" letter-spacing="2">LARGEUR FABRICATION</text><circle cx="321" cy="65" r="20" fill="#fdc64f"/><path d="m313 65 5 5 9-10" stroke="#004c75" stroke-width="2"/></svg>`; }
function shell(content) {
  const p=project();
  return `<aside class="sidebar"><a class="brand" href="#" data-action="dashboard"><img src="assets/logo.png" alt="Prométré"><span>L’ASSISTANT DU MÉTREUR</span></a><div class="workspace"><span class="workspace-icon">P</span><div><strong>Mon espace de travail</strong><small>Prototype · données locales</small></div></div><p class="nav-label">ESPACE MÉTIER</p><nav aria-label="Navigation principale"><button class="nav-item ${step==='dashboard'?'selected':''}" data-action="dashboard">${icon('folder')}Mes chantiers<span class="count">${projects.length}</span></button></nav><div class="sidebar-note">${icon('info')}<p>Vos brouillons restent dans ce navigateur.<br>Exportez une copie pour les conserver.</p></div><div class="sidebar-bottom"><span class="avatar">M</span><div><strong>Espace de démonstration</strong><small>Catalogue éléments</small></div><span class="online-dot"></span></div></aside><div class="workspace-main"><header class="topbar"><div class="breadcrumb"><span>Mon espace</span><span>/</span><strong>${step==='dashboard'?'Mes chantiers':esc(p?.site.reference || 'Nouveau chantier')}</strong></div><div class="topbar-right"><span class="prototype-badge">VERSION DE TRAVAIL</span><span class="avatar small">M</span></div></header><main id="main" tabindex="-1">${content}</main><footer class="app-footer"><span>Prométré · Du relevé à la pose.</span><span>Catalogue menuiseries et fermetures</span></footer></div>`;
}
function dashboard() {
  const unitCount=flattenOrders(projects).reduce((n,p)=>n+totals(p).units,0);
  const filtered=projects.filter(p=>`${p.site.reference} ${p.site.client} ${p.site.address}`.toLowerCase().includes(query.toLowerCase())).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
  return heading('VOTRE ACTIVITÉ','Chaque chantier commence<br>par un métré précis.','Retrouvez vos dossiers et reprenez vos relevés là où vous les avez laissés.',`<button class="button primary" data-action="new">${icon('plus')}Nouveau chantier</button><label class="button secondary">Importer un dossier<input id="project-import" type="file" accept="application/json,.json" hidden></label>`)+`<section class="stats" aria-label="Vue d’ensemble"><div><span class="stat-icon blue">${icon('folder')}</span><div><strong>${projects.length.toString().padStart(2,'0')}</strong><span>Chantier${projects.length>1?'s':''} enregistré${projects.length>1?'s':''}</span></div></div><div><span class="stat-icon yellow">${icon('window')}</span><div><strong>${unitCount.toString().padStart(2,'0')}</strong><span>Élément${unitCount>1?'s':''} relevé${unitCount>1?'s':''}</span></div></div><div><span class="stat-icon pale">${icon('check')}</span><div><strong>${Object.keys(FAMILIES).length.toString().padStart(2,'0')}</strong><span>Familles disponibles · parcours en recette</span></div></div></section><div class="section-title"><h2>Mes chantiers <span>${projects.length}</span></h2><label class="search">${icon('search')}<input type="search" id="search" placeholder="Référence, client, adresse…" aria-label="Rechercher un chantier" value="${esc(query)}"></label></div>${!projects.length?`<section class="welcome-card"><div><span class="pill">VOTRE PREMIER CHANTIER</span><h2>Le bon départ,<br>sur le terrain.</h2><p>Créez votre dossier, relevez vos éléments et retrouvez toutes les informations au même endroit.</p><button class="button primary" data-action="new">Créer mon premier chantier ${icon('arrow')}</button><button class="text-button" data-action="example">Ou explorer un dossier d’exemple ${icon('arrow')}</button></div><div class="drawing">${blueprint()}<span class="drawing-label"><i></i> PVC 60 · Dormant neuf</span></div></section>`:`<div class="project-list">${filtered.length?filtered.map(card).join(''):'<div class="empty-search">Aucun chantier ne correspond à votre recherche.</div>'}</div>`}<section class="journey-note"><div class="note-number">01 — 06</div><div><strong>Un parcours simple, des informations bien préparées.</strong><p>Chantier <span>→</span> Relevé <span>→</span> Pose <span>→</span> Documents</p></div><span class="pill light">SAUVEGARDE AUTOMATIQUE</span></section>`;
}
function card(p) {
  const t={units:ordersOf(p).reduce((n,c)=>n+totals(c).units,0)},complete=ordersOf(p).every(c=>projectIssues(c,projects).length===0);
  return `<button class="project-card" data-action="open" data-id="${esc(p.id)}"><span class="project-symbol">${icon('folder')}</span><div class="project-title"><small>${esc(p.site.reference || 'SANS RÉFÉRENCE')}</small><h3>${esc(p.site.client || 'Nouveau chantier')}</h3><p>${esc(p.site.address || 'Adresse à renseigner')}</p></div><div class="project-meta"><span class="badge ${complete?'complete':''}">${complete?'Relevé complet':'Brouillon'}</span><span>${ordersOf(p).length} commande(s) · ${t.units} élément${t.units>1?'s':''} · ${new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short'}).format(new Date(p.updatedAt))}</span></div>${icon('arrow')}</button>`;
}
function steps() {return `<nav class="stepper" aria-label="Étapes du dossier">${[['site','Le chantier'],['windows','Les éléments'],['summary','Le récapitulatif'],['order','Le bon PDF'],['pose','La pose'],['documents','Les documents']].map(([key,label],i)=>`<button data-action="step" data-step="${key}" class="step ${step===key?'active':''}" ${step===key?'aria-current="step"':''}><span>${i+1}</span>${label}</button>`).join('')}</nav>`;}
function dossierHeader(title,subtitle) {return `<button class="back-link" data-action="dashboard">${icon('back')}Mes chantiers</button>${heading('DOSSIER DE MÉTRAGE',title,subtitle,`<div class="save-tools"><button id="save-status" class="save-status ${saveFailed?'failed':''}" data-action="save">${saveFailed?'Échec de sauvegarde · réessayer':'Enregistré sur cet appareil'}</button><button class="button secondary compact" data-action="export">${icon('download')}Exporter</button></div>`)}${commandBar(chantier(),project())}${steps()}`;}
function field(label,key,value,{required=false,type='text',hint='',options=null,wide=false,min='',maxLength=300,scope='site'}={}) {
  const id=`${scope}-${key}`, error=errors[key];
  return `<div class="field ${wide?'wide':''}"><label for="${id}">${label}${required?' <span class="required">*</span>':''}</label>${options?`<select id="${id}" name="${key}" data-scope="${scope}" aria-describedby="${id}-hint" ${error?'aria-invalid="true"':''} ${required?'required':''}>${options.map(([v,l])=>`<option value="${esc(v)}" ${String(value)===v?'selected':''}>${l}</option>`).join('')}</select>`:`<input id="${id}" name="${key}" data-scope="${scope}" type="${type}" value="${esc(value)}" ${required?'required':''} ${min!==''?`min="${min}" step="1"`:''} maxlength="${maxLength}" ${type==='number'?'inputmode="numeric"':''} ${error?'aria-invalid="true"':''} aria-describedby="${id}-hint">`}<small id="${id}-hint" class="${error?'error-text':''}">${esc(error || hint)}</small></div>`;
}
function sitePage() {
  const s=project().site;
  return dossierHeader('Posons les bases du chantier.','Les coordonnées du dossier accompagneront vos relevés et votre récapitulatif.')+`<form id="site-form" novalidate><div class="content-grid"><section class="panel"><div class="panel-heading"><span class="section-icon">${icon('folder')}</span><div><h2>Informations du dossier</h2><p>Les champs marqués d’un astérisque sont obligatoires.</p></div></div><div class="form-grid">${field('Gamme de menuiserie','family',project().family || 'pvc60',{scope:'project',options:Object.entries(FAMILIES),hint:'Une gamme par commande. Pour une autre gamme ou un autre fabricant, ajoutez une commande dans la vue globale du chantier.'})}${!isDetailed(project()) && project().family==='pvc70'?field('Type de pose','installation',project().installation || 'applique',{scope:'project',options:[['applique','Applique avec doublage · dormant neuf'],['renovation','Rénovation · dormant rénovation'],['total-removal','Dépose totale sans doublage · dormant rénovation'],['total-removal-lined','Dépose totale avec doublage · dormant rénovation']],hint:'Changer de pose conserve les relevés et PDF, mais impose de ressaisir les références et de vérifier les fixations.'}):''}${field('Référence de la commande','reference',s.reference,{required:true,hint:'La référence utilisée dans votre dossier client.',maxLength:60})}${field('Date prévisionnelle de pose de cette commande','date',s.date,{type:'date'})}${field('Nom du client','client',s.client,{required:true,maxLength:120})}${field('Téléphone du client','phone',s.phone,{required:true,type:'tel',maxLength:25})}${field('Adresse du chantier','address',s.address,{required:true,wide:true,hint:'Numéro, voie, code postal et ville.'})}<div class="field wide"><label for="site-access">Accès et indications pratiques <span class="optional">facultatif</span></label><textarea id="site-access" name="access" data-scope="site" rows="3" maxlength="1500" placeholder="Étage, stationnement, code d’accès…">${esc(s.access)}</textarea></div></div></section><aside class="context-card"><span class="pill">LE PARCOURS PILOTE</span><h2>Une configuration<br>bien définie.</h2><div class="mini-drawing">${blueprint()}</div><dl><dt>Fabricant</dt><dd>${profileOf(project())?.supplier || CONFIG.supplier}</dd><dt>Gamme</dt><dd>Éléments ${familyLabel(project())}</dd><dt>Dormant</dt><dd>${frameLabel(project())}</dd><dt>Pose</dt><dd>${installationLabel(project())}</dd><dt>Configuration</dt><dd>${isDetailed(project())?'Questionnaire détaillé — références à vérifier':profileOf(project())?esc(profileOf(project()).status):colorSummary(project())+' · 2 vantaux · sans volet'}</dd></dl><p class="context-foot">${isDetailed(project())?'Produits, formes, cotations, variantes de pose et options à renseigner par repère dans Le bon PDF. Les sources incomplètes restent soumises à validation fabricant.':profileOf(project())?profileOf(project()).scope:'Renseignez les références du devis à l’étape Bon PDF. Les variantes PVC 70 sont précisées par repère.'}</p></aside></div><div class="action-bar"><span>${icon('clock')}Votre brouillon se sauvegarde au fil de la saisie.</span><button class="button primary" type="submit">Passer aux éléments ${icon('arrow')}</button></div></form>`;
}
function windowPage() {
  const p=project(); if(!p.windows.some(w=>w.id===activeWindow))activeWindow=p.windows[0]?.id;
  const w=windowItem(), index=p.windows.findIndex(w=>w.id===activeWindow);
  return dossierHeader('Chaque élément, dans le détail.','Relevez les dimensions selon le produit et précisez les caractéristiques de chaque repère.')+`<div class="windows-layout"><aside class="window-index"><div class="section-title"><h2>Vos repères</h2><span class="count">${p.windows.length}</span></div>${p.windows.map((item,i)=>`<button class="window-tab ${item.id===activeWindow?'active':''}" data-action="select-window" data-id="${esc(item.id)}"><span class="letter">${reference(i)}</span><span><strong>${esc(item.room || 'Pièce à renseigner')}</strong><small>H ${esc(item.height || '—')} · L ${esc(item.width || '—')} mm</small></span>${Object.keys(windowErrors(item,p)).length===0?icon('check'):''}</button>`).join('')}<button class="add-window" data-action="add-window">${icon('plus')}Ajouter un élément</button><div class="index-note">${icon('info')}Une différence de dimension ou d’option ? Créez un repère distinct.</div></aside><div>${w?windowForm(w,index):`<section class="panel empty-windows"><span class="stat-icon blue">${icon('window')}</span><h2>Commençons par un élément.</h2><p>Chaque élément possède son repère et ses caractéristiques.</p><button class="button primary" data-action="add-window">${icon('plus')}Ajouter le repère A</button></section>`}</div></div><div class="action-bar"><button class="button secondary" data-action="step" data-step="site">${icon('back')}Le chantier</button><button class="button primary" data-action="review">Voir le récapitulatif ${icon('arrow')}</button></div>`;
}
function windowForm(w,i) {
  return `<form id="window-form" novalidate><section class="panel"><div class="window-heading"><div class="window-heading-title"><span class="letter large">${reference(i)}</span><div><h2>Élément · Repère ${reference(i)}</h2><p>${familyLabel(project())} · ${isDetailed(project()) || nonWindowProfile(project())?'Configuration par repère':'2 vantaux'} · ${esc(profileOf(project()) || isDetailed(project())?profileColor(project(),w):windowColor(w))} · vue intérieure</p></div></div><div class="inline-actions"><button type="button" class="button secondary compact" data-action="duplicate">${icon('copy')}Dupliquer</button><button type="button" class="icon-button danger" data-action="remove-window" aria-label="Supprimer le repère ${reference(i)}">${icon('trash')}</button></div></div>${w.reviewed===false?`<div class="alert review-alert"><strong>Vérifiez ce repère dupliqué.</strong><p>Les caractéristiques ont été recopiées. La pièce et les photos sont à renseigner pour ce nouvel emplacement.</p><label class="checkbox"><input type="checkbox" data-scope="window" name="reviewed">J’ai vérifié les caractéristiques recopiées.</label>${errors.reviewed?`<p class="error-text">${esc(errors.reviewed)}</p>`:''}</div>`:''}<div class="form-grid">${project().family==='pvc70'?field('Coloris PVC 70','color',windowColor(w),{required:true,scope:'window',options:PVC70_COLORS.map(v=>[v,v]),hint:'INT = intérieur ; EXT = extérieur. Un coloris par repère, conforme au devis.'}):''}${field('Pièce / localisation','room',w.room,{required:true,scope:'window',maxLength:120})}${field('Quantité identique','quantity',w.quantity,{type:'number',required:true,min:1,scope:'window',hint:'Toutes les caractéristiques doivent être identiques.'})}</div><div class="form-section-heading"><h3>${profileOf(project()) || isDetailed(project())?esc(dimensionLabel(project(),w)):'Dimensions de fabrication'}</h3><span class="pill light">MILLIMÈTRES</span></div><div class="dimension-box"><div class="dimension-sketch">${blueprint()}<span>${isDetailed(project())?'Schéma générique — les croquis usine définissent les formes particulières':'Vue intérieure · schéma indicatif'}</span></div><div class="dimension-fields">${field((isDetailed(project()) || nonWindowProfile(project()))?'Hauteur relevée':'Hauteur de fabrication','height',w.height,{type:'number',required:true,min:1,scope:'window',hint:isDetailed(project()) || nonWindowProfile(project())?'Selon le référentiel du produit précisé dans Le bon PDF.':'Hauteur hors tout du cadre, en mm.'})}${field((isDetailed(project()) || nonWindowProfile(project()))?'Largeur relevée':'Largeur de fabrication','width',w.width,{type:'number',required:true,min:1,scope:'window',hint:isDetailed(project()) || nonWindowProfile(project())?'Selon le référentiel du produit précisé dans Le bon PDF.':'Largeur hors tout du cadre, en mm.'})}${field('Hauteur d’allège maçonnerie','sill',w.sill,{type:'number',min:0,scope:'window',hint:'Du sol au bas de la baie, en mm · facultatif.'})}</div></div><div class="${isDetailed(project()) || nonWindowProfile(project())?'hidden':''}"><div class="form-section-heading"><h3>Ouverture et ventilation</h3></div><div class="form-grid">${field('Vantail principal · vue intérieure','opening',w.opening,{required:true,scope:'window',options:[['','Choisir le côté'],['left','À gauche'],['right','À droite']]})}${field('Ventilation','ventilation',w.ventilation,{scope:'window',options:[['none','Sans ventilation'],['mortise','Mortaise seule']]})}<div id="vent-side" class="${w.ventilation==='none'?'hidden':''}">${field('Mortaise sur le vantail','ventSide',w.ventSide,{required:true,scope:'window',options:[['','Choisir le côté'],['left','Gauche · vue intérieure'],['right','Droit · vue intérieure']]})}</div></div></div><div class="form-section-heading"><h3>Photos du repère</h3><span class="optional">facultatif · 4 maximum</span></div><p class="help-text">Vue intérieure, extérieure ou détail utile à la pose. Les photos ne sont pas recopiées lors d’une duplication.</p><div class="photos">${w.photos.map((photo,j)=>`<figure class="photo"><img src="${esc(photo.data)}" alt="${esc(photo.name)}"><figcaption>${esc(photo.name)}</figcaption><button type="button" class="photo-remove" data-action="remove-photo" data-index="${j}" aria-label="Retirer la photo ${j+1}">${icon('close')}</button></figure>`).join('')}${w.photos.length<4?`<label class="photo-upload">${icon('camera')}<span>Ajouter une photo</span><small>JPG, PNG, WebP · 12 Mo max.</small><input type="file" accept="image/jpeg,image/png,image/webp" id="photo-file" ${photoBusy?'disabled':''}></label>`:''}</div><div class="field"><label for="window-notes">Notes pour ce repère <span class="optional">facultatif</span></label><textarea id="window-notes" name="notes" data-scope="window" rows="3" maxlength="2000" placeholder="Un détail à retenir pour la pose…">${esc(w.notes)}</textarea><small>Notes internes au récapitulatif de travail.</small></div><div class="panel-footer"><span class="help-text">Les limites dimensionnelles usine seront contrôlées après validation des abaques.</span><button class="button secondary" type="submit">Vérifier ce repère ${icon('check')}</button></div></section></form>`;
}
function summaryPage() {
  const p=project(),issues=projectIssues(p,projects),t=totals(p);
  return dossierHeader('Votre relevé, en un coup d’œil.','Vérifiez les informations saisies avant de préparer la suite du dossier.')+`<div class="alert ${issues.length?'warning':'success'}"><div>${icon(issues.length?'info':'check')}<strong>${issues.length?`${issues.length} point${issues.length>1?'s':''} à compléter`:'La saisie de ce dossier est complète.'}</strong></div><p>${issues.length?'Votre brouillon est conservé. Retrouvez ci-dessous les informations à compléter.':'Les informations de ce premier parcours sont renseignées. La validation technique du produit reste à réaliser.'}</p>${issues.length?`<ul>${issues.map(issue=>`<li><button class="text-button" data-action="issue" data-step="${issue.section}" data-id="${esc(issue.windowId || '')}">${esc(issue.message)} ${icon('arrow')}</button></li>`).join('')}</ul>`:''}</div><div class="summary-overview"><section class="panel"><div class="section-title"><h2>Le chantier</h2><button class="text-button" data-action="step" data-step="site">Modifier ${icon('arrow')}</button></div><dl class="summary-details"><dt>Référence</dt><dd>${esc(p.site.reference || '—')}</dd><dt>Client</dt><dd>${esc(p.site.client || '—')}</dd><dt>Téléphone</dt><dd>${esc(p.site.phone || '—')}</dd><dt>Adresse</dt><dd>${esc(p.site.address || '—')}</dd><dt>Pose prévisionnelle</dt><dd>${esc(p.site.date?new Intl.DateTimeFormat('fr-FR',{dateStyle:'long'}).format(new Date(p.site.date+'T12:00:00')):'Non définie')}</dd><dt>Accès</dt><dd class="pre-wrap">${esc(p.site.access || 'Aucune indication')}</dd></dl></section><section class="summary-product"><span class="pill">CONFIGURATION DU RELEVÉ</span><h2>${familyLabel(p)}</h2><p>${profileOf(project())?.supplier || CONFIG.supplier} · ${frameLabel(p)}<br>${installationLabel(p)} · ${colorSummary(p)}<br>${isDetailed(p) || nonWindowProfile(p)?'Configuration selon devis':'2 vantaux · sans volet roulant'}</p><div class="summary-count"><strong>${t.units.toString().padStart(2,'0')}</strong><span>élément${t.units>1?'s':''}<br>${t.lines} repère${t.lines>1?'s':''}</span></div><small>Mesures en millimètres ; référence des cotes indiquée par produit.</small></section></div><section class="panel summary-windows"><div class="section-title"><h2>Les éléments <span>${t.lines}</span></h2><button class="text-button" data-action="step" data-step="windows">Modifier les relevés ${icon('arrow')}</button></div>${p.windows.length?`<div class="table-scroll"><table><thead><tr><th>Repère / Pièce</th><th>Qté</th><th>Coloris</th><th>Hauteur × largeur</th><th>Vantail principal</th><th>Ventilation</th><th>Saisie</th></tr></thead><tbody>${p.windows.map((w,i)=>`<tr><td><span class="letter">${reference(i)}</span><strong>${esc(w.room || 'À renseigner')}</strong></td><td>${esc(w.quantity)}</td><td>${esc(profileOf(project()) || isDetailed(project())?profileColor(project(),w):project().family==='pvc70'?windowColor(w):'Blanc')}</td><td>${esc(w.height || '—')} × ${esc(w.width || '—')} mm</td><td>${isDetailed(project()) || nonWindowProfile(project())?'—':w.opening==='left'?'Gauche':w.opening==='right'?'Droit':'À préciser'}</td><td>${isDetailed(project()) || nonWindowProfile(project())?'—':w.ventilation==='none'?'Sans ventilation':`Mortaise · ${w.ventSide==='left'?'gauche':w.ventSide==='right'?'droite':'côté à préciser'}`}</td><td><span class="badge ${Object.keys(windowErrors(w,project())).length?'':'complete'}">${Object.keys(windowErrors(w,project())).length?'À compléter':'Complète'}</span></td></tr>`).join('')}</tbody></table></div>${p.windows.filter(w=>w.photos.length || w.notes).map(w=>`<div class="summary-notes"><h3>${esc(w.room || 'Repère sans pièce')}</h3>${w.notes?`<p class="pre-wrap">${esc(w.notes)}</p>`:''}<div class="summary-photos">${w.photos.map(photo=>`<img src="${esc(photo.data)}" alt="${esc(photo.name)}">`).join('')}</div></div>`).join('')}`:'<p class="help-text">Aucun élément ajoutée.</p>'}</section><div class="next-lot">${icon('info')}<div><strong>Votre bon de commande PDF est disponible dans l’étape suivante.</strong><p>Complétez les informations de l’entreprise et les références de fabrication, puis générez et prévisualisez un bon PDF de travail. Les instructions de pose et les autres documents sont disponibles dans les étapes suivantes. L’envoi usine reste à ajouter.</p></div></div><div class="action-bar"><button class="button secondary" data-action="step" data-step="windows">${icon('back')}Revenir aux éléments</button><button class="button primary" data-action="step" data-step="order">Préparer le bon de commande ${icon('arrow')}</button><button class="button secondary" data-action="export">${icon('download')}Exporter le dossier</button></div>`;
}
function render() {
  if(chantier())for(const c of ordersOf(chantier())){ensureOrderData(c);ensurePoseData(c);}
  document.title=`Prométré · ${step==='dashboard'?'Mes chantiers':project()?.site.reference || 'Nouveau chantier'}`;
  root.innerHTML=shell(step==='dashboard'?dashboard():step==='chantier'?dossierHeader('Toutes les commandes, un seul chantier.','Retrouvez les fabricants, les besoins et la charge de pose de ce chantier.')+chantierPage(chantier(),projects):step==='site'?sitePage():step==='windows'?windowPage():step==='pose'?dossierHeader('Préparons la pose.','Renseignez les moyens et fournitures nécessaires pour chaque repère.')+posePage(project()):step==='documents'?dossierHeader('Tout le chantier, documenté.','Générez les instructions et les états de préparation à partir du même relevé.')+documentsPage(project()):step==='order'?dossierHeader('Le bon de commande prend forme.','Complétez les références de fabrication, puis prévisualisez votre PDF.')+orderPage(project(),projects)+`<div class="action-bar"><button class="button secondary" data-action="step" data-step="summary">Le récapitulatif</button><button class="button primary" data-action="step" data-step="pose">Préparer la pose</button></div>`:summaryPage());
  applyAccountUi(root);
}
async function newProject(example=false) {
  const p=activateDetailed(createProject(crypto.randomUUID()));
  if(example){
    p.site={reference:`EXEMPLE-${String(projects.length+1).padStart(3,'0')}`,client:'Camille Martin · exemple fictif',phone:'06 00 00 00 00',address:'12 rue des Tilleuls, 44000 Nantes · adresse fictive',date:'',access:'Maison de plain-pied. Stationnement devant le portail.'};
    p.windows=[{...createWindow(crypto.randomUUID()),room:'Salon',height:'1200',width:'1000',opening:'right'}, {...createWindow(crypto.randomUUID()),room:'Chambre',height:'1400',width:'1200',opening:'right',ventilation:'mortise',ventSide:'left'}];
  }
  projects.push(p);currentId=p.id;currentCommandId=p.id;activeWindow=null;await persist(p);navigate('site');
}
function showErrors(found) {errors=found;render();const first=Object.keys(found)[0];const input=document.querySelector(`[name="${first}"]`);input?.focus();input?.scrollIntoView({block:'center',behavior:'smooth'});}
async function exportCurrent() {
  const p=chantier(); await persist(p);
  const payload={format:p.additionalOrders!==undefined?'prometre-chantier-v2':'prometre-releve-v1',exportedAt:new Date().toISOString(),notice:'Document de travail. Ce fichier ne constitue pas une commande usine.',configuration:{...CONFIG,family:familyLabel(p),color:colorSummary(p),frame:frameLabel(p),installation:installationLabel(p)},project:p};
  const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=`prometre-${(p.site.reference || 'brouillon').replace(/[^a-zA-Z0-9_-]/g,'-')}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notify('Le dossier et ses photos ont été exportés.');
}
async function generatePdf() {
  if(pdfBusy)return;
  const p=project();
  if(photoBusy){notify('Attendez la fin de l’ajout de la photo.');return;}
  if(projectIssues(p,projects).length){notify('Complétez les informations du chantier et des éléments avant de générer le bon.');render();return;}
  pdfBusy=true;
  const button=document.querySelector('#order-form button[type="submit"]');
  if(button){button.disabled=true;button.textContent='Génération du PDF…';}
  try {
    const snapshot=orderSnapshot(p,nextVersion(p));
    const signature=orderSignature(p);
    const response=await fetch('assets/logo.png');if(!response.ok)throw new Error('Le logo du document ne peut pas être chargé.');
    const bytes=await generateOrderPdf(snapshot,await response.arrayBuffer());
    const record={id:crypto.randomUUID(),version:snapshot.version,createdAt:snapshot.createdAt,signature,snapshot,pdf:bytesToBase64(bytes)};
    p.pdfHistory.push(record);
    const saved=await persist(p);
    if(project()?.id===p.id && step==='order'){render();await openPdfPreview(record);}
    notify(saved?'Le bon PDF a été généré et conservé dans les versions du chantier.':'Le PDF est généré mais sa sauvegarde a échoué. Téléchargez-le avant de fermer cet onglet.');
  } catch(error) {notify(error.message || 'La génération du PDF a échoué. Le dossier est conservé.');}
  finally {
    pdfBusy=false;const currentButton=document.querySelector('#order-form button[type="submit"]');
    if(currentButton){currentButton.disabled=projectIssues(project(),projects).length>0;currentButton.textContent='Générer le brouillon PDF';}
  }
}
async function generateOperational(type,period=null) {
  if(pdfBusy)return;
  if(type!=='PERIOD' && !DOCUMENTS[type])return;
  const p=project();
  if(photoBusy){notify('Attendez la fin de l’ajout de la photo.');return;}
  if(type!=='PERIOD' && projectIssues(p,projects).length){notify('Complétez les informations de base du chantier et des éléments avant génération.');navigate('summary');return;}
  pdfBusy=true;
  document.querySelectorAll('[data-action="generate-document"]').forEach(b=>b.disabled=true);
  try {
    const source=structuredClone(p),version=nextDocumentVersion(p,type);
    const snapshot=type==='PERIOD'?{type:'CO',title:'Récapitulatif consommables',reference:`PÉRIODE ${period.from} / ${period.to}`,version,createdAt:new Date().toISOString(),documentId:`CO-PERIODE-${period.from}-${period.to}-V${String(version).padStart(3,'0')}`,rows:period.rows,period,missing:period.missing}:documentSnapshot(source,type,version);
    const signature=type==='PERIOD'?JSON.stringify(period):documentSignature(source,type);
    const response=await fetch('assets/logo.png');if(!response.ok)throw new Error('Le logo ne peut pas être chargé.');
    const logoBytes=await response.arrayBuffer();let orderRecord=null,newOrder=false;
    if(type==='DP' || type==='FPC'){
      const factorySignature=orderSignature(source);
      orderRecord=[...p.pdfHistory].reverse().find(item=>item.signature===factorySignature);
      if(!orderRecord){const order=orderSnapshot(source,nextVersion(p));const bytes=await generateOrderPdf(order,logoBytes);orderRecord={id:crypto.randomUUID(),version:order.version,createdAt:order.createdAt,signature:factorySignature,snapshot:order,pdf:bytesToBase64(bytes)};newOrder=true;}
      snapshot.sourceOrder={id:orderRecord.id,documentId:orderRecord.snapshot.documentId};
    }
    const bytes=await generateDocumentPdf(snapshot,{logoBytes,orderRecord});
    const record={id:crypto.randomUUID(),type,version,createdAt:snapshot.createdAt,signature,snapshot,pdf:bytesToBase64(bytes)};
    if(newOrder)p.pdfHistory.push(orderRecord);p.documentHistory.push(record);
    const saved=await persist(p);
    if(project()?.id===p.id){navigate('documents');await openPdfPreview(record);}
    notify(saved?'Le document PDF et sa version ont été conservés.':'Le document a été généré, mais la sauvegarde a échoué. Téléchargez-le avant de fermer l’onglet.');
  }catch(error){notify(error.message || 'La génération du document a échoué.');}
  finally{pdfBusy=false;document.querySelectorAll('[data-action="generate-document"]').forEach(b=>b.disabled=false);}
}
async function generateChantierDocument(type){
 if(pdfBusy || !['CO','CC','PL'].includes(type))return;
 const p=chantier();pdfBusy=true;
 try{
  const content=chantierDocumentContent(structuredClone(p),type),signature=JSON.stringify(content),version=nextDocumentVersion(p,'GROUP_'+type),createdAt=new Date().toISOString();
  const title={CO:'Consommables de toutes les commandes',CC:'Compléments de toutes les commandes',PL:'Planning du chantier par compétence'}[type];
  const snapshot={...content,type,title,version,createdAt,documentId:`${type}-CHANTIER-${p.site.reference}-V${String(version).padStart(3,'0')}`};
  const response=await fetch('assets/logo.png');if(!response.ok)throw new Error('Le logo ne peut pas être chargé.');
  const bytes=await generateDocumentPdf(snapshot,{logoBytes:await response.arrayBuffer()});
  const record={id:crypto.randomUUID(),type:'GROUP_'+type,version,createdAt,signature,snapshot,pdf:bytesToBase64(bytes)};
  p.documentHistory.push(record);const saved=await persist(p);if(chantier()?.id===p.id){navigate('chantier');await openPdfPreview(record);}notify(saved?'Le document global du chantier est enregistré.':'Document généré mais non enregistré : téléchargez-le avant de fermer.');
 }catch(error){notify(error.message || 'La génération du document global a échoué.');}finally{pdfBusy=false;}
}
root.addEventListener('click',async event=>{
  const button=event.target.closest('[data-action]');if(!button)return;event.preventDefault();
  const action=button.dataset.action;
  if(pdfBusy && ['pdf-generate','pdf-open','pdf-download','generate-document','generate-chantier-document','document-open','document-download'].includes(action))return;
  if(action==='activate-detailed'){activateDetailed(project());ensureOrderData(project());await persist();render();notify('Questionnaire détaillé activé ; les versions PDF précédentes sont conservées.');return;}
  if(action==='remove-factory-sketch'){const w=project().windows.find(w=>w.id===button.dataset.window);w.factorySketches.splice(Number(button.dataset.index),1);await persist();render();return;}
  if(action==='generate-chantier-document')return generateChantierDocument(button.dataset.type);
  if(action==='validate-preparation'){try{validatePreparation(project());const saved=await persist();render();notify(saved?'Préparation visée et enregistrée.':'Visa non enregistré : exportez le dossier avant de fermer.');}catch(error){notify(error.message);}return;}
  if(action==='generate-document')return generateOperational(button.dataset.type);
  if(action==='document-open' || action==='document-download'){const record=project().documentHistory.find(item=>item.id===button.dataset.id) || chantier().documentHistory.find(item=>item.id===button.dataset.id);if(record)return action==='document-open'?openPdfPreview(record):downloadPdf(record);return;}
  if(action==='add-material'){const w=project().windows.find(item=>item.id===button.dataset.window);w.pose.materials.push({id:crypto.randomUUID(),label:'',quantity:'',unit:'pièce',category:'CC',ref:'',supplier:'',color:''});await persist();render();return;}
  if(action==='remove-material'){const w=project().windows.find(item=>item.id===button.dataset.window);w.pose.materials=w.pose.materials.filter(item=>item.id!==button.dataset.id);await persist();render();return;}
  if(action==='pdf-open' || action==='pdf-download'){const item=project().pdfHistory.find(record=>record.id===button.dataset.id);if(item)return action==='pdf-open'?openPdfPreview(item):downloadPdf(item);return;}
  if(action==='new')return newProject();
  if(action==='example')return newProject(true);
  if(action==='chantier-overview')return navigate('chantier');
  if(action==='select-command'){if(!ordersOf(chantier()).some(c=>c.id===button.dataset.id))return;await persist();currentCommandId=button.dataset.id;activeWindow=null;return navigate('site');}
  if(action==='dashboard'){currentId=null;currentCommandId=null;query='';return navigate('dashboard');}
  if(action==='open'){currentId=button.dataset.id;currentCommandId=currentId;activeWindow=null;return navigate('site');}
  if(action==='step')return navigate(button.dataset.step);
  if(action==='select-window')return navigate('windows',button.dataset.id);
  if(action==='issue')return navigate(button.dataset.step,button.dataset.id);
  if(action==='save'){await persist();return;}
  if(action==='export')return exportCurrent();
  if(['add-window','duplicate'].includes(action) && ordersOf(chantier()).reduce((n,c)=>n+c.windows.length,0)>=500){notify('Le chantier a atteint la limite de 500 repères.');return;}
  if(action==='add-window'){const w=createWindow(crypto.randomUUID());project().windows.push(w);await persist();return navigate('windows',w.id);}
  if(action==='duplicate'){
    const copy=duplicateWindow(windowItem(),crypto.randomUUID());project().windows.push(copy);await persist();navigate('windows',copy.id);notify('Repère dupliqué. Précisez la nouvelle pièce et vérifiez les caractéristiques.');return;
  }
  if(action==='remove-window'){
    if(!confirm('Supprimer ce repère et ses photos du brouillon ?'))return;
    project().windows=project().windows.filter(w=>w.id!==activeWindow);activeWindow=null;await persist();return navigate('windows');
  }
  if(action==='remove-photo'){windowItem().photos.splice(Number(button.dataset.index),1);await persist();render();return;}
  if(action==='review'){if(photoBusy){notify('Attendez la fin de l’ajout de la photo.');return;}await persist();return navigate('summary');}
});
root.addEventListener('input',event=>{
  if(event.target.id==='search'){
    query=event.target.value;
    const selection=event.target.selectionStart;render();const search=document.querySelector('#search');search.focus();try{search.setSelectionRange(selection,selection);}catch{}return;
  }
  const input=event.target;if(!input.dataset.scope)return;
  if(input.dataset.scope==='preparation'){editPreparation(project(),input.name,input.value,input.dataset.check);refreshPreparation(project());persist();return;}
  if(input.dataset.scope==='project'){if(input.name==='installation')changeInstallation(project(),input.value);else changeFamily(project(),input.value);ensureOrderData(project());persist();render();return;}
  let target;
  if(input.dataset.scope==='site'){updateSite(chantier(),project(),input.name,input.value);persist();return;}
  else if(input.dataset.scope==='order')target=project().order;
  else if(input.dataset.scope==='pose')target=project().pose;
  else if(input.dataset.scope==='line-pose' || input.dataset.scope==='wood-side')target=project().windows.find(w=>w.id===input.dataset.window)?.pose;
  else if(input.dataset.scope==='material')target=project().windows.find(w=>w.id===input.dataset.window)?.pose.materials.find(m=>m.id===input.dataset.material);
  else if(input.dataset.scope==='manufacturing')target=project().windows.find(w=>w.id===input.dataset.window)?.manufacturing;
  else target=windowItem();
  if(!target)return;
  if(input.dataset.scope==='wood-side'){target.woodSides=input.checked?[...new Set([...target.woodSides,input.value])]:target.woodSides.filter(side=>side!==input.value);}
  else target[input.name]=input.type==='checkbox'?input.checked:input.value;
  if(isDetailed(project()) && (input.dataset.scope==='manufacturing' && input.name!=='specReferenceReview' || input.dataset.scope==='window' && ['height','width','quantity','color'].includes(input.name))){project().order.pilotConfirmed=false;const w=input.dataset.window?project().windows.find(w=>w.id===input.dataset.window):windowItem();w.manufacturing.specReferenceReview='À vérifier avec le fabricant';const review=document.getElementById(`pdf-${w.id}-specReferenceReview`);if(review)review.value='À vérifier avec le fabricant';}
  if(input.dataset.scope==='line-pose'){const box=document.querySelector(`[data-pose-conditional="${input.name}-${input.dataset.window}"]`);box?.classList.toggle('hidden',input.value!=='yes');}
  if(step==='pose')refreshPoseChecks(project());
  if(input.dataset.scope==='line-pose' && input.name==='fixingMode'){persist();render();return;}
  if(input.name==='ventilation'){
    if(input.value==='none')target.ventSide='';
    document.querySelector('#vent-side').classList.toggle('hidden',input.value==='none');
    const side=document.querySelector('[name="ventSide"]');side.required=input.value!=='none';if(input.value==='none')side.value='';
  }
  if(input.name==='deliveryMode')document.querySelector('#other-delivery')?.classList.toggle('hidden',input.value!=='other');
  if(step==='order')refreshOrderCompleteness(project());
  if(input.dataset.scope==='manufacturing' && (profileOf(project()) || isDetailed(project()))){const w=project().windows.find(w=>w.id===input.dataset.window);const controllers=new Set([...(profileOf(project())?.fields || []),...allDetailedQuestions(project())].flatMap(q=>Object.keys(q.when || {})));if(controllers.has(input.name)){clearInactiveProfileFields(project(),w);clearInactiveDetailed(project(),w);persist();render();return;}}
  if(input.dataset.scope==='window' && input.name==='color' && project().order)project().order.pilotConfirmed=false;
  if(input.dataset.scope==='manufacturing' && ['renovationSill','compensation','totalRemovalFixing','specialDtBrackets','linedFixing'].includes(input.name)){if(target.specialDtBrackets==='Avec pattes spéciales DT')target.linedFixing='';if(target.totalRemovalFixing!=='Pattes de fixation' && target.linedFixing!=='Pattes de fixation')target.bracketAttachment='';if(!needsSillNose(target))target.sillNose='';if(!needsCompensation(target))target.compensationThickness='';persist();render();return;}
  const hint=input.closest('.field')?.querySelector('.error-text');if(hint){hint.textContent='';hint.classList.remove('error-text');input.removeAttribute('aria-invalid');}
  persist();
});
root.addEventListener('submit',async event=>{
  event.preventDefault();
  if(event.target.id==='add-order-form'){try{const values=new FormData(event.target),c=activateDetailed(addOrder(chantier(),values.get('family'),crypto.randomUUID(),projects));currentCommandId=c.id;activeWindow=null;await persist(c);navigate('site');notify('Commande ajoutée au chantier. Renseignez ses références et caractéristiques.');}catch(error){notify(error.message);}return;}
  if(event.target.id==='order-form'){await generatePdf();return;}
  if(event.target.id==='period-form'){try{const values=new FormData(event.target);const period=periodConsumables(flattenOrders(projects),values.get('from'),values.get('to'));await generateOperational('PERIOD',period);}catch(error){notify(error.message);}return;}
  if(event.target.id==='site-form'){const found=siteErrors(project(),projects);if(Object.keys(found).length)return showErrors(found);await persist();navigate('windows');}
  if(event.target.id==='window-form'){const found=windowErrors(windowItem(),project());if(Object.keys(found).length)return showErrors(found);await persist();notify('Les informations de ce repère sont complètes.');errors={};render();}
});
root.addEventListener('change',async event=>{
  if(event.target.id==='active-command'){await persist();if(ordersOf(chantier()).some(c=>c.id===event.target.value)){currentCommandId=event.target.value;activeWindow=null;navigate('site');}return;}
  if(event.target.id==='project-import'){
    const file=event.target.files[0];if(!file)return;
    try{if(file.size>50*1024*1024)throw new Error('Fichier trop volumineux (50 Mo maximum).');const p=importProject(await file.text(),projects,crypto.randomUUID());for(const c of ordersOf(p)){ensureOrderData(c);ensurePoseData(c);}await saveProject(p);projects.push(p);currentId=p.id;currentCommandId=p.id;activeWindow=null;navigate('site');notify('Dossier importé comme une nouvelle copie. Les versions PDF d’origine sont conservées.');}catch(error){notify(error.message || 'L’import a échoué.');}return;
  }

  if(event.target.classList.contains('factory-sketch-input')){const file=event.target.files[0],p=project(),w=p.windows.find(w=>w.id===event.target.dataset.window);if(!file || !w)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>12*1024*1024){notify('Croquis JPG, PNG ou WebP requis, 12 Mo maximum.');return;}w.factorySketches ||= [];if(w.factorySketches.length>=2)return;photoBusy=true;try{const bitmap=await createImageBitmap(file),scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();w.factorySketches.push({name:file.name,data:canvas.toDataURL('image/jpeg',.9)});await persist(p);if(project()?.id===p.id)render();notify('Croquis ajouté au bon usine.');}catch(error){notify('Le croquis ne peut pas être lu.');}finally{photoBusy=false;}return;}
  if(event.target.id!=='photo-file')return;
  const file=event.target.files[0];if(!file)return;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>12*1024*1024){notify('Choisissez une photo JPG, PNG ou WebP de 12 Mo maximum.');event.target.value='';return;}
  const p=project(),w=windowItem();if(w.photos.length>=4)return;
  photoBusy=true;event.target.disabled=true;
  try {
    const bitmap=await createImageBitmap(file);const scale=Math.min(1,1400/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
    if(!p.windows.includes(w))return;
    w.photos.push({name:file.name,data:canvas.toDataURL('image/jpeg',.8)});await persist(p);notify('Photo ajoutée au repère.');
  } catch {notify('Cette photo ne peut pas être lue. Essayez un autre fichier.');}
  finally {photoBusy=false;if(project()?.id===p.id && step==='windows')render();}
});
window.addEventListener('beforeunload',event=>{if(saveFailed || photoBusy || pendingSaves || pdfBusy){event.preventDefault();event.returnValue='';}});
try {projects=await openStore();flattenOrders(projects).forEach(p=>{ensureOrderData(p);ensurePoseData(p);});render();}
catch(error) {if(serverMode){root.innerHTML='<main class="storage-error"><h1>Connexion au serveur interrompue.</h1><p>Reconnectez-vous puis rechargez vos chantiers.</p><a href="/login/">Se connecter</a></main>';throw error;}root.innerHTML=`<main class="storage-error"><h1>Le stockage local est indisponible.</h1><p>Autorisez le stockage de ce site dans votre navigateur puis rechargez la page pour conserver vos brouillons.</p><button class="button primary" onclick="location.reload()">Réessayer</button></main>`;}
