/** Only recognized browser push services may receive encrypted event payloads. */
export function isAllowedPushEndpoint(value:string):boolean{
 let url:URL;try{url=new URL(value)}catch{return false;}
 if(url.protocol!=='https:'||url.username||url.password||(url.port&&url.port!=='443'))return false;
 const host=url.hostname;
 if(host==='fcm.googleapis.com')return ['/fcm/send/','/wp/','/preprod/wp/'].some(path=>url.pathname.startsWith(path));
 if(host==='jmt17.google.com')return url.pathname.startsWith('/fcm/send/');
 return host==='updates.push.services.mozilla.com'||host==='web.push.apple.com'||host.endsWith('.notify.windows.com');
}
