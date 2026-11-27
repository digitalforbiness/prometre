import atlas from './reference-catalog.json' with {type:'json'};
import {isDetailed,detailedSource} from './detailed-model.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function referenceGallery(p,w){
 if(!isDetailed(p))return '';
 const source=detailedSource(p,w.manufacturing),entry=atlas.conversions[source];if(!entry)return '';
 const items=entry.references.flatMap(code=>(atlas.references[code] || []).map(item=>({code,...item})));
 return `<details class="reference-gallery"><summary>Schémas du dossier de référence · ${items.length} document(s)</summary><p>Illustrations extraites des documents fournis pour ${esc(source)}. Vérifiez le titre et la variante du schéma ; ouvrir une illustration ne sélectionne aucune option technique.</p><div class="reference-grid">${items.map(item=>`<figure><figcaption><strong>${esc(item.code)}</strong> · ${esc(item.title)}</figcaption>${item.pages.map((url,i)=>`<a href="${esc(url)}" target="_blank" rel="noopener"><img src="${esc(url)}" loading="lazy" alt="${esc(item.title)} — page ${i+1}"><span>Agrandir · page ${i+1}</span></a>`).join('')}</figure>`).join('')}</div>${entry.unresolved.length?`<p class="help-text">Références non rapprochées automatiquement : ${esc(entry.unresolved.join(', '))}. À vérifier avec Marcel dans les originaux.</p>`:''}</details>`;
}
