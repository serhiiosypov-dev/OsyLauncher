const {js,inp,px}=require('./head.js');
const at=(win,expr)=>js(win,`(()=>{const c=document.querySelector('.figure').getBoundingClientRect();${expr}})()`);
const find=(win,tx,ty)=>at(win,`const z=document.documentElement;for(let y=0;y<c.height;y+=3)for(let x=0;x<c.width;x+=3){const h=osySkinFigure.hit(x*document.querySelector('#skinModel').clientWidth/c.width,y*document.querySelector('#skinModel').clientHeight/c.height);if(h&&h.x===${tx}&&h.y===${ty})return {x:c.x+x,y:c.y+y}}return null`);
const click=async(win,p,b='left')=>{inp(win,'mouseMove',p.x,p.y);inp(win,'mouseDown',p.x,p.y,{button:b});inp(win,'mouseUp',p.x,p.y,{button:b});await new Promise(r=>setTimeout(r,90));};
module.exports=[
 ['_open','document.querySelector("[data-tab=skin]").click();document.querySelector("#skinMode [data-mode=draw]").click();await loadSkinToEditor(osySkin.starter("Лютик"));setColor("#d8403a");return !!osySkinFigure',1200],
 ['f1','',200],
 ['_paint',async({win})=>{const a=await find(win,10,14),b=await px(win,10,14);await click(win,a);return [a,b,await px(win,10,14)]}],
 ['_stroke',async({win})=>{await js(win,'setColor("#00ff88")');const a=await find(win,21,23),b=await find(win,26,29);inp(win,'mouseMove',a.x,a.y);inp(win,'mouseDown',a.x,a.y,{modifiers:['leftButtonDown']});await new Promise(r=>setTimeout(r,50));inp(win,'mouseMove',b.x,b.y,{modifiers:['leftButtonDown']});await new Promise(r=>setTimeout(r,80));inp(win,'mouseUp',b.x,b.y);const o=[];for(let i=0;i<6;i++)o.push(await px(win,21+i,23+i));return o}],
 ['_mirror',async({win})=>{await js(win,'$("#mirror").click();setColor("#3b82f6")');const a=await find(win,45,27);await click(win,a);return [a,await px(win,45,27),await px(win,38,59)]}],
 ['_undo',async({win})=>{await js(win,'$("#undo").click()');return [await px(win,45,27),await px(win,38,59)]}],
 ['_pour',async({win})=>{await js(win,'$("#mirror").click();pickTool("fill");setColor("#8052c8")');await click(win,await find(win,22,21));return [await px(win,27,30),await px(win,21,23),await px(win,17,25)]}],
 ['_pick',async({win})=>{await js(win,'pickTool("brush")');await click(win,await find(win,10,14),'right');return js(win,'$("#color").value')}],
 ['_wear',async({win})=>{await js(win,'document.querySelector("[data-layer=wear]").click();setColor("#f2c83f")');const a=await find(win,42,13);await click(win,a);return [a,await px(win,42,13)]}],
 ['_turn',async({win})=>{await js(win,'document.querySelector("[data-layer=all]").click()');const y0=await js(win,'osySkinFigure.look.yaw'),r=await at(win,'return {x:c.x+20,y:c.y+200}');inp(win,'mouseMove',r.x,r.y);inp(win,'mouseDown',r.x,r.y,{modifiers:['leftButtonDown']});inp(win,'mouseMove',r.x+120,r.y-20,{modifiers:['leftButtonDown']});inp(win,'mouseUp',r.x+120,r.y-20);await new Promise(r=>setTimeout(r,120));return [y0,await js(win,'osySkinFigure.look')]}],
 ['f2','pickTool("fill");setColor("#e8803a");await new Promise(r=>setTimeout(r,200))'],
 ['f3',async({win})=>{const a=await find(win,22,23);if(a)inp(win,'mouseMove',a.x,a.y);return a},300],
 ['f4','pickTool("brush");document.querySelector("[data-layer=body]").click();$("#variant").value="slim";$("#variant").dispatchEvent(new Event("change"));$("#figureReset").click()',400],
 ['_w',({win})=>{win.setSize(820,560)},900],['f5','',100],['f6','document.querySelector("#skinView [data-view=map]").click()',300],
 ['_w2',({win})=>{win.setSize(1800,980)},900],['f7','',200],['_w3',({win})=>{win.setSize(1000,900)},900],['f8','',200],
 ['_m','const e=document.querySelector("#skin");return [e.scrollHeight,e.clientHeight]'],
];