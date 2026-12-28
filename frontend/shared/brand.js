// Only a validated URL is assigned to img.src; no external requests on the server.
export function safeLogo(value) {
  if (typeof value !== "string" || /[\s<>"'\\]/.test(value)) return null;
  try {const u=new URL(value);return u.protocol==="https:" && !u.username && !u.password ? u.href : null;} catch{return null;}
}
function luminance(rgb) {
  return rgb.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
}
export function brandStyle(value) {
  if (!/^#[0-9a-f]{6}$/i.test(value ?? "") || value.toLowerCase() === "#6934ce") return {};
  let rgb=value.slice(1).match(/../g).map(v=>parseInt(v,16));
  // White foreground at least 4.5:1 even for a very pale selected color.
  while ((1.05)/(luminance(rgb)+.05)<4.5) rgb=rgb.map(v=>Math.floor(v*.95));
  return {"--merchant-primary":`#${rgb.map(v=>v.toString(16).padStart(2,"0")).join("")}`};
}
