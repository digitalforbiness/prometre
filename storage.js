import {serverMode,openServerStore,saveServerProject} from './server-store.js';
const DB_NAME = 'prometre-parcours-v1';
let database;
let writes = Promise.resolve();
export async function openStore() {
  if(serverMode)return openServerStore();
  database = await new Promise((resolve,reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('projects', {keyPath: 'id'});
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('La base est ouverte dans un autre onglet.'));
  });
  return new Promise((resolve,reject) => {
    const request = database.transaction('projects').objectStore('projects').getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export function saveProject(project) {
  if(serverMode)return saveServerProject(project);
  const snapshot = structuredClone(project);
  const operation = writes.catch(() => {}).then(() => new Promise((resolve,reject) => {
    const tx = database.transaction('projects','readwrite');
    tx.objectStore('projects').put(snapshot);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Enregistrement interrompu.'));
  }));
  writes = operation;
  return operation;
}
