const defaults={mode:'full',opacity:0.95,overlays:{}};
const modes=['full','standard','simple','off'];
function read(memory){
 const s=memory.visualSettings||{};
 return {mode:modes.includes(s.mode)?s.mode:defaults.mode,opacity:Number.isFinite(s.opacity)?Math.max(0,Math.min(1,s.opacity)):defaults.opacity,overlays:s.overlays||{}};
}
function install(memory){
 const change=patch=>memory.visualSettings={...read(memory),...patch};
 const mode=value=>change({mode:value});
 const profiles={
  operational:{hud:true,legend:true,alerts:true,energy:true,workers:true,objectives:true,arrows:true,defense:false,logistics:false,workforce:false},
  logistics:{hud:true,legend:true,alerts:true,energy:true,workers:true,objectives:true,arrows:true,defense:false,logistics:true,workforce:true},
  infrastructure:{hud:true,legend:false,alerts:true,energy:true,workers:true,objectives:true,arrows:false,defense:true,logistics:true,workforce:false}
 };
 const profile=name=>Object.hasOwn(profiles,name)?change({mode:'full',overlays:{...profiles[name]}}):read(memory);
 return {profile,full:()=>mode('full'),standard:()=>mode('standard'),simple:()=>mode('simple'),off:()=>mode('off'),on:()=>mode('full'),
 opacity:value=>Number.isFinite(value)?change({opacity:Math.max(0,Math.min(1,value))}):read(memory),
 overlay:(name,value)=>typeof name==='string'&&/^[a-zA-Z][a-zA-Z0-9]{0,31}$/.test(name)&&(typeof value==='boolean'||Number.isFinite(value))?change({overlays:{...read(memory).overlays,[name]:typeof value==='boolean'?value:Math.max(0,Math.min(1,value))}}):read(memory),
 reset:()=>{delete memory.visualSettings;return read(memory);},status:()=>read(memory)};
}
module.exports={read,install};
