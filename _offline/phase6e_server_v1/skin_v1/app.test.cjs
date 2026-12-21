'use strict';
// skin_v1: the classic screens (login, account, intake, history, settings) wear the app style.
// Members never see technical lines; a screen opened from the member app shows no classic menu.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./app.js');

test('logged out: login style',()=>{
 assert.deepEqual(S.classes({loggedIn:false,role:null,mode:null}),['fmz-skin','fmz-uit']);
});
test('member in the classic view: technical lines hidden, classic menu kept',()=>{
 assert.deepEqual(S.classes({loggedIn:true,role:'member',mode:null}),['fmz-skin','fmz-lid']);
 assert.deepEqual(S.classes({loggedIn:true,role:'member',mode:'vol'}),['fmz-skin','fmz-lid']);
});
test('member opened one screen from the app: no classic menu',()=>{
 assert.deepEqual(S.classes({loggedIn:true,role:'member',mode:'los'}),['fmz-skin','fmz-lid','fmz-sub']);
});
test('owner and trainer keep their tools',()=>{
 assert.deepEqual(S.classes({loggedIn:true,role:'trainer',mode:'los'}),['fmz-skin']);
 assert.deepEqual(S.classes({loggedIn:true,role:null,mode:null}),['fmz-skin']);
});

function fakeDoc(){
 const mk=tag=>{const n={tagName:tag,hidden:false,children:[],attrs:{},dataset:{},textContent:'',className:'',
  append(...k){this.children.push(...k);},setAttribute(k,v){this.attrs[k]=String(v);},addEventListener(e,f){(this.l=this.l||{})[e]=f;}};return n;};
 const list=new Set();const body=mk('BODY');body.classList={add:(...k)=>k.forEach(x=>list.add(x)),remove:(...k)=>k.forEach(x=>list.delete(x)),contains:k=>list.has(k),[Symbol.iterator]:()=>list[Symbol.iterator]()};
 const nodes={'#app':mk('DIV'),header:mk('HEADER'),'header .brand img':mk('IMG'),'#lang':mk('SELECT')};nodes['#app'].hidden=true;nodes['#lang'].value='0';
 return {body,list,nodes,createElement:mk,querySelector:s=>nodes[s]||null};
}
test('create: swaps in the snow logo, adds a welcome and follows login state and role',()=>{
 const doc=fakeDoc(),app=S.create({document:doc,observe:false});
 assert.equal(doc.nodes['header .brand img'].src,'/member_v1/img/logo-sneeuw.png');
 const hero=doc.nodes.header.children.find(n=>n.className==='skin-welkom');assert.ok(hero);
 assert.match(hero.textContent+hero.children.map(c=>c.textContent).join(' '),/Welkom bij FitMetZorge/);
 assert.deepEqual([...doc.list].sort(),['fmz-skin','fmz-uit']);
 doc.nodes['#app'].hidden=false;app.view('member');
 assert.deepEqual([...doc.list].sort(),['fmz-lid','fmz-skin']);
 doc.body.dataset.lidKlassiek='los';app.update();
 assert.deepEqual([...doc.list].sort(),['fmz-lid','fmz-skin','fmz-sub']);
 doc.nodes['#app'].hidden=true;app.view(null);
 assert.deepEqual([...doc.list].sort(),['fmz-skin','fmz-uit']);
});
