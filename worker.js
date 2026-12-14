export default {
  async fetch(req, env) {
    const h = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: h });
    if (req.method !== 'POST') return new Response('OK', { headers: h });
    try {
      if (!env.GEMINI_API_KEY) {
        return new Response(JSON.stringify({ error: 'Brak klucza GEMINI_API_KEY w Cloudflare!' }), { headers: { ...h, 'Content-Type': 'application/json' } });
      }
      const { imageBase64, mimeType, mode, profil } = await req.json();
      const kcalInfo = profil && profil.kcal ? `Wyliczone zapotrzebowanie z ankiety: ${profil.kcal} kcal.` : 'Zapotrzebowanie kaloryczne: wg indywidualnego kalkulatora FORMIX.';
      const info = profil ? `Dane z ankiety: Wiek ${profil.wiek || '?'} lat, Wzrost ${profil.wzrost || '?'} cm, Waga ${profil.waga || '?'} kg, Cel: ${profil.cel || 'sprawność i kompozycja'}. ${kcalInfo}` : '';

      const prompt = mode === 'sylwetka'
        ? `Jesteś profesjonalnym trenerem przygotowania motorycznego FORMIX. Dokonaj neutralnej, rzeczowej oceny wizualnej postawy i proporcji ze zdjęcia. ${info}
ZASADY KRYTYCZNE:
1) NIE oceniaj atrakcyjności ani wyglądu w skali liczbowej.
2) NIE wspominaj o hormonach, kortyzolu, stresie, badaniach krwi ani kwestiach medycznych — ze zdjęcia oceniasz wyłącznie postawę, proporcje i potencjał treningowy.
3) Zwróć czysty JSON bez markdown:
{"typBudowy":"np. Proporcjonalna / Atletyczna","podtytul":"Neutralne podsumowanie punktu wyjścia","mocneStrony":["obserwacja postawy/proporcji 1","obserwacja 2","obserwacja 3"],"doPoprawy":["priorytet treningowy 1","priorytet 2","priorytet 3"],"prognoza3m":["orientacyjny efekt 1","orientacyjny efekt 2"],"prognoza6m":["orientacyjny efekt 1","orientacyjny efekt 2"],"prognoza12m":["orientacyjny efekt 1","orientacyjny efekt 2"],"planPodsumowanie":"4x Trening Siłowy • 2x Kondycja • ${profil && profil.kcal ? profil.kcal + ' kcal (z Twojej ankiety)' : 'Kalorie wg kalkulatora FORMIX'}","wskazowka":"Jedno praktyczne, konkretne zdanie porady technicznej lub treningowej po polsku."}`
        : `Jesteś dietetykiem sportowym FORMIX. Oszacuj posiłek ze zdjęcia. ${info}
ZASADY: Wyraźnie zaznacz w opisie, że podane gramatury i makroskładniki to szacunek wizualny. Zwróć czysty JSON bez markdown:
{"nazwaPosilku":"Nazwa dania po polsku","kcal":500,"bialko":40,"tluszcze":15,"wegle":45,"skladniki":["szacowany składnik 1","szacowany składnik 2"],"ocenaPosilku":"1-2 zdania rzeczowej oceny pod kątem diety sportowej po polsku."}`;

      const url = 'https://' + ['generativelanguage', 'googleapis', 'com'].join('.') + '/v1beta/models/gemini-3.5-flash-lite:generateContent?key=' + env.GEMINI_API_KEY;
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: imageBase64 } }] }], generationConfig: { temperature: 0.3, responseMimeType: 'application/json' } }) });
      const d = await r.json();
      if (d.error) {
        return new Response(JSON.stringify({ error: 'Google API: ' + d.error.message }), { headers: { ...h, 'Content-Type': 'application/json' } });
      }
      const txt = d?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!txt) {
        return new Response(JSON.stringify({ error: 'Pusta odpowiedź z Google.' }), { headers: { ...h, 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ ok: true, mode, data: JSON.parse(txt) }), { headers: { ...h, 'Content-Type': 'application/json' } });
    } catch (e) {
      return new Response(JSON.stringify({ error: 'Wyjątek: ' + e.message }), { headers: { ...h, 'Content-Type': 'application/json' } });
    }
  }
};
