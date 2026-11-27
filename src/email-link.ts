export type EmailLink = {type:'recovery'|'email';tokenHash:string;expired:boolean};

// Only our two email actions are accepted; never follow a URL supplied in the link.
export function parseEmailLink(hash:string):EmailLink|null{
 const p=new URLSearchParams(hash.replace(/^#/,''));
 if(p.has('error_code')&&['otp_expired','access_denied'].includes(p.get('error_code')||''))return {type:'recovery',tokenHash:'',expired:true};
 const type=p.get('auth_action');
 if(type!=='recovery'&&type!=='email')return null;
 const tokenHash=p.get('token_hash')||'';
 return {type,tokenHash,expired:!tokenHash||tokenHash.length>512};
}
