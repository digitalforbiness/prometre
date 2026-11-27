import {isDetailed} from './detailed-model.js';
import {nonWindowProfile} from './catalog.js?v=families-20261108';
// Conversion PVC 70 rénovation, 8 février 2022 : analyse/166.txt.
export const RENOVATION_FIELDS = Object.freeze({
  renovationPose:'Type de pose rénovation',
  overlapTopSides:'Ailes de recouvrement haut et côtés (mm)',
  overlapBottom:'Aile de recouvrement basse (mm)',
  renovationSill:'Appui ou seuil rénovation',
  sillNose:'Nez d’appui',
  compensation:'Cales de compensation',
  compensationThickness:'Épaisseur des cales (mm)',
  renovationFixing:'Préperçage rénovation'
});
export const RENOVATION_CHOICES = Object.freeze({
  renovationPose:['Rénovation 4 côtés','Rénovation avec dépose du seuil ou de la traverse basse'],
  overlapTopSides:['20','30','40','60'],overlapBottom:['20','30','40','60'],
  renovationSill:['Appui 127 mm (SC 00031 n° 1)','Appui 157 mm (SC 00031 n° 2)','Seuil ALU 20 mm (SC 00031 n° 6)','Seuil ALU 36 mm (SC 00031 n° 7)','Seuil ALU demi-rond - étanchéité non garantie (SC 00031 n° 8)','Bavette ALU moulurée 100 x 100 (SC 00032 n° 1)','Bavette PVC moulurée 100 x 100 (SC 00032 n° 2)','Cornière PVC plaxée 100 x 100 (SC 00032 n° 3)','Cornière PVC sécable 60 x 40 (SC 00032 n° 4)','Cornière PVC non sécable (dimensions dans la référence d’appui)'],
  sillNose:['Avec nez d’appui (SC 00031 n° 5)','Sans nez d’appui'],
  compensation:['Avec cales de compensation','Sans cales de compensation'],
  compensationThickness:['12','16','19','29'],
  renovationFixing:['Prépercé diamètre 6 traversant','Prépercé diamètre 12 x 6 avec bouchons','Sans fixations']
});
export const isRenovation=p=>p.family==='pvc70' && p.installation==='renovation';
export const needsSillNose=m=>RENOVATION_CHOICES.renovationSill.slice(0,2).includes(m?.renovationSill);
export const needsCompensation=m=>m?.specVersion==='extended-20261108'?m.specCompensation==='Avec':m?.compensation===RENOVATION_CHOICES.compensation[0];
export function renovationFields(m){return Object.fromEntries(Object.entries(RENOVATION_FIELDS).filter(([key])=>!(key==='sillNose' && !needsSillNose(m)) && !(key==='compensationThickness' && !needsCompensation(m))));}
export function installationLabel(p){if(isDetailed(p))return 'Pose détaillée par repère';if(nonWindowProfile(p))return 'Pose définie par repère';return isLinedTotalRemoval(p)?'Dépose totale avec doublage':isTotalRemoval(p)?'Dépose totale sans doublage':isRenovation(p)?'Rénovation sur dormant existant':'Applique avec doublage';}
export function frameLabel(p){if(isDetailed(p))return 'Dormant défini par repère';if(nonWindowProfile(p))return 'Configuration selon devis';return isRenovation(p) || isAnyTotalRemoval(p)?'Dormant rénovation':'Dormant neuf';}

// Conversion PVC 70 DT sans doublage : analyse/213.txt.
export const isTotalRemoval=p=>p.family==='pvc70' && p.installation==='total-removal';
export const TOTAL_REMOVAL_CHOICES=Object.freeze({
  totalRemovalPosition:['F - Feuillure intérieure','E - Applique avec ébrasement','T - Tunnel au nu intérieur','TM - Tunnel milieu de mur','FE - Feuillure extérieure'],
  totalRemovalFixing:['Pattes de fixation','Prépercé diamètre 6 traversant','Prépercé diamètre 12 x 6 avec bouchons','Sans fixations'],
  bracketAttachment:['Vissage vis pentures 6 x 60 et chevilles nylon diamètre 8','Scellement mortier','Scellement plâtre','Autre - préciser dans les instructions de pose']
});
export function totalRemovalFields(m){return {...Object.fromEntries(['overlapTopSides','overlapBottom','renovationSill'].map(k=>[k,RENOVATION_FIELDS[k]])),totalRemovalPosition:'Position de pose après dépose totale',totalRemovalFixing:'Fixations usine en dépose totale',...(m?.totalRemovalFixing==='Pattes de fixation'?{bracketAttachment:'Fixation des pattes'}:{})};}

// Variante DT avec doublage : analyse/215.txt, colonne 5.
export const isLinedTotalRemoval=p=>p.family==='pvc70' && p.installation==='total-removal-lined';
export const isAnyTotalRemoval=p=>isTotalRemoval(p) || isLinedTotalRemoval(p);
export const LINED_REMOVAL_CHOICES=Object.freeze({
  liningThickness:['60','80','100','120','140','160'],
  specialDtBrackets:['Avec pattes spéciales DT','Sans pattes spéciales DT'],
  linedFixing:['Pattes de fixation','Prépercé diamètre 6 traversant','Sans fixations'],
  bracketAttachment:TOTAL_REMOVAL_CHOICES.bracketAttachment
});
export function linedRemovalFields(m){return {overlapTopSides:RENOVATION_FIELDS.overlapTopSides,overlapBottom:RENOVATION_FIELDS.overlapBottom,liningThickness:'Épaisseur finie du doublage (mm)',tapeesRef:'Tapées rapportées : référence ou Sans',renovationSill:'Appui ou seuil',specialDtBrackets:'Pattes spéciales DT',...(m?.specialDtBrackets==='Sans pattes spéciales DT'?{linedFixing:'Fixations usine hors pattes spéciales DT',...(m?.linedFixing==='Pattes de fixation'?{bracketAttachment:'Fixation des pattes'}:{})}:{})};}
export const usesBrackets=m=>m?.specVersion==='extended-20261108'?m.specFrameFixing==='Pattes de fixation':m?.specialDtBrackets==='Avec pattes spéciales DT' || m?.linedFixing==='Pattes de fixation' || m?.totalRemovalFixing==='Pattes de fixation';
