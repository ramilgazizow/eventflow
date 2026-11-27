import {describe,it,expect} from 'vitest';
import {isAllowedPushEndpoint} from '../supabase/functions/_shared/push-endpoint';
describe('граница доверия Web Push',()=>{
 it('принимает альтернативный Google-адрес, выданный реальным браузером',()=>{expect(isAllowedPushEndpoint('https://jmt17.google.com/fcm/send/test-subscription')).toBe(true)});
 it('принимает старые и новые маршруты FCM и остальные поддержанные службы',()=>{for(const url of ['https://fcm.googleapis.com/fcm/send/test','https://fcm.googleapis.com/wp/test','https://fcm.googleapis.com/preprod/wp/test','https://updates.push.services.mozilla.com/wpush/v2/test','https://web.push.apple.com/test','https://wns2-test.notify.windows.com/?token=test'])expect(isAllowedPushEndpoint(url),url).toBe(true)});
 it('не позволяет отправить данные на локальный сервер, похожий домен или нестандартный порт',()=>{for(const url of ['http://fcm.googleapis.com/wp/test','https://127.0.0.1/private','https://jmt17.google.com.evil.test/fcm/send/test','https://fcm.googleapis.com@127.0.0.1/private','https://user:pass@fcm.googleapis.com/wp/test','https://fcm.googleapis.com:8443/wp/test','https://jmt17.google.com/log','https://untrusted.example/wp/test','not a URL'])expect(isAllowedPushEndpoint(url),url).toBe(false)});
});
