export default {
  async fetch(req, env) {
    const h = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: h });

    const SEKRET = 'FORMIX_SEKRET_2026_PL';
    async function podpisz(czesc) {
      const enc = new TextEncoder();
      const key = await crypto.subtle.importKey('raw', enc.encode(SEKRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      const sig = await crypto.subtle.sign('HMAC', key, enc.encode(czesc));
      return Array.from(new Uint8Array(sig)).slice(0, 2).map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    }

    if (req.method === 'GET') {
      const urlObj = new URL(req.url);
      if (urlObj.searchParams.get('gen') === 'FORMIXADMIN2026') {
        const ile = Math.min(200, Math.max(1, parseInt(urlObj.searchParams.get('ile') || '20', 10)));
        const znaki = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const lista = [];
        for (let i = 0; i < ile; i++) {
          let rnd = '';
          const buf = crypto.getRandomValues(new Uint8Array(4));
          for (let j = 0; j < 4; j++) rnd += znaki[buf[j] % znaki.length];
          const sig = await podpisz(rnd);
          lista.push(`FX-${rnd}-${sig}`);
        }
        return new Response(lista.join('\n'), { headers: { ...h, 'Content-Type': 'text/plain; charset=utf-8' } });
      }
      return new Response('OK', { headers: h });
    }

    if (req.method !== 'POST') return new Response('OK', { headers: h });

    try {
      const body = await req.json();
      const { imageBase64, mimeType, mode, profil, pytanie, historia, kod, deviceId } = body;

      if (mode === 'verify_code') {
        const czystyKod = String(kod || '').trim().toUpperCase();
        const dev = String(deviceId || '').trim();
        const m = czystyKod.match(/^FX-([A-Z0-9]{4})-([A-F0-9]{4})$/);
        if (!m) {
          return new Response(JSON.stringify({ ok: false, error: 'Nieprawidłowy format kodu (poprawny format: FX-XXXX-YYYY).' }), { headers: { ...h, 'Content-Type': 'application/json' } });
        }
        const oczekiwany = await podpisz(m[1]);
        if (m[2] !== oczekiwany) {
          return new Response(JSON.stringify({ ok: false, error: 'Ten kod aktywacyjny jest nieprawidłowy.' }), { headers: { ...h, 'Content-Type': 'application/json' } });
        }
        if (!env.KODY_KV) {
          return new Response(JSON.stringify({ ok: false, error: 'Błąd konfiguracji bazy kodów na serwerze.' }), { headers: { ...h, 'Content-Type': 'application/json' } });
        }

        const teraz = Date.now();
        const zapisany = await env.KODY_KV.get(czystyKod, { type: 'json' });
        if (zapisany) {
          if (zapisany.deviceId !== dev) {
            return new Response(JSON.stringify({ ok: false, error: 'Ten kod został już aktywowany na innym urządzeniu.' }), { headers: { ...h, 'Content-Type': 'application/json' } });
          }
          if (teraz > zapisany.expiresAt) {
            return new Response(JSON.stringify({ ok: false, error: 'Ważność tego kodu (30 dni) wygasła. Wykup nowy kod na kolejny miesiąc.' }), { headers: { ...h, 'Content-Type': 'application/json' } });
          }
          return new Response(JSON.stringify({ ok: true, expiresAt: zapisany.expiresAt }), { headers: { ...h, 'Content-Type': 'application/json' } });
        }

        const expiresAt = teraz + 30 * 24 * 60 * 60 * 1000;
        await env.KODY_KV.put(czystyKod, JSON.stringify({ deviceId: dev, activatedAt: teraz, expiresAt }), { expirationTtl: 31 * 24 * 60 * 60 });
        return new Response(JSON.stringify({ ok: true, expiresAt }), { headers: { ...h, 'Content-Type': 'application/json' } });
      }

      if (!env.GEMINI_API_KEY) {
        return new Response(JSON.stringify({ ok: false, error: 'Brak klucza GEMINI_API_KEY w Cloudflare.' }), { headers: { ...h, 'Content-Type': 'application/json' } });
      }

      const celMap = {
        strength: 'budowa siły i masy mięśniowej',
        recomp: 'redukcja tkanki tłuszczowej i ujędrnienie sylwetki',
        glutes: 'wzmocnienie pośladków, brzucha i poprawa proporcji'
      };
      const celPl = profil && profil.cel ? (celMap[profil.cel] || profil.cel) : 'poprawa sprawności i sylwetki';

      const wywiadProTxt = profil && profil.wywiadPro
        ? ` | Wywiad PRO: Kontuzje/ograniczenia: ${profil.wywiadPro.kontuzje || 'brak'}, Tryb pracy/kroki: ${profil.wywiadPro.praca || 'brak'}, Czas treningu: ${profil.wywiadPro.czas || '60 min'}, Liczba posiłków: ${profil.wywiadPro.posilki || '4'}, Wykluczenia w diecie: ${profil.wywiadPro.wykluczenia || 'brak'}, Typowy dzień jedzenia: ${profil.wywiadPro.jadlospis || 'brak'}.`
        : '';

      const daneAnkiety = profil
        ? `Wiek: ${profil.wiek || '?'} lat, Wzrost: ${profil.wzrost || '?'} cm, Waga: ${profil.waga || '?'} kg, Cel: ${celPl}${profil.kcal ? ', Zapotrzebowanie: ' + profil.kcal + ' kcal' : ''}.${wywiadProTxt}`
        : 'Brak wypełnionej ankiety.';

      const url = 'https://' + ['generativelanguage', 'googleapis', 'com'].join('.') + '/v1beta/models/gemini-3.5-flash-lite:generateContent?key=' + env.GEMINI_API_KEY;

      if (mode === 'czat') {
        if (!pytanie || !pytanie.trim()) {
          return new Response(JSON.stringify({ ok: false, error: 'Wpisz swoje pytanie do trenera AI.' }), { headers: { ...h, 'Content-Type': 'application/json' } });
        }
        const sysPrompt = `Jesteś profesjonalnym, konkretnym polskim trenerem personalnym i dietetykiem sportowym w aplikacji FORMIX PRO.
Kontekst klienta: ${daneAnkiety}
ZASADY:
- Odpowiadaj po polsku, rzeczowo, bez lania wody (maksymalnie 4-6 krótkich zdań lub przejrzyste punkty).
- Zawsze uwzględniaj kontuzje, wykluczenia żywieniowe i kalorie klienta z wywiadu PRO, jeśli są podane.
- Nie stawiaj diagnoz medycznych i nie spekuluj o hormonach; przy ostrym bólu zalecaj konsultację z fizjoterapeutą lub lekarzem.`;

        const contents = [{ role: 'user', parts: [{ text: sysPrompt }] }];
        if (Array.isArray(historia)) {
          historia.slice(-6).forEach((m) => {
            contents.push({ role: m.role === 'ai' ? 'model' : 'user', parts: [{ text: String(m.text || '') }] });
          });
        }
        contents.push({ role: 'user', parts: [{ text: pytanie.trim() }] });

        const r = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: contents, generationConfig: { temperature: 0.45, maxOutputTokens: 550 } })
        });
        const d = await r.json();
        if (d.error) {
          return new Response(JSON.stringify({ ok: false, error: 'Błąd usługi AI: ' + d.error.message }), { headers: { ...h, 'Content-Type': 'application/json' } });
        }
        const odp = d?.candidates?.[0]?.content?.parts?.[0]?.text || 'Nie udało się wygenerować odpowiedzi.';
        return new Response(JSON.stringify({ ok: true, mode: 'czat', reply: odp.trim() }), { headers: { ...h, 'Content-Type': 'application/json' } });
      }

      const prompt = mode === 'sylwetka'
        ? `Jesteś doświadczonym polskim trenerem przygotowania motorycznego w aplikacji FORMIX.
Twoim zadaniem jest wstępna ocena postawy i proporcji na podstawie zdjęcia. ${daneAnkiety}

ETAP 1 — KONTROLA JAKOŚCI ZDJĘCIA (OBOWIĄZKOWA):
Odrzuć zdjęcie, jeśli:
- widać wyłącznie twarz lub głowę (selfie),
- osoba siedzi, leży lub sylwetka jest ucięta powyżej klatki piersiowej,
- zdjęcie jest bardzo ciemne, rozmazane lub luźne ubranie całkowicie zasłania linię barków i tułowia,
- na zdjęciu nie ma człowieka.
W przypadku odrzucenia zwróć WYŁĄCZNIE JSON:
{"odrzucone":true,"powod":"Krótki, uprzejmy powód po polsku + jasna wskazówka, jak zrobić poprawne zdjęcie (np. stań przodem w dobrym świetle tak, aby było widać sylwetkę od pasa w górę lub w całości)."}

ETAP 2 — OBSERWACJE WIZUALNE (TYLKO GDY ZDJĘCIE JEST PRZYDATNE):
Zasady bezwzględne:
- Pisz naturalną, poprawną polszczyzną (zero angielskich słów).
- NIE oceniaj atrakcyjności ani wyglądu (żadnych punktów ani komplementów).
- NIE składaj obietnic transformacji ani prognoz efektów w czasie.
- NIE wspominaj o hormonach, zdrowiu ani badaniach medycznych.

Zwróć WYŁĄCZNIE czysty JSON:
{
  "odrzucone": false,
  "obserwacjaGlowna": "1 konkretne, neutralne zdanie o postawie i ustawieniu sylwetki widocznej na zdjęciu",
  "mocneStrony": ["konkretna obserwacja postawy/proporcji 1", "obserwacja 2", "obserwacja 3"],
  "priorytetyRuchowe": ["obszar do wzmocnienia lub mobilizacji 1", "priorytet 2", "priorytet 3"],
  "krokiWPlanie": ["konkretne zalecenie treningowe pod cel: ${celPl}", "wskazówka techniczna do zastosowania na treningu"]
}`
        : `Jesteś polskim dietetykiem sportowym w aplikacji FORMIX. ${daneAnkiety}

ETAP 1 — KONTROLA JAKOŚCI ZDJĘCIA:
Jeśli na zdjęciu nie widać wyraźnie jedzenia/posiłku lub zdjęcie jest zbyt ciemne/nieostre, zwróć WYŁĄCZNIE JSON:
{"odrzucone":true,"powod":"Na zdjęciu nie widać wyraźnie posiłku. Zrób zdjęcie talerza z góry w dobrym świetle, aby oszacować składniki i kalorie."}

ETAP 2 — SZACOWANIE WIZUALNE POSIŁKU:
Oszacuj składniki i makroskładniki wyłącznie jako przybliżenie wizualne. Pisz naturalnie po polsku, bez angielskich słów. Zwróć WYŁĄCZNIE czysty JSON:
{
  "odrzucone": false,
  "nazwaPosilku": "Polska nazwa rozpoznanego dania",
  "kcal": 500,
  "bialko": 40,
  "tluszcze": 15,
  "wegle": 45,
  "skladniki": ["składnik 1 (szacowana porcja)", "składnik 2 (szacowana porcja)"],
  "komentarz": "1-2 zdania rzeczowej uwagi żywieniowej dopasowanej do celu: ${celPl}."
}`;

      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: imageBase64 } }] }],
          generationConfig: { temperature: 0.2, responseMimeType: 'application/json' }
        })
      });
      const d = await r.json();
      if (d.error) {
        return new Response(JSON.stringify({ ok: false, error: 'Błąd usługi AI: ' + d.error.message }), { headers: { ...h, 'Content-Type': 'application/json' } });
      }
      const txt = d?.candidates?.[0]?.content?.parts?.[0]?.text;
      const parsed = JSON.parse(txt);

      if (parsed.odrzucone) {
        return new Response(JSON.stringify({ ok: false, rejected: true, error: parsed.powod }), { headers: { ...h, 'Content-Type': 'application/json' } });
      }

      return new Response(JSON.stringify({ ok: true, mode, data: parsed }), { headers: { ...h, 'Content-Type': 'application/json' } });
    } catch (e) {
      return new Response(JSON.stringify({ ok: false, error: 'Nie udało się przetworzyć zapytania. Spróbuj ponownie.' }), { headers: { ...h, 'Content-Type': 'application/json' } });
    }
  }
};
