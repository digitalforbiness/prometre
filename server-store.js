export const serverMode=typeof document!=='undefined' && document.querySelector('meta[name="prometre-mode"]')?.content==='server';
export let account=null;
function preparationOnly(baseline,incoming){const result=structuredClone(baseline);result.updatedAt=incoming.updatedAt;if(incoming.preparation!==undefined)result.preparation=structuredClone(incoming.preparation);if(baseline.additionalOrders)result.additionalOrders=baseline.additionalOrders.map(c=>preparationOnly(c,incoming.additionalOrders?.find(v=>v.id===c.id) || c));return result;}
const versions=new Map(),baselines=new Map(),pending=new Map();let queue=Promise.resolve();
export const csrf=()=>decodeURIComponent(document.cookie.split('; ').find(x=>x.startsWith('csrftoken='))?.slice(10) || '');
async function request(url,options={}){
 const response=await fetch(url,{credentials:'same-origin',...options,headers:{'Content-Type':'application/json','X-CSRFToken':csrf(),...options.headers}});
 let data;try{data=await response.json();}catch{throw new Error('Réponse serveur inattendue. Exportez votre brouillon avant de recharger.');}
 if(!response.ok)throw new Error(data.error || 'Le serveur ne peut pas enregistrer ce dossier.');return data;
}
export async function openServerStore(){
 account=await request('/api/me');const result=await request('/api/projects');for(const row of result.projects){versions.set(row.data.id,row.version);baselines.set(row.data.id,structuredClone(row.data));}return result.projects.map(row=>row.data);
}
export function saveServerProject(project){
 if((!['admin','editor','preparer'].includes(account?.role) || account?.billing?.can_write===false))return Promise.reject(new Error('Cet accès permet la consultation uniquement.'));
 return new Promise((resolve,reject)=>{
  let group=pending.get(project.id);
  if(!group){group={waiters:[],snapshot:null,timer:null};pending.set(project.id,group);}
  group.snapshot=account?.role==='preparer'?preparationOnly(baselines.get(project.id),project):structuredClone(project);group.waiters.push({resolve,reject});clearTimeout(group.timer);
  group.timer=setTimeout(()=>{
   pending.delete(project.id);
   const operation=queue.catch(()=>{}).then(()=>request(`/api/projects/${encodeURIComponent(group.snapshot.id)}`,{method:'PUT',body:JSON.stringify({version:versions.get(group.snapshot.id)||0,data:group.snapshot})}));
   queue=operation;operation.then(result=>{versions.set(group.snapshot.id,result.version);baselines.set(group.snapshot.id,structuredClone(group.snapshot));for(const waiter of group.waiters)waiter.resolve();},error=>{for(const waiter of group.waiters)waiter.reject(error);});
  },400);
 });
}
export function applyAccountUi(root){
 if(!serverMode || !account)return;
 const readonly=!['admin','editor'].includes(account.role) || account.billing?.can_write===false;
 for(const element of root.querySelectorAll('.workspace small,.sidebar-note p'))element.textContent='Dossiers enregistrés sur le serveur de votre entreprise.';
 const bar=root.querySelector('.topbar-right');
 if(bar){const info=document.createElement('span');info.className='account-info';info.textContent=`${account.organization} · ${account.email} · ${readonly?(account.role==='preparer'?'Préparation':'Consultation'):'Édition'}`;bar.replaceChildren(info);const link=document.createElement('a');link.href=account.role==='admin'?'/team/':'/password/';link.textContent=account.role==='admin'?'Mon équipe':'Mon compte';bar.append(link);const billingLink=document.createElement('a');billingLink.href='/billing/';billingLink.textContent='Abonnement';bar.append(billingLink);const form=document.createElement('form');form.method='post';form.action='/logout/';const token=document.createElement('input');token.type='hidden';token.name='csrfmiddlewaretoken';token.value=csrf();const button=document.createElement('button');button.textContent='Déconnexion';button.className='text-button';form.append(token,button);bar.append(form);}
 const badge=root.querySelector('.prototype-badge');if(badge)badge.textContent='ESPACE ENTREPRISE';
 if(readonly){
  for(const field of root.querySelectorAll('input:not([type="hidden"]),select,textarea'))if(!['search','active-command'].includes(field.id))field.disabled=true;
  const actions=['new','example','add-window','duplicate','remove-window','remove-photo','add-material','remove-material','activate-detailed','remove-factory-sketch','generate-document','generate-chantier-document','validate-preparation','save'];
  for(const button of root.querySelectorAll('button'))if(actions.includes(button.dataset.action) || (button.type==='submit' && !button.closest('form[action="/logout/"]')))button.disabled=true;
 }
 if(account.role==='preparer' && account.billing?.can_write!==false){
  for(const field of root.querySelectorAll('[data-scope="preparation"]'))field.disabled=false;
  const button=root.querySelector('[data-action="validate-preparation"]');if(button)button.disabled=root.querySelector('#preparation-checks details')!==null;
 }
 if(account.billing?.can_write===false){const alert=document.createElement('div');alert.className='alert warning';alert.textContent=account.billing.reason;root.querySelector('main')?.prepend(alert);}
 const status=root.querySelector('#save-status');if(status)status.textContent=readonly?'Consultation · données serveur':'Enregistré sur le serveur';
}
