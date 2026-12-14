export default {
  async fetch(req, env) {
    const h = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: h });
    if (req.method !== 'POST') return new Response('OK', { headers: h });
    try {
      if (!env.GEMINI_API_KEY) {
        return new Response(JSON.stringify({ error: 'Brak klucza GEMINI_API_KEY w Cloudflare.' }), { headers: { ...h, 'Content-Type': 'application/json' } });
      }
      const { imageBase64, mimeType, mode, profil } = await req.json();
      const celMap = {
        strength: 'budowa siły i masy mięśniowej',
        recomp: 'redukcja tkanki tłuszczowej i ujędrnienie sylwetki',
        glutes: 'wzmocnienie pośladków, brzucha i poprawa proporcji'
      };
      const celPl = profil && profil.cel ? (celMap[profil.cel] || profil.cel) : 'poprawa sprawności i sylwetki';
      const daneAnkiety = profil
        ? `Wiek: ${profil.wiek || 'brak'} lat, Wzrost: ${profil.wzrost || 'brak'} cm, Waga: ${profil.waga || 'brak'} kg, Cel z ankiety: ${celPl}.`
        : 'Brak wypełnionej ankiety.';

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
- NIE oceniaj atrakcyjności ani wyglądu (żadnych punktów ani komplementów typu ładna/zła sylwetka).
- NIE składaj obietnic transformacji ani prognoz efektów w czasie.
- NIE wspominaj o hormonach, zdrowiu ani badaniach medycznych.
- Oddziel to, co widzisz na zdjęciu (postawa, ustawienie barków, symetria, napięcie mięśniowe), od danych z ankiety.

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

      const url = 'https://' + ['generativelanguage', 'googleapis', 'com'].join('.') + '/v1beta/models/gemini-3.5-flash-lite:generateContent?key=' + env.GEMINI_API_KEY;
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
      return new Response(JSON.stringify({ ok: false, error: 'Nie udało się przetworzyć zdjęcia. Spróbuj ponownie.' }), { headers: { ...h, 'Content-Type': 'application/json' } });
    }
  }
};
