import {createClient} from 'npm:@supabase/supabase-js@2.118.0';
export const env=(name:string)=>{const v=Deno.env.get(name);if(!v)throw Error('Не настроен '+name);return v};
export const admin=()=>createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}});
export const origin = () => (Deno.env.get('ALLOWED_ORIGIN') ?? '').replace(/\/$/, '');
export const kaiSiteOrigin = Deno.env.get('SECONDARY_SITE_ORIGIN')?.replace(/\/$/, '') || origin();

export function cors(request: Request) {
  const headers = new Headers({
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST,GET,OPTIONS',
    'Vary': 'Origin',
  });
  const caller = request.headers.get('Origin');
  if (caller && (caller === origin() || caller === kaiSiteOrigin)) {
    headers.set('Access-Control-Allow-Origin', caller);
  }
  return headers;
}

export function jsonFor(request: Request) {
  const headers = cors(request);
  headers.set('Content-Type', 'application/json');
  return (data: unknown, status = 200) => new Response(JSON.stringify(data), {status, headers});
}
export async function authenticate(req:Request){const token=req.headers.get('authorization')?.replace(/^Bearer /i,'');if(!token)throw Error('Требуется вход в аккаунт');const {data,error}=await admin().auth.getUser(token);if(error||!data.user)throw Error('Сессия истекла. Войдите снова.');return data.user;}
export function check<T>(result:{data:T;error:unknown}):T{if(result.error)throw Error('Ошибка базы данных: '+(result.error as {message?:string}).message);return result.data;}
export async function serverSecret(name:string,optional=false):Promise<string>{const configured=Deno.env.get(name);if(configured)return configured;const value=check(await admin().rpc('eventflow_read_secret',{p_name:name}));if(value)return String(value);if(optional)return '';throw Error('Не настроен '+name);}
const encode=(b:Uint8Array)=>btoa(String.fromCharCode(...b));
const decode=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function key(){return crypto.subtle.importKey('raw',decode(await serverSecret('TOKEN_ENCRYPTION_KEY')),'AES-GCM',false,['encrypt','decrypt'])}
export async function encrypt(value:string){const iv=crypto.getRandomValues(new Uint8Array(12));const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(),new TextEncoder().encode(value));return encode(iv)+'.'+encode(new Uint8Array(data));}
export async function decrypt(value:string){const [iv,data]=value.split('.');return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv)},await key(),decode(data)));}
