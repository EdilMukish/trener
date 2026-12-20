// GET /api/share?k=… — страница клиента: только программа и недели, без анкеты и данных о здоровье.
import { send, fail, sb } from './_lib.js';

export default async function handler(req, res) {
  try {
    const k = String(new URL(req.url, 'http://x').searchParams.get('k') || '');
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(k)) return send(res, 404, { error: 'Ссылка не найдена' });
    const found = await sb(`clients?share_token=eq.${k}&archived=is.false&select=id,name,start_date,scheme_id,meso,weeks,places,unload_factor,unload_minus_sets`);
    const c = found[0];
    if (!c) return send(res, 404, { error: 'Ссылка не найдена или больше не работает. Попросите у тренера новую.' });
    const [schemes, rows, warmups] = await Promise.all([
      c.scheme_id ? sb(`schemes?id=eq.${c.scheme_id}&select=meso,unload_weeks`) : [],
      sb(`plan_rows?client_id=eq.${c.id}&select=id,meso,workout,block,ord,exercise_id,name,sets,reps,tempo,rest,loads,note&order=ord.asc`),
      sb('warmups?select=kind,phase,name,dose,note,ord&order=ord.asc'),
    ]);
    const exIds = [...new Set(rows.map((r) => r.exercise_id).filter(Boolean))];
    const ex = exIds.length ? await sb(`exercises?id=in.(${exIds.join(',')})&select=id,video`) : [];
    const video = Object.fromEntries(ex.filter((e) => e.video).map((e) => [e.id, e.video]));
    const { id, scheme_id, name, ...client } = c;
    send(res, 200, {
      client: { ...client, first_name: String(c.name || '').split(/\s+/)[0] },
      scheme: schemes[0] || null,
      rows: rows.map(({ id: _id, exercise_id, ...r }) => ({ ...r, video: video[exercise_id] || null })),
      warmups,
    });
  } catch (e) {
    fail(res, e);
  }
}
