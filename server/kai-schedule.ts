import {fetchKaiMatches, fetchKaiSchedule, validKaiQuery, validKaiSelection} from '../src/kai-source';

export function isKaiRequest(pathname: string) {
  return pathname.startsWith('/api/kai/');
}

export async function handleKaiRequest(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const action = url.pathname === '/api/kai/search' ? 'search' : url.pathname === '/api/kai/schedule' ? 'schedule' : null;
  const mode = url.searchParams.get('mode');
  const error = (status: number, message: string) => Response.json({error: message}, {status, headers: {'cache-control': 'no-store'}});
  if (!action) return error(404, 'Страница не найдена');
  if (request.method !== 'GET') return error(405, 'Запрос не поддерживается');
  if (mode !== 'group' && mode !== 'teacher') return error(400, 'Выберите поиск по группе или преподавателю');

  try {
    if (action === 'search') {
      const query = (url.searchParams.get('q') ?? '').trim().normalize('NFC');
      if (!validKaiQuery(mode, query)) return error(400, mode === 'group' ? 'Введите номер группы' : 'Введите фамилию преподавателя');
      return Response.json(await fetchKaiMatches(mode, query), {headers: {'cache-control': 'public, max-age=300'}});
    }
    const id = (url.searchParams.get('id') ?? '').trim();
    const form = (url.searchParams.get('form') ?? '').trim();
    if (!validKaiSelection(mode, id, form)) return error(400, 'Выберите результат поиска');
    const fresh = url.searchParams.get('fresh') === '1';
    return Response.json(await fetchKaiSchedule(mode, id, form, {cache: fresh ? 'no-store' : 'default'}), {
      headers: {'cache-control': fresh ? 'no-store' : 'public, max-age=300'},
    });
  } catch {
    return error(502, 'Сайт КАИ сейчас не отвечает. Попробуйте обновить расписание позже.');
  }
}
