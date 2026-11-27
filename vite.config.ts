import {defineConfig,type Connect,type Plugin} from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import {handleKaiRequest,isKaiRequest} from './server/kai-schedule';

function kaiScheduleApi(): Plugin {
 const middleware: Connect.NextHandleFunction = async (request,response,next) => {
  const {url: incomingUrl, method} = request as typeof request & {url?:string;method?:string};
  const url = new URL(incomingUrl ?? '/', 'http://localhost');
  if(!isKaiRequest(url.pathname)) return next();
  const result = await handleKaiRequest(new Request(url,{method}));
  response.writeHead(result.status,Object.fromEntries(result.headers));
  response.end(await result.text());
 };
 return {
  name:'kai-schedule',
  configureServer(server){server.middlewares.use(middleware)},
  configurePreviewServer(server){server.middlewares.use(middleware)},
 };
}

export default defineConfig({plugins:[kaiScheduleApi(),react(),tailwind()],build:{rollupOptions:{output:{manualChunks:{calendar:['@fullcalendar/react','@fullcalendar/daygrid','@fullcalendar/timegrid','@fullcalendar/interaction','@fullcalendar/luxon3'],supabase:['@supabase/supabase-js'],ical:['ical.js']}}}}});
