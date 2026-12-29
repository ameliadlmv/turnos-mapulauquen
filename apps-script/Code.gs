// Apps Script for a private web app. The GitHub Pages site is not the authority.
// Deploy: execute as user accessing the web app, Google sign-in required, never anonymous.
const ALLOWED_ = ["Trabajo","Libre","Dom libre","Libre compensatorio","Feriado I","No aplica","Pendiente"];
const REASONS_ = ["Ajuste acordado","Cambio de turno","Actualización de planificación","Corrección","Reversión"];
const LOG_HEADERS_ = ["Fecha registro","Fecha turno","Trabajador","Antes","Después","Motivo","Autorizó","Origen","Operación"];
function config_() {
  const p=PropertiesService.getScriptProperties();
  const headers=JSON.parse(p.getProperty("HEADERS_JSON")||'["Fecha","Hugo base","Adriana base","Apoyo base","Hugo autorizado","Adriana autorizado","Apoyo autorizado"]');
  if(!Array.isArray(headers)||headers.length!==7||new Set(headers).size!==7)throw Error("Configuración de columnas inválida.");
  const sheet=p.getProperty("SHEET_ID");
  if(!sheet)throw Error("Falta configurar la planilla.");
  return {sheet,sheetName:p.getProperty("SHEET_NAME")||"Turnos 2027",logName:p.getProperty("LOG_NAME")||"Historial cambios",headerRow:Number(p.getProperty("HEADER_ROW")||1),headers,
    editors:(p.getProperty("EDITOR_EMAILS")||"").toLowerCase().split(",").map(s=>s.trim()).filter(Boolean),
    viewers:(p.getProperty("VIEWER_EMAILS")||"").toLowerCase().split(",").map(s=>s.trim()).filter(Boolean),
    supportName:p.getProperty("SUPPORT_LABEL")||"Apoyo temporal"};
}
function identity_(edit) {
 const c=config_();
 const email=(Session.getActiveUser().getEmail()||"").toLowerCase();
 if(!email||!(c.editors.includes(email)||(!edit&&c.viewers.includes(email))))throw Error("Acceso no autorizado. Usa tu cuenta de Google autorizada.");
 return {c,email,canEdit:c.editors.includes(email)};
}
function doGet(){
  identity_(false);
  return HtmlService.createHtmlOutputFromFile("Private").setTitle("Turnos · Mapulauquen");
}
function date_(v){
 if(v instanceof Date)return Utilities.formatDate(v,"America/Santiago","yyyy-MM-dd");
 const s=String(v||"").trim();
 if(/^\d\d\/\d\d\/\d{4}$/.test(s)){const [d,m,y]=s.split("/");return y+"-"+m+"-"+d}
 return s;
}
function validDate_(k){
 if(!/^2027-\d\d-\d\d$/.test(k))return false;
 const d=new Date(k+"T12:00:00Z");
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===k;
}
function table_(c){
 const book=SpreadsheetApp.openById(c.sheet),sh=book.getSheetByName(c.sheetName);
 if(!sh)throw Error("No existe la hoja de turnos.");
 const n=sh.getLastColumn(),rows=sh.getLastRow()-c.headerRow;
 if(rows<1||rows>1000||n<7||n>100)throw Error("Dimensiones inválidas de la hoja.");
 const header=sh.getRange(c.headerRow,1,1,n).getDisplayValues()[0], ix=c.headers.map(h=>header.indexOf(h));
 if(ix.includes(-1)||ix.some(i=>header.indexOf(header[i])!==header.lastIndexOf(header[i])))throw Error("Cabeceras de planilla no coinciden; no se escribirá.");
 const values=sh.getRange(c.headerRow+1,1,rows,n).getValues();
 const result=[],seen=new Set();
 values.forEach((r,i)=>{
  const date=date_(r[ix[0]]);
  if(!date)return;
  if(!validDate_(date)||seen.has(date))throw Error("Fecha inválida o duplicada: "+date);
  seen.add(date);
  result.push({date,row:c.headerRow+1+i,base:ix.slice(1,4).map(j=>String(r[j]||"").trim()),override:ix.slice(4,7).map(j=>String(r[j]||"").trim())});
 });
 return {book,sh,ix,rows:result};
}
function getMonth(ym) {
  const a=identity_(false);
  if(!/^2027-(0[1-9]|1[0-2])$/.test(ym))throw Error("Mes inválido.");
  const t=table_(a.c);
  return {canEdit:a.canEdit,supportName:a.c.supportName,rows:t.rows.filter(r=>r.date.startsWith(ym)).map(({date,base,override})=>({date,base,override}))};
}
function allowedPerson_(p,date){return (p===0||p===1)||(p===2&&date>="2027-01-01"&&date<="2027-02-28")}
function logSheet_(t,c) {
 let sh=t.book.getSheetByName(c.logName);
 if(!sh){sh=t.book.insertSheet(c.logName);sh.getRange(1,1,1,LOG_HEADERS_.length).setValues([LOG_HEADERS_]);sh.setFrozenRows(1)}
 const header=sh.getRange(1,1,1,LOG_HEADERS_.length).getDisplayValues()[0];
 if(LOG_HEADERS_.some((h,i)=>h!==header[i]))throw Error("Cabecera de historial no válida; no se escribirá.");
 return sh
}
function saveShift(req) {
 const a=identity_(true);
 if(!req||!validDate_(req.date)||!allowedPerson_(req.person,req.date)||!REASONS_.includes(req.reason)||typeof req.expected!=="string"||typeof req.expectedBase!=="string"||!(req.next===""||ALLOWED_.includes(req.next)))throw Error("Datos del cambio no válidos.");
 if(typeof req.id!=="string"||!/^[a-zA-Z0-9-]{20,80}$/.test(req.id))throw Error("Identificador de operación inválido.");
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try{
   const t=table_(a.c),r=t.rows.find(x=>x.date===req.date);
   if(!r)throw Error("La fecha no está en la planificación privada.");
   const prev=r.override[req.person],base=r.base[req.person];
   const log=logSheet_(t,a.c);
   const personName=["Hugo","Adriana",a.c.supportName][req.person];
   if(log.getLastRow()>1){
      const prior=log.getRange(2,9,log.getLastRow()-1,1).getDisplayValues().findIndex(x=>x[0].split("|")[0]===req.id);
      if(prior>=0){
       const logged=log.getRange(prior+2,1,1,LOG_HEADERS_.length).getValues()[0];
       if(logged[6]!==a.email||date_(logged[1])!==req.date||logged[2]!==personName||String(logged[4]||"")!==(req.next||req.expectedBase))throw Error("Operación duplicada incompatible.");
       if(String(logged[8]).endsWith("|APLICADO"))return {ok:true,already:true};
       throw Error("Operación anterior pendiente de conciliación. Revisar historial antes de repetir.");
      }
   }
   if(prev!==req.expected||base!==req.expectedBase)throw Error("Otra persona actualizó la planificación. Recarga y revisa antes de cambiar.");
   if(prev===req.next)return {ok:true,unchanged:true};
   const before=prev||base,after=req.next||base;
   log.appendRow([new Date(),req.date,personName,before,after,req.reason,a.email,"Web privada",req.id+"|PENDIENTE"]);
   const logRow=log.getLastRow(),cell=t.sh.getRange(r.row,t.ix[4+req.person]+1);
   try{
      cell.setValue(req.next);SpreadsheetApp.flush();
      log.getRange(logRow,9).setValue(req.id+"|APLICADO");SpreadsheetApp.flush();
   }catch(err){throw Error("No se confirmó el cambio. Revisa el registro PENDIENTE y el turno real antes de reintentar.");}
   return {ok:true};
 } finally{lock.releaseLock()}
}
function getHistory(ym){
 const a=identity_(true);if(!/^2027-(0[1-9]|1[0-2])$/.test(ym))throw Error("Mes inválido.");
 const t=table_(a.c),log=t.book.getSheetByName(a.c.logName);if(!log||log.getLastRow()<2)return [];
 const data=log.getRange(2,1,log.getLastRow()-1,LOG_HEADERS_.length).getValues();
 return data.filter(r=>date_(r[1]).startsWith(ym)).slice(-100).reverse().map(r=>({at:r[0] instanceof Date?r[0].toISOString():String(r[0]),date:date_(r[1]),person:["Hugo","Adriana",a.c.supportName].indexOf(r[2]),actor:String(r[6]),prev:String(r[3]||""),next:String(r[4]||""),reason:String(r[5]),status:String(r[8]).split("|").pop()}));
}
