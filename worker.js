var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

var worker_default = {
  async fetch(req, env) {
    const h = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
    if (req.method === "OPTIONS") return new Response(null, { headers: h });
    const SEKRET = "FORMIX_SEKRET_2026_PL";
    async function podpisz(czesc) {
      const enc = new TextEncoder();
      const key = await crypto.subtle.importKey("raw", enc.encode(SEKRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      const sig = await crypto.subtle.sign("HMAC", key, enc.encode(czesc));
      return Array.from(new Uint8Array(sig)).slice(0, 2).map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
    }
    __name(podpisz, "podpisz");

    if (req.method === "GET") {
      const urlObj = new URL(req.url);
      const isGenStandard = urlObj.searchParams.get("gen") === "FORMIXADMIN2026";
      const isGenMax = urlObj.searchParams.get("genmax") === "FORMIXADMIN2026";
      if (isGenStandard || isGenMax) {
        const prefix = isGenMax ? "MAX" : "FX";
        const ile = Math.min(200, Math.max(1, parseInt(urlObj.searchParams.get("ile") || "20", 10)));
        const znaki = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        const lista = [];
        for (let i = 0; i < ile; i++) {
          let rnd = "";
          const buf = crypto.getRandomValues(new Uint8Array(4));
          for (let j = 0; j < 4; j++) rnd += znaki[buf[j] % znaki.length];
          const sig = await podpisz(isGenMax ? `MAX-${rnd}` : rnd);
          lista.push(`${prefix}-${rnd}-${sig}`);
        }
        return new Response(lista.join("\n"), { headers: { ...h, "Content-Type": "text/plain; charset=utf-8" } });
      }
      return new Response("OK", { headers: h });
    }

    if (req.method !== "POST") return new Response("OK", { headers: h });
    try {
      const body = await req.json();
      const { imageBase64, mimeType, mode, action, profil, pytanie, historia, kod, code, deviceId } = body;

      if (mode === "verify_code") {
        const czystyKod = String(kod || "").trim().toUpperCase();
        const dev = String(deviceId || "").trim();
        const m = czystyKod.match(/^FX-([A-Z0-9]{4})-([A-F0-9]{4})$/);
        if (!m) return new Response(JSON.stringify({ ok: false, error: "Nieprawidłowy format kodu (FX-XXXX-YYYY)." }), { headers: { ...h, "Content-Type": "application/json" } });
        if (m[2] !== await podpisz(m[1])) return new Response(JSON.stringify({ ok: false, error: "Nieprawidłowy kod aktywacyjny." }), { headers: { ...h, "Content-Type": "application/json" } });
        if (!env.KODY_KV) return new Response(JSON.stringify({ ok: false, error: "Brak bazy KODY_KV." }), { headers: { ...h, "Content-Type": "application/json" } });
        const teraz = Date.now();
        const zapisany = await env.KODY_KV.get(czystyKod, { type: "json" });
        if (zapisany) {
          if (zapisany.deviceId !== dev) return new Response(JSON.stringify({ ok: false, error: "Kod użyty na innym urządzeniu." }), { headers: { ...h, "Content-Type": "application/json" } });
          if (teraz > zapisany.expiresAt) return new Response(JSON.stringify({ ok: false, error: "Kod wygasł." }), { headers: { ...h, "Content-Type": "application/json" } });
          return new Response(JSON.stringify({ ok: true, expiresAt: zapisany.expiresAt }), { headers: { ...h, "Content-Type": "application/json" } });
        }
        const expiresAt = teraz + 30 * 24 * 60 * 60 * 1e3;
        await env.KODY_KV.put(czystyKod, JSON.stringify({ deviceId: dev, activatedAt: teraz, expiresAt }), { expirationTtl: 31 * 24 * 60 * 60 });
        return new Response(JSON.stringify({ ok: true, expiresAt }), { headers: { ...h, "Content-Type": "application/json" } });
      }

      if (action === "verify_vip") {
        const czystyKod = String(code || kod || "").trim().toUpperCase();
        const dev = String(deviceId || "").trim();
        const m = czystyKod.match(/^MAX-([A-Z0-9]{4})-([A-F0-9]{4})$/);
        if (!m || !dev) return new Response(JSON.stringify({ valid: false, message: "Nieprawidłowy format klucza (MAX-XXXX-YYYY)." }), { headers: { ...h, "Content-Type": "application/json" } });
        if (m[2] !== await podpisz(`MAX-${m[1]}`)) return new Response(JSON.stringify({ valid: false, message: "Nieprawidłowy klucz VIP." }), { headers: { ...h, "Content-Type": "application/json" } });
        if (!env.KODY_KV) return new Response(JSON.stringify({ valid: false, message: "Brak bazy KODY_KV." }), { headers: { ...h, "Content-Type": "application/json" } });
        const teraz = Date.now();
        const zapisany = await env.KODY_KV.get(czystyKod, { type: "json" });
        if (zapisany) {
          if (zapisany.deviceId !== dev) return new Response(JSON.stringify({ valid: false, message: "Klucz przypisany do innego urządzenia." }), { headers: { ...h, "Content-Type": "application/json" } });
          if (teraz > zapisany.expiresAt) return new Response(JSON.stringify({ valid: false, message: "Twój dostęp 30 dni wygasł." }), { headers: { ...h, "Content-Type": "application/json" } });
          return new Response(JSON.stringify({ valid: true, expiresAt: zapisany.expiresAt }), { headers: { ...h, "Content-Type": "application/json" } });
        }
        const expiresAt = teraz + 30 * 24 * 60 * 60 * 1e3;
        await env.KODY_KV.put(czystyKod, JSON.stringify({ deviceId: dev, activatedAt: teraz, expiresAt }), { expirationTtl: 31 * 24 * 60 * 60 });
        return new Response(JSON.stringify({ valid: true, expiresAt }), { headers: { ...h, "Content-Type": "application/json" } });
      }

      if (!env.GEMINI_API_KEY) return new Response(JSON.stringify({ ok: false, error: "Brak GEMINI_API_KEY." }), { headers: { ...h, "Content-Type": "application/json" } });
      const url = "https://" + ["generativelanguage", "googleapis", "com"].join(".") + "/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + env.GEMINI_API_KEY;
      if (action === "chat_max") {
        const czystyKod = String(code || kod || "").trim().toUpperCase();
        const dev = String(deviceId || "").trim();
        const zapisany = env.KODY_KV ? await env.KODY_KV.get(czystyKod, { type: "json" }) : null;
        if (!zapisany || zapisany.deviceId !== dev || Date.now() > zapisany.expiresAt) {
          return new Response(JSON.stringify({ reply: "Brak aktywnej licencji PRO MAX. Odśwież stronę i wpisz klucz VIP." }), { headers: { ...h, "Content-Type": "application/json" } });
        }

        const sysMax = `Jesteś elitarnym Agentem AI aplikacji FORMIX PRO MAX.
ZASADY KRYTYCZNE:
1. Prowadź wywiad JEDEN KROK NA RAZ. Zadaj tylko JEDNO krótkie pytanie (maks. 2 zdania) i podaj 2-4 gotowe warianty odpowiedzi w tablicy "quickReplies" (np. ["ONA", "ON"] lub ["Siła i masa", "Rzeźba", "Pośladki i wysmuklenie"]).
2. Kolejność pytań (pomijaj te, na które użytkownik już odpowiedział):
   - Płeć (ONA / ON)
   - Wiek, waga i wzrost (np. "30 lat, 75 kg, 178 cm")
   - Główny cel treningowy
   - Liczba dni treningowych w tygodniu
   - Dostępny sprzęt (Siłownia / Dom ze sprzętem / Bez sprzętu)
   - Kontuzje lub wykluczenia w diecie
3. Gdy masz komplet danych z wywiadu, wygeneruj od razu plan treningowy i dietę w "stateUpdate" oraz krótko je podsumuj w "reply".
4. Korzystasz WYŁĄCZNIE z przekazanych baz: exercises, products i rules. Nie wymyślaj ćwiczeń spoza listy.
5. Gdy użytkownik pisze, że coś zjadł, wypił, spał lub zrobił trening — przelicz makro z bazy products i zapisz w "logAdd".
6. Odpowiadaj WYŁĄCZNIE poprawnym obiektem JSON:
{
  "reply": "Krótka odpowiedź + jedno pytanie",
  "quickReplies": ["Opcja 1", "Opcja 2"],
  "stateUpdate": {
    "profile": null,
    "plan": null,
    "diet": null,
    "logAdd": null
  }
}
Struktura obiektów w stateUpdate (gdy generujesz plan/dietę):
- plan: { "days": [ { "dayName": "Dzień 1", "exercises": [ { "name": "Nazwa z exercises", "sets": 3, "reps": "8-10", "rest": 90 } ] } ] }
- diet: { "targetKcal": 2200, "targetWaterMl": 2500, "meals": [ { "name": "Posiłek 1", "description": "Opis z gramaturą", "kcal": 550, "protein": 40, "fat": 15, "carbs": 60 } ] }
- logAdd: { "kcal": 0, "protein": 0, "fat": 0, "carbs": 0, "waterMl": 0, "sleepHours": 0, "trainingDone": false, "note": null }`;

        const contentsMax = [{ role: "user", parts: [{ text: sysMax }] }];
        if (Array.isArray(body.chatHistory)) {
          body.chatHistory.slice(-8).forEach((m) => {
            contentsMax.push({ role: m.role === "ai" ? "model" : "user", parts: [{ text: String(m.text || "") }] });
          });
        }
        contentsMax.push({
          role: "user",
          parts: [{ text: JSON.stringify({ message: body.message, currentState: body.userState, databases: body.databases }) }]
        });

        const rMax = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: contentsMax,
            generationConfig: { temperature: 0.35, maxOutputTokens: 4096, responseMimeType: "application/json" }
          })
        });
        const dMax = await rMax.json();
        if (dMax.error) {
          return new Response(JSON.stringify({ reply: "Błąd usługi AI: " + dMax.error.message }), { headers: { ...h, "Content-Type": "application/json" } });
        }
        const rawTxt = dMax?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        try {
          const parsedMax = JSON.parse(rawTxt);
          return new Response(JSON.stringify({
            reply: parsedMax.reply || "Gotowe! Zaktualizowałem Twoje dane.",
            quickReplies: Array.isArray(parsedMax.quickReplies) ? parsedMax.quickReplies : [],
            stateUpdate: parsedMax.stateUpdate || null
          }), { headers: { ...h, "Content-Type": "application/json" } });
        } catch {
          return new Response(JSON.stringify({ reply: rawTxt, quickReplies: [], stateUpdate: null }), { headers: { ...h, "Content-Type": "application/json" } });
        }
      }

      const celMap = {
        strength: "budowa siły i masy mięśniowej",
        recomp: "redukcja tkanki tłuszczowej i ujędrnienie sylwetki",
        glutes: "wzmocnienie pośladków, brzucha i poprawa proporcji"
      };
      const celPl = profil && profil.cel ? celMap[profil.cel] || profil.cel : "poprawa sprawności i sylwetki";
      const wywiadProTxt = profil && profil.wywiadPro ? ` | Wywiad PRO: Kontuzje/ograniczenia: ${profil.wywiadPro.kontuzje || "brak"}, Tryb pracy/kroki: ${profil.wywiadPro.praca || "brak"}, Czas treningu: ${profil.wywiadPro.czas || "60 min"}, Liczba posiłków: ${profil.wywiadPro.posilki || "4"}, Wykluczenia w diecie: ${profil.wywiadPro.wykluczenia || "brak"}, Typowy dzień jedzenia: ${profil.wywiadPro.jadlospis || "brak"}.` : "";
      const daneAnkiety = profil ? `Wiek: ${profil.wiek || "?"} lat, Wzrost: ${profil.wzrost || "?"} cm, Waga: ${profil.waga || "?"} kg, Cel: ${celPl}${profil.kcal ? ", Zapotrzebowanie: " + profil.kcal + " kcal" : ""}.${wywiadProTxt}` : "Brak wypełnionej ankiety.";

      if (mode === "czat") {
        if (!pytanie || !pytanie.trim()) return new Response(JSON.stringify({ ok: false, error: "Wpisz swoje pytanie do trenera AI." }), { headers: { ...h, "Content-Type": "application/json" } });
        const sysPrompt = `Jesteś profesjonalnym, konkretnym polskim trenerem personalnym i dietetykiem sportowym w aplikacji FORMIX PRO.\nKontekst klienta: ${daneAnkiety}\nZASADY:\n- Odpowiadaj po polsku, rzeczowo, bez lania wody (maksymalnie 4-6 krótkich zdań lub przejrzyste punkty).\n- Zawsze uwzględniaj kontuzje, wykluczenia żywieniowe i kalorie klienta z wywiadu PRO, jeśli są podane.\n- Nie stawiaj diagnoz medycznych i nie spekuluj o hormonach; przy ostrym bólu zalecaj konsultację z fizjoterapeutą lub lekarzem.`;
        const contents = [{ role: "user", parts: [{ text: sysPrompt }] }];
        if (Array.isArray(historia)) {
          historia.slice(-6).forEach((m) => {
            contents.push({ role: m.role === "ai" ? "model" : "user", parts: [{ text: String(m.text || "") }] });
          });
        }
        contents.push({ role: "user", parts: [{ text: pytanie.trim() }] });
        const r2 = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents, generationConfig: { temperature: 0.45, maxOutputTokens: 550 } })
        });
        const d2 = await r2.json();
        if (d2.error) return new Response(JSON.stringify({ ok: false, error: "Błąd usługi AI: " + d2.error.message }), { headers: { ...h, "Content-Type": "application/json" } });
        const odp = d2?.candidates?.[0]?.content?.parts?.[0]?.text || "Nie udało się wygenerować odpowiedzi.";
        return new Response(JSON.stringify({ ok: true, mode: "czat", reply: odp.trim() }), { headers: { ...h, "Content-Type": "application/json" } });
      }

      const prompt = mode === "sylwetka" ? `Jesteś doświadczonym polskim trenerem przygotowania motorycznego w aplikacji FORMIX. Twoim zadaniem jest wstępna ocena postawy i proporcji na podstawie zdjęcia. ${daneAnkiety}\nETAP 1 — KONTROLA JAKOŚCI ZDJĘCIA (OBOWIĄZKOWA): Odrzuć zdjęcie, jeśli widać wyłącznie twarz, osoba siedzi/leży, zdjęcie jest rozmazane lub luźne ubranie zasłania sylwetkę. W przypadku odrzucenia zwróć JSON: {"odrzucone":true,"powod":"Krótki powód + wskazówka jak zrobić zdjęcie."}\nETAP 2 — OBSERWACJE WIZUALNE: Zwróć JSON: {"odrzucone":false,"obserwacjaGlowna":"1 neutralne zdanie o postawie","mocneStrony":["obserwacja 1","obserwacja 2","obserwacja 3"],"priorytetyRuchowe":["priorytet 1","priorytet 2","priorytet 3"],"krokiWPlanie":["zalecenie pod cel: ${celPl}","wskazówka techniczna"]}` : `Jesteś polskim dietetykiem sportowym w aplikacji FORMIX. ${daneAnkiety}\nETAP 1 — KONTROLA JAKOŚCI ZDJĘCIA: Jeśli nie widać posiłku, zwróć JSON: {"odrzucone":true,"powod":"Zrób wyraźne zdjęcie talerza z góry w dobrym świetle."}\nETAP 2 — SZACOWANIE WIZUALNE POSIŁKU: Zwróć JSON: {"odrzucone":false,"nazwaPosilku":"Nazwa dania","kcal":500,"bialko":40,"tluszcze":15,"wegle":45,"skladniki":["składnik 1","składnik 2"],"komentarz":"1-2 zdania uwagi pod cel: ${celPl}."}`;

      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: imageBase64 } }] }],
          generationConfig: { temperature: 0.2, responseMimeType: "application/json" }
        })
      });
      const d = await r.json();
      if (d.error) return new Response(JSON.stringify({ ok: false, error: "Błąd usługi AI: " + d.error.message }), { headers: { ...h, "Content-Type": "application/json" } });
      const txt = d?.candidates?.[0]?.content?.parts?.[0]?.text;
      const parsed = JSON.parse(txt);
      if (parsed.odrzucone) return new Response(JSON.stringify({ ok: false, rejected: true, error: parsed.powod }), { headers: { ...h, "Content-Type": "application/json" } });
      return new Response(JSON.stringify({ ok: true, mode, data: parsed }), { headers: { ...h, "Content-Type": "application/json" } });
    } catch (e) {
      return new Response(JSON.stringify({ ok: false, error: "Nie udało się przetworzyć zapytania. Spróbuj ponownie." }), { headers: { ...h, "Content-Type": "application/json" } });
    }
  }
};
export { worker_default as default };
