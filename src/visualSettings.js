const defaults={mode:'full',opacity:0.45,overlays:{}};
const modes=['full','standard','simple','off'];
function read(memory){
 const s=memory.visualSettings||{};
 return {mode:modes.includes(s.mode)?s.mode:defaults.mode,opacity:Number.isFinite(s.opacity)?Math.max(0,Math.min(1,s.opacity)):defaults.opacity,overlays:s.overlays||{}};
}
function install(memory){
 const change=patch=>memory.visualSettings={...read(memory),...patch};
 const mode=value=>change({mode:value});
 return {full:()=>mode('full'),standard:()=>mode('standard'),simple:()=>mode('simple'),off:()=>mode('off'),on:()=>mode('full'),
 opacity:value=>Number.isFinite(value)?change({opacity:Math.max(0,Math.min(1,value))}):read(memory),
 overlay:(name,value)=>typeof name==='string'&&/^[a-zA-Z][a-zA-Z0-9]{0,31}$/.test(name)&&(typeof value==='boolean'||Number.isFinite(value))?change({overlays:{...read(memory).overlays,[name]:typeof value==='boolean'?value:Math.max(0,Math.min(1,value))}}):read(memory),
 reset:()=>{delete memory.visualSettings;return read(memory);},status:()=>read(memory)};
}
module.exports={read,install};
