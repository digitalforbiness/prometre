import {manualJointLengths} from './detailed-model.js';
import {CATALOG,profileFieldLabels} from './catalog.js?v=families-20261108';
import {renovationFields, totalRemovalFields, linedRemovalFields} from './renovation.js?v=families-20261108';
import {PDFDocument, StandardFonts, rgb} from './vendor/pdf-lib.esm.min.js';
import {validNumber, num,fixingsFor} from './pose-model.js?v=families-20261108';

const W=595.28,H=841.89,M=36,CW=W-2*M;
const colors={navy:rgb(0,.298,.459),muted:rgb(.40,.49,.54),border:rgb(.85,.89,.92),pale:rgb(.95,.97,.98),yellow:rgb(1,.96,.85)};
const date=value=>value?new Intl.DateTimeFormat('fr-FR',{dateStyle:'long'}).format(new Date(value+'T12:00:00')):'Non définie';
const amount=value=>value===null?'À préciser':new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(value);

class Layout{
  constructor(doc,font,bold,snapshot,logo){Object.assign(this,{doc,font,bold,s:snapshot,logo});this.owned=[];this.y=0;}
  clean(value){
    const text=String(value??'').normalize('NFC').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/\t/g,' ').replace(/[\u2010-\u2015\u2212]/g,'-').replace(/[\u202f\u00a0]/g,' ');
    for(const char of text.replace(/[\r\n]/g,''))try{this.font.encodeText(char);}catch{throw new Error(`Le caractère « ${char} » n’est pas pris en charge dans le PDF. Remplacez-le dans les informations de pose.`);}
    return text;
  }
  wrap(value,width=CW,size=9,font=this.font){
    const result=[];
    for(const paragraph of this.clean(value).split(/\r?\n/)){
      let line='';
      for(const word of paragraph.split(/\s+/).filter(Boolean)){
        if(font.widthOfTextAtSize((line?line+' ':'')+word,size)<=width){line+=(line?' ':'')+word;continue;}
        if(line){result.push(line);line='';}
        for(const char of word){if(font.widthOfTextAtSize(line+char,size)>width){result.push(line);line='';}line+=char;}
      }result.push(line);
    }return result;
  }
  text(value,x,top,size=9,color=colors.navy,font=this.font){this.page.drawText(this.clean(value),{x,y:H-top-size,size,color,font});}
  rect(top,height,color=colors.pale){this.page.drawRectangle({x:M,y:H-top-height,width:CW,height,color});}
  newPage(section=''){
    this.page=this.doc.addPage([W,H]);this.owned.push(this.page);
    if(this.logo){const height=25;this.page.drawImage(this.logo,{x:M,y:H-34-height,width:height*this.logo.width/this.logo.height,height});}
    else this.text('PROMÉTRÉ',M,34,18,colors.navy,this.bold);
    const title=this.s.type==='FPC'?'PRÉPARATION CHANTIER':this.s.title.toLocaleUpperCase('fr');
    const size=Math.min(15,220/Math.max(1,this.bold.widthOfTextAtSize(this.clean(title),1)));
    this.text(title,W-M-220,35,size,colors.navy,this.bold);
    this.page.drawLine({start:{x:M,y:H-77},end:{x:W-M,y:H-77},color:colors.border,thickness:.6});
    this.y=91;if(section){this.paragraph(section,8,colors.muted);}
    this.rect(this.y,28,colors.yellow);this.text('DOCUMENT DE TRAVAIL - À VALIDER',M+9,this.y+8,8,colors.navy,this.bold);this.y+=42;
  }
  ensure(height,section='Suite du document'){if(this.y+height>H-66)this.newPage(section);}
  heading(title){const rows=this.wrap(title,CW,12,this.bold);this.ensure(rows.length*16+25,title);for(const row of rows){this.text(row,M,this.y,12,colors.navy,this.bold);this.y+=16;}this.y+=9;}
  paragraph(value,size=9,color=colors.navy){for(const row of this.wrap(value,CW,size)){this.ensure(15);this.text(row,M,this.y,size,color);this.y+=14;}this.y+=6;}
  labeled(label,value){if(value?.trim())this.paragraph(`${label} : ${value}`);}
  table(headers,rows,widths){
    const scaled=widths.map(w=>w*CW/widths.reduce((a,b)=>a+b,0));
    const header=()=>{this.ensure(48);this.rect(this.y,27,colors.navy);let x=M;headers.forEach((cell,i)=>{this.text(cell,x+5,this.y+8,7,rgb(1,1,1),this.bold);x+=scaled[i];});this.y+=27;};header();
    for(const cells of rows){
      const wrapped=cells.map((cell,i)=>this.wrap(cell,scaled[i]-10,8));
      let offset=0;
      const length=Math.max(...wrapped.map(lines=>lines.length));
      while(offset<length){
        if(H-66-this.y<30){this.newPage('Tableau / suite');header();}
        const count=Math.max(1,Math.min(length-offset,Math.floor((H-66-this.y-14)/12))),height=count*12+14;
        this.rect(this.y,height);let x=M;
        wrapped.forEach((lines,i)=>{lines.slice(offset,offset+count).forEach((line,j)=>this.text(line,x+5,this.y+7+j*12,8));x+=scaled[i];});
        this.y+=height+3;offset+=count;
      }
    }this.y+=12;
  }
  needs(rows,{raw=false}={}){
    if(!rows.length){this.paragraph('Aucun besoin renseigné dans cette rubrique.',9,colors.muted);return;}
    this.table(['Produit / référence','Quantité','Unité','Fournisseur / coloris'],rows.map(row=>[`${row.label}\nRéf. ${row.ref || 'À préciser'}${row.reperes?'\nRep. '+row.reperes.join(', '):''}`,amount(row.quantity===null?null:raw?Math.round(row.quantity*100)/100:row.quantity),row.unit,`${row.supplier || 'À préciser'}${row.color?'\n'+row.color:''}`]),[225,65,65,168]);
    if(raw)this.paragraph('Les cartouches par repère sont des besoins bruts équivalents. L’approvisionnement est arrondi au supérieur après cumul par produit au niveau du chantier.',8,colors.muted);
  }
  async appendOrder(record){
    if(!record){this.paragraph('Bon de commande non joint : génération du bon de travail à réaliser.',9,colors.muted);return;}
    const bytes=Uint8Array.from(atob(record.pdf),char=>char.charCodeAt(0));const source=await PDFDocument.load(bytes);
    for(const p of await this.doc.copyPages(source,source.getPageIndices()))this.doc.addPage(p);
  }
  async photo(photo,repere){
    this.ensure(180,`Photos du repère ${repere}`);
    let image;
    try{const data=Uint8Array.from(atob(photo.data.split(',')[1]),char=>char.charCodeAt(0));image=photo.data.startsWith('data:image/png')?await this.doc.embedPng(data):await this.doc.embedJpg(data);}
    catch{throw new Error(`La photo « ${photo.name} » du repère ${repere} ne peut pas être intégrée. Remplacez-la avant génération.`);}
    const scale=Math.min(235/image.width,155/image.height);const width=image.width*scale,height=image.height*scale;
    this.page.drawImage(image,{x:M,y:H-this.y-height,width,height});this.y+=height+7;this.paragraph(photo.name,7,colors.muted);
  }
  finish(){
    const pages=this.doc.getPages();for(let i=0;i<pages.length;i++){
      this.page=pages[i];const isOwned=this.owned.includes(this.page);
      if(isOwned){this.page.drawLine({start:{x:M,y:46},end:{x:W-M,y:46},color:colors.border,thickness:.6});
        for(const [n,row] of this.wrap(this.s.documentId,CW-75,7).entries())this.text(row,M,H-37+n*9,7,colors.muted);
        this.text(`${i+1} / ${pages.length}`,W-M-34,H-37,8,colors.muted);
        this.text('VERSION DE TRAVAIL / CONTRÔLE MÉTIER REQUIS',M,H-21,6,colors.muted);
      }else this.text(`Annexe CU / Dossier ${this.s.type} - page ${i+1} sur ${pages.length}`,M,H-9,5,colors.muted);
    }
  }
}
function siteCover(l,s){
  l.heading(s.reference);l.paragraph(`Version de travail ${s.version} / ${new Intl.DateTimeFormat('fr-FR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Paris'}).format(new Date(s.createdAt))}`,8,colors.muted);
  if(s.site){l.labeled('Client',s.site.client);l.labeled('Téléphone',s.site.phone);l.labeled('Chantier',s.site.address);l.labeled('Accès',s.site.access);l.paragraph(`Pose prévisionnelle : ${date(s.site.date)}`);}
  else if(s.client)l.labeled('Client',s.client);
}
function missing(l,items){if(items?.length){l.heading('Informations à compléter');for(const item of items)l.paragraph(`- ${item}`,8,colors.muted);}}
function ruleNote(l){l.paragraph('Calculs selon les cotes de fabrication ou les longueurs réelles saisies. Marges, rendements et références à valider. Hors conditionnements commerciaux. Cartouches arrondies après regroupement ; autres quantités à deux décimales.',8,colors.muted);}
function preparationControl(l,form,id,label,control={}){
  l.ensure(105,`Contrôle / ${label}`);l.heading(label);
  const top=l.y;const radio=form.createRadioGroup(`controle_${id}`);
  radio.addOptionToPage('Complet',l.page,{x:M,y:H-top-15,width:13,height:13,borderWidth:1});l.text('Complet',M+20,top,9);
  radio.addOptionToPage('Incomplet',l.page,{x:M+100,y:H-top-15,width:13,height:13,borderWidth:1});l.text('Incomplet',M+120,top,9);
  if(['complete','incomplete'].includes(control.status))radio.select(control.status==='complete'?'Complet':'Incomplet');
  for(const x of [M,M+100])l.page.drawCircle({x:x+6.5,y:H-top-8.5,size:6.5,borderWidth:.7,borderColor:colors.muted});
  l.text('Manquants / précisions',M,top+25,8,colors.muted);
  const field=form.createTextField(`manquants_${id}`);field.enableMultiline();field.setText(control.missing || '');field.addToPage(l.page,{x:M,y:H-top-76,width:CW,height:35,borderWidth:.6,borderColor:colors.border});field.setFontSize(9);l.y=top+87;
  l.page.drawRectangle({x:M,y:H-top-76,width:CW,height:35,borderWidth:.6,borderColor:colors.border});
}

export async function generateDocumentPdf(snapshot,{logoBytes=null,orderRecord=null}={}){
  const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold),logo=logoBytes?await doc.embedPng(logoBytes):null;
  const l=new Layout(doc,font,bold,snapshot,logo),s=snapshot;
  doc.setTitle(`${s.title} - ${s.reference}`);doc.setAuthor('Prométré');doc.setCreationDate(new Date(s.createdAt));doc.setSubject('Document de travail à valider - aucun envoi automatique');
  l.newPage();siteCover(l,s);
  if(s.type==='DP' || s.type==='FPC'){
    l.labeled('Entreprise',s.company);l.labeled('Contact / métreur',s.contact);
    l.heading('Sécurité et préparation de l’intervention');
    l.labeled('Sécurité / poste de travail',s.pose.safety);l.labeled('Manutention',s.pose.handling);l.labeled('Outillage',s.pose.tools);l.labeled('Consignes générales',s.pose.instructions);
    l.paragraph(`Configuration : ${s.order.configuration} Durée prévue : ${validNumber(s.pose.hours)?amount(num(s.pose.hours)):'à préciser'} h d’équipe / ${validNumber(s.pose.teamSize,{integer:true})?s.pose.teamSize:'?'} personne(s).`);
    l.paragraph(orderRecord?`Copie jointe : ${orderRecord.snapshot.documentId}. Bon de travail non transmis à l’usine. La pagination d’origine du bon est conservée.`:'Bon de commande non joint.',8,colors.muted);
    if(s.missing.length)l.paragraph(`${s.missing.length} information(s) de pose à compléter ; liste en fin de document.`,8,colors.muted);
    await l.appendOrder(orderRecord);
    l.newPage(s.type==='DP'?'Instructions par repère':'Préparation et regroupage');
  }
  if(s.type==='DP'){
    for(const w of s.windows){
      l.ensure(150,`Repère ${w.repere}`);l.heading(`Repère ${w.repere} / ${w.room}`);const orderLine=s.order.lines.find(line=>line.repere===w.repere);
      const m=orderLine?.manufacturing || {};
      const nonWindow=CATALOG[s.order.family]?.kind && CATALOG[s.order.family].kind!=='window',manualJoints=nonWindow || manualJointLengths({manufacturing:m});
      if(s.order.family || s.order.configuration.startsWith('PVC 70'))l.labeled('Coloris',orderLine?.color===undefined?'Blanc':orderLine.color);
      if(orderLine?.fieldLabels)for(const [key,label] of Object.entries(orderLine.fieldLabels))l.labeled(label,m[key]);
      else if(s.order.family)for(const [key,label] of Object.entries(profileFieldLabels({family:s.order.family},m)))l.labeled(label,m[key]);
      l.paragraph(s.order.questionnaireVersion?`TYPE DE POSE : ${m.specPose || m.poseMode || 'à préciser'}`:nonWindow?`TYPE DE POSE : ${m.poseMode || 'à préciser'}`:s.order.configuration.includes('dépose totale avec doublage')?'TYPE DE POSE : DÉPOSE TOTALE AVEC DOUBLAGE / DORMANT RÉNOVATION':m.totalRemovalPosition?`TYPE DE POSE : DÉPOSE TOTALE SANS DOUBLAGE / ${m.totalRemovalPosition}`:m.renovationPose?`TYPE DE POSE : DORMANT RÉNOVATION / ${m.renovationPose}`:'TYPE DE POSE : APPLIQUE AVEC DOUBLAGE',10);
      if(s.order.configuration.includes('dépose totale avec doublage')){l.paragraph('Déposer intégralement le dormant existant ; contrôler le doublage et les tapées.');for(const [key,label] of Object.entries(linedRemovalFields(m)))l.labeled(label,m[key]);if(m.specialDtBrackets==='Avec pattes spéciales DT')l.paragraph('Fixation des pattes spéciales DT : vis pentures 6 x 60 et chevilles nylon ; quantités à contrôler dans les fournitures.');}
      if(m.totalRemovalPosition){l.paragraph('Déposer intégralement le dormant existant ; contrôler le support et prévoir les reprises.');for(const [key,label] of Object.entries(totalRemovalFields(m)))if(key!=='totalRemovalPosition')l.labeled(label,m[key]);}
      if(m.renovationPose)for(const [key,label] of Object.entries(renovationFields(m)))if(key!=='renovationPose')l.labeled(label,m[key]);
      l.paragraph(`${w.quantity} élément(s) / H ${w.height} x L ${w.width} mm.`);
      if(orderLine?.totalLeaves!==undefined)l.paragraph(`Nombre total de vantaux : ${orderLine.totalLeaves}.`);
      if(orderLine?.dimensionLabel)l.paragraph(`Référence des mesures : ${orderLine.dimensionLabel}.`);
      const v=w.pose;l.labeled('Support',v.support);
      l.paragraph(`Fixations par élément : ${fixingsFor({...w,manufacturing:m,productFamily:s.order.family}) ?? 'à préciser'} / ${v.fixingRef || 'référence à préciser'}.`);
      if(v.removal==='yes')l.paragraph(`Dépose de l’existant / ${v.disposal==='remove'?'enlèvement par l’entreprise':v.disposal==='client'?'conservation par le client':'destination à préciser'}.`);
      l.labeled('Instructions de pose',v.instructions);
      const sides={perimeter:'quatre côtés (2H + 2L)',three:'deux montants et une traverse (2H + L)',sides:'deux montants (2H)'};
      for(const [key,label] of [['silicone','Silicone'],['acrylic','Joint acrylique']])if(v[key]==='yes')l.paragraph(`${label} : ${manualJoints?`${v[key+'Length'] || '?'} m (longueur saisie)`:sides[v[key+'Sides']]} / ${v[key+'Color'] || 'coloris à préciser'} / rendement ${v[key+'Yield'] || '?'} m par cartouche.`);
      if(v.band==='yes')l.paragraph(`Bande précomprimée : ${manualJoints?`${v.bandLength || '?'} m saisis avant marge`:'périmètre fabrication'} + ${v.bandMargin || '?'} % de marge.`);
      if(v.wood==='yes'){const labels={bottom:'traverse basse',top:'traverse haute',left:'montant gauche',right:'montant droit'};l.paragraph(`Tasseaux : ${v.woodSides.map(side=>labels[side]).join(', ') || 'emplacements à préciser'}.`);}
      for(const photo of w.photos)await l.photo(photo,w.repere);
      l.heading('Fournitures de ce repère');const rows=s.needs.lines.find(line=>line.repere===w.repere)?.rows || [];l.needs(rows,{raw:true});
      l.paragraph('Les quantités de ce repère tiennent compte du nombre d’éléments identiques. Les besoins supplémentaires sont issus des quantités saisies par le métreur.',8,colors.muted);
    }
    l.heading('Total consommables du chantier');l.needs(s.needs.consumables);l.heading('Total compléments du chantier');l.needs(s.needs.complements);ruleNote(l);missing(l,s.missing);
  }else if(s.type==='FPC'){
    l.heading('Menuiseries à regrouper');l.table(['Repère','Qté',s.order.questionnaireVersion?'H x L relevées (mm)':'Dimensions H x L (mm)','Coloris'],s.order.lines.map(w=>[w.repere,w.quantity,`${w.height} x ${w.width} mm`,w.color===undefined?'Blanc':w.color]),[45,35,180,263]);
    for(const line of s.order.lines)if(line.totalLeaves!==undefined)l.paragraph(`Repère ${line.repere} : ${line.totalLeaves} vantaux à préparer.`,9);
    l.heading('Consommables à préparer');l.needs(s.needs.consumables);l.heading('Produits complémentaires');l.needs(s.needs.complements);l.labeled('Remarques complémentaires',s.pose.purchaseNotes);ruleNote(l);
    l.newPage('Contrôles du préparateur / champs remplissables');l.paragraph('Renseignez les contrôles et les manquants dans un lecteur PDF compatible. Les champs remplis dans le fichier téléchargé ne sont pas synchronisés avec l’application.',8,colors.muted);
    if(s.preparation)l.paragraph(s.preparation.state==='validated'?`Visa interne enregistré : ${s.preparation.preparer} / ${s.preparation.date}.`:s.preparation.state==='outdated'?'VISA À RENOUVELER : les données du dossier ont changé.':'Préparation en cours : visa non enregistré.',9,colors.muted);
    const form=doc.getForm();for(const [id,label] of [['securite','Sécurité / accès / manutention / outillage'],['menuiseries','Menuiseries'],['consommables','Consommables'],['complements','Produits complémentaires']])preparationControl(l,form,id,label,s.preparation?.checks?.[id]);
    l.ensure(95,'Identification du préparateur');l.heading('Identification du préparateur');
    for(const [key,label,x,width] of [['preparateur','Nom et visa (texte)',M,330],['date_preparation','Date',M+350,173]]){
      l.text(label,x,l.y,8,colors.muted);const field=form.createTextField(key);field.setText(key==='preparateur'?(s.preparation?.preparer || ''):(s.preparation?.date || ''));field.addToPage(l.page,{x,y:H-l.y-40,width,height:25,borderWidth:.6,borderColor:colors.border});field.setFontSize(9);
      l.page.drawRectangle({x,y:H-l.y-40,width,height:25,borderWidth:.6,borderColor:colors.border});
    }l.y+=60;form.updateFieldAppearances(font);missing(l,s.missing);
  }else if(s.type==='CO' || s.type==='CC'){
    l.heading(s.type==='CO'?'Consommables à approvisionner':'Produits complémentaires à approvisionner');l.needs(s.rows);ruleNote(l);
    if(s.type==='CC'){l.labeled('Observations issues de la commande usine',s.factoryNotes);l.labeled('Remarques complémentaires',s.notes);l.paragraph('Cette liste prépare les achats. Elle ne passe aucune commande fournisseur.',8,colors.muted);}
    missing(l,s.missing);
    if(s.commands){l.heading('Commandes incluses dans cet état');for(const c of s.commands)l.paragraph(`${c.reference} / ${c.family} / ${c.supplier || 'Usine à préciser'}`,8);}
    if(s.period){l.heading('Périmètre du récapitulatif');l.paragraph(`Dates de pose du ${date(s.period.from)} au ${date(s.period.to)}, bornes incluses.`);for(const p of s.period.projects)l.paragraph(`${p.reference} / ${date(p.date)}`,8);if(!s.period.projects.length)l.paragraph('Aucun chantier avec une date de pose dans cette période.');if(s.period.undated.length)l.paragraph(`Chantiers sans date exclus : ${s.period.undated.join(', ')}.`,8,colors.muted);}
  }else if(s.type==='PL' && s.planning){
    l.heading('Charge du chantier par compétence');
    l.table(['Compétence','Éléments','Heures équipe','Heures-personnes'],s.planning.map(r=>[r.competence,String(r.units),amount(r.hours),amount(r.personHours)]),[190,65,130,138]);
    l.paragraph('Temps à pied d’œuvre, hors trajet et chargement. Les durées et effectifs inconnus restent à préciser. Cette information ne constitue pas une affectation d’équipe.',9);
    l.heading('Commandes et dates prévisionnelles de pose');
    for(const c of s.commands)l.paragraph(`${c.reference} / ${c.family} / ${c.supplier || 'Usine à préciser'} / Pose : ${date(c.date)}`,9);
    missing(l,s.planning.flatMap(r=>r.missing.map(ref=>`${ref} : durée ou effectif à préciser.`)));
  }else if(s.type==='PL'){
    l.heading('Charge prévisionnelle / compétence éléments');
    l.table(['Famille','Éléments','Heures d’équipe','Effectif','Heures-personnes'],[[s.family,String(s.units),amount(s.hours),s.teamSize===null?'À préciser':String(s.teamSize),amount(s.hours===null || s.teamSize===null?null:s.hours*s.teamSize)]],[110,65,110,80,158]);
    l.paragraph(`Date prévisionnelle de pose : ${date(s.date)}.`);
    l.paragraph('La durée est saisie une seule fois pour l’ensemble de la commande. Elle n’est pas multipliée par le nombre d’éléments. Charge en heures-personnes = heures d’équipe × effectif.',9);
    l.paragraph('Temps à pied d’œuvre, hors trajet et chargement. Cette information ne constitue pas une affectation d’équipe ni un engagement de planning.',8,colors.muted);
    const items=[];if(s.hours===null)items.push('Durée de pose à renseigner.');if(s.teamSize===null)items.push('Effectif à renseigner.');if(!s.date)items.push('Date de pose à renseigner.');missing(l,items);
  }
  l.finish();return doc.save();
}
