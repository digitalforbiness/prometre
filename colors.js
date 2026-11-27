// Source : analyse/215.txt, coloris PVC 70 (8 février 2022).
export const PVC70_COLORS=Object.freeze([
 'Blanc','Gris 7047 teinté dans la masse','Chêne doré 2 faces','Chêne doré INT / Blanc EXT','Chêne doré EXT / Blanc INT','Acajou EXT / Blanc INT','Gris anthracite MAT 7016 2 faces','Gris anthracite MAT 7016 EXT / Blanc INT','Gris argent 7001 EXT / Blanc INT','Rouge foncé 3001 EXT / Blanc INT','Bleu acier 5011 EXT / Blanc INT','Gris basalte MAT 7012 EXT / Blanc INT','Chêne naturel 2 faces','Chêne naturel INT / Blanc EXT','Chêne naturel EXT / Blanc INT','Blanc texturé 2 faces','Blanc texturé EXT / Blanc INT','Noir brun MAT 8022 EXT / Blanc INT','Noyer EXT / Blanc INT'
]);
export const windowColor=w=>w.color===undefined?'Blanc':w.color;
export const colorSummary=p=>(p.family && p.family!=='pvc60'?'Coloris par repère':'Blanc');
