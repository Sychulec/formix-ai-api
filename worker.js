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
      const info = profil ? `Wiek:${profil.wiek}, Wzrost:${profil.wzrost}cm, Waga:${profil.waga}kg.` : '';
      const prompt = mode === 'sylwetka'
        ? `Trener FORMIX. Oceń sylwetkę ze zdjęcia. ${info} Zwróć czysty JSON: {"ocena":"7.5","podtytul":"Dobry punkt wyjścia!","mocneStrony":["p1","p2","p3"],"doPoprawy":["p1","p2","p3"],"prognoza3m":["p1","p2"],"prognoza6m":["p1","p2"],"prognoza12m":["p1","p2"],"planPodsumowanie":"4x Siłowy • 2x Cardio • 2300 kcal • 8h Snu","wskazowka":"1 zdanie porady"}`
        : `Dietetyk FORMIX. Oceń posiłek ze zdjęcia. ${info} Zwróć czysty JSON: {"nazwaPosilku":"Danie","kcal":500,"bialko":40,"tluszcze":15,"wegle":45,"skladniki":["s1","s2"],"ocenaPosilku":"1 zdanie oceny"}`;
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
      const info = profil ? `Wiek:${profil.wiek}, Wzrost:${profil.wzrost}cm, Waga:${profil.waga}kg.` : '';
      const prompt = mode === 'sylwetka'
        ? `Trener FORMIX. Oceń sylwetkę ze zdjęcia. ${info} Zwróć czysty JSON: {"ocena":"7.5","podtytul":"Dobry punkt wyjścia!","mocneStrony":["p1","p2","p3"],"doPoprawy":["p1","p2","p3"],"prognoza3m":["p1","p2"],"prognoza6m":["p1","p2"],"prognoza12m":["p1","p2"],"planPodsumowanie":"4x Siłowy • 2x Cardio • 2300 kcal • 8h Snu","wskazowka":"1 zdanie porady"}`
        : `Dietetyk FORMIX. Oceń posiłek ze zdjęcia. ${info} Zwróć czysty JSON: {"nazwaPosilku":"Danie","kcal":500,"bialko":40,"tluszcze":15,"wegle":45,"skladniki":["s1","s2"],"ocenaPosilku":"1 zdanie oceny"}`;
      const url = 'https://' + ['generativelanguage', 'googleapis', 'com'].join('.') + `/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`;
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: imageBase64 } }] }], generationConfig: { temperature: 0.35, responseMimeType: 'application/json' } }) });
      const d = await r.json();
      if (d.error) {
        return new Response(JSON.stringify({ error: 'Google API: ' + d.error.message }), { headers: { ...h, 'Content-Type': 'application/json' } });
      }
      const txt = d?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!txt) {
        return new Response(JSON.stringify({ error: 'Pusta odpowiedź z Google: ' + JSON.stringify(d) }), { headers: { ...h, 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ ok: true, mode, data: JSON.parse(txt) }), { headers: { ...h, 'Content-Type': 'application/json' } });
    } catch (e) {
      return new Response(JSON.stringify({ error: 'Wyjątek: ' + e.message }), { headers: { ...h, 'Content-Type': 'application/json' } });
    }
  }
};

      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: imageBase64 } }] }], generationConfig: { temperature: 0.35, responseMimeType: 'application/json' } }) });
      const d = await r.json();
      if (d.error) {
        return new Response(JSON.stringify({ error: 'Google API: ' + d.error.message }), { headers: { ...h, 'Content-Type': 'application/json' } });
      }
      const txt = d?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!txt) {
        return new Response(JSON.stringify({ error: 'Pusta odpowiedź z Google: ' + JSON.stringify(d) }), { headers: { ...h, 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ ok: true, mode, data: JSON.parse(txt) }), { headers: { ...h, 'Content-Type': 'application/json' } });
    } catch (e) {
      return new Response(JSON.stringify({ error: 'Wyjątek: ' + e.message }), { headers: { ...h, 'Content-Type': 'application/json' } });
    }
  }
};
