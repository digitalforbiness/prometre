import {CATALOG,profileFieldLabels,profileBaseFields} from './catalog.js?v=families-20261108';
import {RENOVATION_FIELDS, renovationFields, totalRemovalFields, linedRemovalFields} from './renovation.js?v=families-20261108';
import {PDFDocument, StandardFonts, rgb} from './vendor/pdf-lib.esm.min.js';
import {PRODUCT_FIELDS} from './order-model.js?v=families-20261108';

// Generated entirely on the user's device. No external service receives order data.
export async function generateOrderPdf(snapshot, logoBytes=null) {
  const profile=CATALOG[snapshot.family];
  const family=snapshot.familyLabel || (snapshot.template?.startsWith('prometre-pvc70')?'PVC 70':'PVC 60');
  const lined=snapshot.template==='prometre-pvc70-total-removal-lined-v1';
  const totalRemoval=snapshot.template==='prometre-pvc70-total-removal-v1';
  const renovation=snapshot.template==='prometre-pvc70-renovation-v1';
  const fields=family==='PVC 70'?{...PRODUCT_FIELDS,range:'Gamme PVC 70',frameDepth:'Épaisseur totale du dormant (mm)'}:PRODUCT_FIELDS;
  const doc=await PDFDocument.create();
  const regular=await doc.embedFont(StandardFonts.Helvetica);
  const bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const navy=rgb(0,.298,.459), blue=rgb(0,.486,.761), muted=rgb(.40,.49,.54), border=rgb(.85,.89,.92), pale=rgb(.95,.97,.98), yellow=rgb(1,.96,.85);
  const W=595.28,H=841.89,M=36,CW=W-M*2;
  let page,y;
  let logo;
  if(logoBytes)logo=await doc.embedPng(logoBytes);
  function clean(value) {
    const result=String(value ?? '').normalize('NFC').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/\t/g,' ').replace(/[\u2010-\u2015\u2212]/g,'-').replace(/[\u202f\u00a0]/g,' ');
    for(const character of result.replace(/\n|\r/g,'')) {
      try {regular.encodeText(character);} catch {throw new Error(`Le caractère « ${character} » n’est pas pris en charge dans le PDF. Remplacez-le dans les informations usine.`);}
    }
    return result;
  }
  function lines(text,width,size=9,font=regular) {
    const output=[];
    for(const paragraph of clean(text).split(/\r?\n/)) {
      let line='';
      for(const word of paragraph.split(/\s+/).filter(Boolean)) {
        if(font.widthOfTextAtSize((line?line+' ':'')+word,size)<=width){line+=(line?' ':'')+word;continue;}
        if(line){output.push(line);line='';}
        for(const char of word){if(font.widthOfTextAtSize(line+char,size)>width){output.push(line);line='';}line+=char;}
      }
      output.push(line);
    }
    return output;
  }
  function text(value,x,top,size=9,color=navy,font=regular) {page.drawText(clean(value),{x,y:H-top-size,size,color,font});}
  function block(value,x,top,width,size=9,color=navy,font=regular,leading=13) {
    const wrapped=lines(value,width,size,font);wrapped.forEach((line,i)=>text(line,x,top+i*leading,size,color,font));return wrapped.length*leading;
  }
  function rect(x,top,width,height,color) {page.drawRectangle({x,y:H-top-height,width,height,color});}
  function line(top){page.drawLine({start:{x:M,y:H-top},end:{x:W-M,y:H-top},color:border,thickness:.6});}
  function newPage(section=`Bon de commande ${family}`) {
    page=doc.addPage([W,H]);
    if(logo){const height=28,width=height*logo.width/logo.height;page.drawImage(logo,{x:M,y:H-38-height,width,height});}
    else text('PROMÉTRÉ',M,38,20,navy,bold);
    text('BON DE COMMANDE',W-214,36,17,navy,bold);
    block(`${family}${snapshot.questionnaireVersion?' / CONFIGURATION PAR REPÈRE':profile && profile.kind!=='window'?'':` / DORMANT ${renovation || totalRemoval || lined?'RÉNOVATION':'NEUF'}`}`,W-214,59,178,8,blue,bold,10);
    line(86);y=100;
    text(section,M,y,9,muted);y+=19;
    rect(M,y,CW,31,yellow);text('DOCUMENT DE TRAVAIL - À VALIDER',M+10,y+9,9,navy,bold);y+=44;
  }
  function ensure(height,section) {if(y+height>H-70)newPage(section);}
  function section(title) {ensure(40,title);text(title,M,y,12,navy,bold);y+=23;}
  function paragraph(value,size=9,color=navy) {
    for(const row of lines(value,CW,size)){ensure(15,'Suite du bon de commande');text(row,M,y,size,color);y+=14;}
    y+=6;
  }
  function infoPair(leftTitle,leftValue,rightTitle,rightValue) {
    const gap=18,half=(CW-gap)/2;
    const height=Math.max(lines(leftValue || 'À renseigner',half-20).length,lines(rightValue || 'À renseigner',half-20).length)*13+42;
    // Addresses and contacts are capped by the UI; wrap long tokens without clipping.
    ensure(height+12,'Coordonnées de commande');
    for(const [x,title,value] of [[M,leftTitle,leftValue],[M+half+gap,rightTitle,rightValue]]){
      rect(x,y,half,height,pale);text(title,x+10,y+10,8,muted,bold);block(value || 'À renseigner',x+10,y+28,half-20);
    }
    y+=height+12;
  }
  const val=v=>v?.trim() || 'À renseigner';
  const formattedDate=snapshot.order.deliveryDate?new Intl.DateTimeFormat('fr-FR',{dateStyle:'long',timeZone:'Europe/Paris'}).format(new Date(snapshot.order.deliveryDate+'T12:00:00Z')):'À renseigner';
  const generated=new Intl.DateTimeFormat('fr-FR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Paris'}).format(new Date(snapshot.createdAt));
  doc.setTitle(`Bon de commande ${family} - ${snapshot.reference}`);doc.setAuthor('Prométré');doc.setSubject('Document de travail à valider - aucun envoi usine');
  doc.setCreationDate(new Date(snapshot.createdAt));doc.setModificationDate(new Date(snapshot.createdAt));
  newPage();
  section('Référence du dossier');
  paragraph(snapshot.reference,15,navy);
  paragraph(`Version de travail ${snapshot.version} / Édition du ${generated}`,8,muted);
  infoPair('ENTREPRISE COMMANDITAIRE',`${val(snapshot.order.company)}\n${val(snapshot.order.companyAddress)}`,'DESTINATAIRE USINE',`${val(snapshot.order.supplier)}\nCode client : ${val(snapshot.order.account)}`);
  infoPair('CONTACT / MÉTREUR',`${val(snapshot.order.contact)}\n${val(snapshot.order.companyPhone)}\n${val(snapshot.order.companyEmail)}`,'LIVRAISON SOUHAITÉE',`${formattedDate}\n${val(snapshot.order.deliveryAddress)}`);
  section(snapshot.questionnaireVersion?'Configuration détaillée de la commande':'Configuration du parcours pilote');
  paragraph(snapshot.configuration,9);
  paragraph(snapshot.order.pilotConfirmed?'Configuration déclarée confirmée par le saisissant. Compatibilités usine à vérifier.':'Configuration non confirmée : contrôle du devis nécessaire.',8,muted);
  const widths=[32,27,75,75,135,179.28];
  const headers=snapshot.questionnaireVersion?['Rep.','Qté','H relevée','L relevée','Produit / type','Pose / dormant']:profile && profile.kind!=='window'?['Rep.','Qté','H (mm)','L (mm)','Référence produit','Pose']:['Rep.','Qté','H fab. (mm)','L fab. (mm)','Vantail principal','Ventilation'];
  function tableHeader(){ensure(47,'Lignes de commande');rect(M,y,CW,28,navy);let x=M;headers.forEach((header,i)=>{text(header,x+6,y+9,7,rgb(1,1,1),bold);x+=widths[i];});y+=28;}
  section('Lignes de commande');tableHeader();
  snapshot.lines.forEach((item,i)=>{
    const cells=snapshot.questionnaireVersion?[item.repere,item.quantity,item.height,item.width,item.manufacturing.specProduct || item.manufacturing.modelRef || item.manufacturing.typeCode,item.manufacturing.specPose || item.manufacturing.poseMode]:profile && profile.kind!=='window'?[item.repere,item.quantity,item.height,item.width,item.manufacturing.modelRef || item.manufacturing.typeCode,item.manufacturing.poseMode || 'À préciser']:[item.repere,item.quantity,item.height,item.width,item.opening==='left'?'Gauche / vue INT':'Droit / vue INT',item.ventilation==='none'?'Sans ventilation':`Mortaise / ${item.ventSide==='left'?'gauche':'droite'} vue INT`];
    const height=Math.max(30,...cells.map((cell,j)=>lines(cell,widths[j]-12,8,j===0?bold:regular).length*12+18));
    if(y+height>H-70){newPage('Lignes de commande / suite');tableHeader();}
    if(i%2===0)rect(M,y,CW,height,pale);
    let x=M;cells.forEach((cell,j)=>{block(cell,x+6,y+10,widths[j]-12,8,navy,j===0?bold:regular,12);x+=widths[j];});y+=height;
  });
  y+=13;paragraph(`${snapshot.lines.length} repère(s) / ${snapshot.lines.reduce((sum,item)=>sum+Number(item.quantity),0)} élément(s). ${snapshot.questionnaireVersion || (profile && profile.kind!=='window')?'Les références de mesure sont précisées par repère. Aucune conversion de cote n’est effectuée.':'Les hauteurs et largeurs sont des cotes de fabrication.'}`,8,muted);

  for(const item of snapshot.lines) {
    ensure(260,`Détails techniques / repère ${item.repere}`);
    section(`Repère ${item.repere} / caractéristiques de fabrication`);
    paragraph(`${item.quantity} unité(s) - H ${item.height} x L ${item.width} mm - ${snapshot.questionnaireVersion?item.manufacturing.specPose || item.manufacturing.poseMode || 'Pose selon spécification':profile && profile.kind!=='window'?item.manufacturing.poseMode || 'Pose à préciser':lined?'Dépose totale avec doublage / dormant rénovation':totalRemoval?`Dépose totale sans doublage / ${item.manufacturing.totalRemovalPosition || 'position à préciser'}`:renovation?item.manufacturing.renovationPose || 'Pose rénovation à préciser':'Pose A / applique avec doublage'}`,9);
    if(item.dimensionLabel)paragraph(`Référence des dimensions : ${item.dimensionLabel}.`,8,muted);
    if(item.totalLeaves!==undefined)paragraph(`Nombre total de vantaux : ${item.totalLeaves}.`,9);
    const lineFields=item.fieldLabels || (profile?{...profileBaseFields({family:snapshot.family}),...profileFieldLabels({family:snapshot.family},item.manufacturing)}:lined?{...PRODUCT_FIELDS,range:'Gamme PVC 70',...linedRemovalFields(item.manufacturing)}:totalRemoval?{...PRODUCT_FIELDS,range:'Gamme PVC 70',...totalRemovalFields(item.manufacturing)}:renovation?{...PRODUCT_FIELDS,range:'Gamme PVC 70',...renovationFields(item.manufacturing)}:fields);
    const entries=[...((family==='PVC 70' || profile)?[['color','Coloris INT / EXT']]:[]),...Object.entries(lineFields),['sill','Hauteur d’allège maçonnerie']];
    for(let i=0;i<entries.length;i+=2){
      const pair=entries.slice(i,i+2),half=(CW-18)/2;
      const values=pair.map(([key])=>key==='color'?(item.color===undefined?'Blanc':val(item.color)):key==='sill'?(item.sill!==''?`${item.sill} mm`:'Non renseignée'):val(item.manufacturing[key]));
      const labelHeight=Math.max(...pair.map(([,label])=>lines(label,half-12,7).length))*10;
      const height=Math.max(...values.map(value=>lines(value,half-12,9).length))*13+labelHeight+9;
      ensure(height+10,`Repère ${item.repere} / suite des caractéristiques`);
      pair.forEach(([,label],j)=>{const x=M+j*(half+18);block(label,x,y,half-12,7,muted,regular,10);block(values[j],x,y+labelHeight+3,half-12,9);});y+=height+3;
    }
    if(item.source)paragraph(`Conversion utilisée : ${item.source}`,8,muted);
    for(const [index,sketch] of (item.factorySketches || []).entries()){newPage(`Croquis usine / repère ${item.repere}`);section(`Repère ${item.repere} / croquis coté ${index+1}`);const bytes=Uint8Array.from(atob(sketch.data.split(',')[1]),c=>c.charCodeAt(0));const im=sketch.data.startsWith('data:image/png')?await doc.embedPng(bytes):await doc.embedJpg(bytes);const scale=Math.min(CW/im.width,(H-y-85)/im.height);page.drawImage(im,{x:M,y:H-y-im.height*scale,width:im.width*scale,height:im.height*scale});y+=im.height*scale+15;}
    line(y);y+=18;
  }
  if(snapshot.order.factoryNotes.trim()){section('Observations destinées à l’usine');paragraph(snapshot.order.factoryNotes);}
  if(snapshot.missing.length){
    section('Informations à compléter avant validation');
    snapshot.missing.forEach(item=>paragraph(`- ${item}`,8,muted));
  }
  ensure(100,'Contrôle du document');
  section('Contrôle du document');
  paragraph('Gabarit Prométré adapté aux instructions de la gamme sélectionnée. Présentation usine à valider. Références, compatibilités et cotes à contrôler avec le devis et le fabricant avant toute commande.',8,muted);
  paragraph('Aucun envoi usine effectué. Les photos et notes internes au chantier ne sont pas incluses. Seuls les croquis explicitement destinés à l’usine sont joints.',8,muted);
  const pages=doc.getPages();
  pages.forEach((item,i)=>{
    page=item;line(H-47);block(snapshot.documentId,M,H-37,CW-85,7,muted,regular,9);
    text(`${i+1} / ${pages.length}`,W-M-30,H-37,8,muted);
    text('À VALIDER / NON TRANSMIS',M,H-22,6,muted);
  });
  return doc.save();
}
