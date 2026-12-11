// Cloudflare Pages Function : appelle Claude pour décortiquer / regrouper les idées.
// Nécessite le secret ANTHROPIC_API_KEY (Pages > Settings > Variables and Secrets).
const MODEL = 'claude-haiku-5-5';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export async function onRequestPost({ request, env }) {
  if (!env.ANTHROPIC_API_KEY) return json({ error: 'not_configured' }, 503);

  // Même origine uniquement, pour que personne d'autre ne dépense la clé.
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'forbidden' }, 403);

  let prompt;
  try { prompt = (await request.json()).prompt; } catch (e) { return json({ error: 'bad_request' }, 400); }
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 12000) return json({ error: 'bad_request' }, 400);

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({ model: MODEL, max_tokens: 1024, messages: [{ role: 'user', content: prompt }] }),
  });
  if (r.status === 429) return json({ error: 'rate_limited' }, 429);
  if (!r.ok) return json({ error: 'upstream' }, 502);

  const data = await r.json();
  const text = (data.content || []).map((b) => b.text || '').join('');
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return json({ error: 'unreadable' }, 502);
  try { return json({ result: JSON.parse(m[0]) }); } catch (e) { return json({ error: 'unreadable' }, 502); }
}
