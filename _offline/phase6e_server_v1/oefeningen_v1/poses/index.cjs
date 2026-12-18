'use strict';
// Pose and text registry. A muscle group counts once both its pose file and its text file exist;
// from then on the register test demands that every exercise of that group has both.
const fs=require('fs'),path=require('path'),C=require('../catalog.cjs');
const file=g=>g.replace(/[^a-z]+/gi,'-').toLowerCase();
const GROUPS=C.groups().filter(g=>fs.existsSync(path.join(__dirname,file(g)+'.js'))&&fs.existsSync(path.join(__dirname,'..','text',file(g)+'.js')));
const DONE=GROUPS;
const poses={},texts={};
for(const g of GROUPS){Object.assign(poses,require(`./${file(g)}.js`));Object.assign(texts,require(`../text/${file(g)}.js`));}
module.exports={GROUPS,DONE,file,poses,texts,pose:s=>poses[s]||null,text:(s,lang)=>texts[s]?.[lang]||texts[s]?.nl||null};
