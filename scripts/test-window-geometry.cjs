'use strict';
const test=require('node:test'),a=require('node:assert/strict'),{plan}=require('../src/main/window-geometry');
const d=(x,y,width,height,id)=>({id,workArea:{x,y,width,height}});
test('login sizes are centered in usable space, including negative-origin monitors',()=>{
 a.deepEqual(plan(d(-1600,35,1600,900,2),'login'),{x:-1020,y:230,width:440,height:510});
 a.deepEqual(plan(d(0,42,384,352,1),'login'),{x:0,y:42,width:384,height:352});
 a.deepEqual(plan(d(0,20,1500,900,1),'demo'),{x:530,y:315,width:440,height:310});
});
test('workspace fits laptop/dock; saved bounds never land off this display or a removed monitor',()=>{
 a.deepEqual(plan(d(0,27,1280,735,1),'work'),{x:0,y:27,width:1280,height:735});
 a.deepEqual(plan(d(0,0,1600,900,1),'work',{displayId:1,bounds:{x:900,y:-30,width:1000,height:650}}),{x:600,y:0,width:1000,height:650});
 a.deepEqual(plan(d(1600,20,1600,1040,2),'work',{displayId:1,bounds:{x:-500,y:700,width:900,height:700}}),{x:1740,y:118,width:1320,height:845});
});
