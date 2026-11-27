import {pdfFilename} from './order-model.js?v=families-20261108';
export function bytesToBase64(bytes) {
  let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(binary);
}
export function base64ToBytes(data) {return Uint8Array.from(atob(data),c=>c.charCodeAt(0));}
export function downloadPdf(record) {
  const url=URL.createObjectURL(new Blob([base64ToBytes(record.pdf)],{type:'application/pdf'}));
  const a=document.createElement('a');a.href=url;a.download=pdfFilename(record.snapshot);a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
let closeCurrent;
export function closePdfPreview(){closeCurrent?.();}
export async function openPdfPreview(record) {
  closePdfPreview();
  const dialog=document.createElement('dialog');dialog.className='pdf-dialog';dialog.setAttribute('aria-label',`Aperçu du document, version ${record.version}`);
  // All document data is painted from the PDF, never injected as HTML.
  dialog.innerHTML=`<header class="pdf-dialog-header"><div><h2>Bon de commande</h2><p>Version de travail ${record.version} · à valider · aucun envoi</p></div><div><button class="button primary compact" data-download>Télécharger le PDF</button><button class="button secondary compact" data-close>Fermer</button></div></header><div class="pdf-pages"><p class="pdf-loading" role="status">Préparation de l’aperçu…</p></div>`;
  dialog.querySelector('h2').textContent=record.snapshot.title || 'Bon de commande';
  if(record.type==='FPC')dialog.querySelector('p').textContent='Version de travail · champs de contrôle remplissables dans le PDF téléchargé';
  document.body.append(dialog);const container=dialog.querySelector('.pdf-pages');let closed=false,pdf;
  const cleanup=()=>{if(closed)return;closed=true;pdf?.destroy();dialog.remove();closeCurrent=null;};
  closeCurrent=()=>{if(dialog.open)dialog.close();cleanup();};
  dialog.addEventListener('close',cleanup);dialog.querySelector('[data-close]').onclick=closeCurrent;
  dialog.querySelector('[data-download]').onclick=()=>downloadPdf(record);dialog.showModal();
  try {
    const pdfjs=await import('./vendor/pdfjs/pdf.mjs');if(closed)return;
    pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdfjs/pdf.worker.mjs',import.meta.url).href;
    pdf=await pdfjs.getDocument({data:base64ToBytes(record.pdf),standardFontDataUrl:new URL('./vendor/pdfjs/standard_fonts/',import.meta.url).href}).promise;
    if(closed){await pdf.destroy();return;}container.textContent='';
    for(let i=1;i<=pdf.numPages;i++){
      if(closed)return;const page=await pdf.getPage(i);const canvas=document.createElement('canvas');canvas.setAttribute('aria-label',`Page ${i} sur ${pdf.numPages}`);canvas.setAttribute('role','img');
      const width=Math.min(850,Math.max(260,dialog.clientWidth-50));const scale=width/page.getViewport({scale:1}).width;const ratio=Math.min(devicePixelRatio || 1,2);
      const viewport=page.getViewport({scale:scale*ratio});canvas.width=viewport.width;canvas.height=viewport.height;canvas.style.width=`${width}px`;
      const figure=document.createElement('figure');const caption=document.createElement('figcaption');caption.textContent=`Page ${i} / ${pdf.numPages}`;figure.append(canvas,caption);container.append(figure);
      await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
    }
    dialog.dataset.rendered='true';
  } catch(error) {
    if(closed)return;container.textContent='L’aperçu n’a pas pu être affiché. Le PDF reste disponible avec le bouton Télécharger.';console.error('Aperçu PDF indisponible',error);
  }
}
