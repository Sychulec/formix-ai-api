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

      if (urlObj.searchParams.get("auto_send_code") === "1") {
        if (urlObj.searchParams.get("secret") !== "FORMIXADMIN2026") {
          return new Response(JSON.stringify({ error: "Brak autoryzacji" }), { status: 401, headers: { ...h, "Content-Type": "application/json" } });
        }
        const customerEmail = (urlObj.searchParams.get("email") || "").trim();
        if (!customerEmail || !customerEmail.includes("@")) {
          return new Response(JSON.stringify({ error: "Brak poprawnego emaila" }), { status: 400, headers: { ...h, "Content-Type": "application/json" } });
        }
        const znaki = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        let rnd = "";
        const buf = crypto.getRandomValues(new Uint8Array(4));
        for (let j = 0; j < 4; j++) rnd += znaki[buf[j] % znaki.length];
        const sig = await podpisz(rnd);
        const newCode = `FX-${rnd}-${sig}`;

        const resendUrl = ["https://api.resend", "com/emails"].join(".");
        let mailResult = null;
        if (env.RESEND_API_KEY) {
          const mailRes = await fetch(resendUrl, {
            method: "POST",
            headers: { "Authorization": `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              from: "FORMIX PRO <kontakt@formixapp.pl>",
              to: [customerEmail],
              subject: `Twój kod dostępu FORMIX PRO: ${newCode}`,
              html: `<div style="font-family:Arial,sans-serif;background:#05070b;color:#fff;padding:24px;border-radius:14px;"><h2 style="color:#84ff00;">Dziękujemy za zakup FORMIX PRO!</h2><p>Twój indywidualny kod na <b>30 dni pełnego dostępu</b> (1 kod = 1 urządzenie):</p><div style="background:#0d141d;border:2px solid #84ff00;padding:16px;font-size:22px;font-weight:900;text-align:center;border-radius:10px;color:#84ff00;margin:16px 0;">${newCode}</div><p>Wejdź na <b>formixapp.pl</b> → <b>POSTĘPY → PROFIL, KODY PRO I KOPIA</b>, wpisz kod i kliknij <b>Aktywuj</b>.</p></div>`
            })
          });
          mailResult = await mailRes.json().catch(() => null);
        }
        return new Response(JSON.stringify({ ok: true, code: newCode, sentTo: customerEmail, mailResult }), { headers: { ...h, "Content-Type": "application/json" } });
      }

      const isGenStandard = urlObj.searchParams.get("gen") === "FORMIXADMIN2026";
      if (isGenStandard) {
        const ile = Math.min(200, Math.max(1, parseInt(urlObj.searchParams.get("ile") || "20", 10)));
        const znaki = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        const lista = [];
        for (let i = 0; i < ile; i++) {
          let rnd = "";
          const buf = crypto.getRandomValues(new Uint8Array(4));
          for (let j = 0; j < 4; j++) rnd += znaki[buf[j] % znaki.length];
          const sig = await podpisz(rnd);
          lista.push(`FX-${rnd}-${sig}`);
        }
        return new Response(lista.join("\n"), { headers: { ...h, "Content-Type": "text/plain; charset=utf-8" } });
      }
            if (urlObj.searchParams.get("stats") === "FORMIXADMIN2026" && env.KODY_KV) {
        const dane = (await env.KODY_KV.get("ANALYTICS_SUMMARY", { type: "json" })) || {
          totalUsers: 0, returningUsers: 0, trialsStarted: 0, countries: {}, daily: {}
        };
        return new Response(JSON.stringify({ ok: true, stats: dane }), { headers: { ...h, "Content-Type": "application/json" } });
      }

      return new Response("OK", { headers: h });
    }
    if (req.method !== "POST") return new Response("OK", { headers: h });
    try {
      const body = await req.json();
            const { imageBase64, mimeType, images, mode, profil, pytanie, historia, kod, deviceId } = body;
      if (mode === "ping" && env.KODY_KV) {
        const dev = String(deviceId || "").trim();
        if (!dev) return new Response(JSON.stringify({ ok: true }), { headers: { ...h, "Content-Type": "application/json" } });
        const dzis = new Date().toISOString().slice(0, 10);
        const kraj = req.cf?.country || "PL";
        const userKey = "USR_" + dev;
        let u = await env.KODY_KV.get(userKey, { type: "json" });
        const sum = (await env.KODY_KV.get("ANALYTICS_SUMMARY", { type: "json" })) || {
          totalUsers: 0, returningUsers: 0, trialsStarted: 0, countries: {}, daily: {}
        };
        if (!sum.daily[dzis]) sum.daily[dzis] = { newUsers: 0, activeUsers: 0, trials: 0 };

        if (!u) {
          u = { firstSeen: dzis, lastSeen: dzis, daysCount: 1, trialCounted: false, country: kraj };
          sum.totalUsers += 1;
          sum.daily[dzis].newUsers += 1;
          sum.daily[dzis].activeUsers += 1;
          sum.countries[kraj] = (sum.countries[kraj] || 0) + 1;
        } else if (u.lastSeen !== dzis) {
          u.lastSeen = dzis;
          u.daysCount = (u.daysCount || 1) + 1;
          sum.daily[dzis].activeUsers += 1;
          if (u.daysCount === 2) sum.returningUsers += 1;
        }

        if (body.hasTrial && !u.trialCounted) {
          u.trialCounted = true;
          sum.trialsStarted += 1;
          sum.daily[dzis].trials += 1;
        }

        await env.KODY_KV.put(userKey, JSON.stringify(u));
        await env.KODY_KV.put("ANALYTICS_SUMMARY", JSON.stringify(sum));
        return new Response(JSON.stringify({ ok: true }), { headers: { ...h, "Content-Type": "application/json" } });
      }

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

      if (!env.GEMINI_API_KEY) return new Response(JSON.stringify({ ok: false, error: "Brak GEMINI_API_KEY." }), { headers: { ...h, "Content-Type": "application/json" } });
      const url = "https://" + ["generativelanguage", "googleapis", "com"].join(".") + "/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + env.GEMINI_API_KEY;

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

            if (mode === "sylwetka") {
        const listaZdjec = Array.isArray(images) && images.length > 0
          ? images
          : (imageBase64 ? [{ mimeType: mimeType || "image/jpeg", data: imageBase64 }] : []);

        if (listaZdjec.length < 3) {
          return new Response(JSON.stringify({ ok: false, rejected: true, error: "Dodaj wszystkie 3 zdjęcia całej postury: Przód, Bok oraz Tył." }), { headers: { ...h, "Content-Type": "application/json" } });
        }

        const promptPostura = `Jesteś polskim trenerem przygotowania motorycznego i dietetykiem FORMIX. Analizujesz 3 zdjęcia całej sylwetki użytkownika (kolejno: 1. PRZÓD, 2. BOK, 3. TYŁ) po okresie treningowym.
Kontekst użytkownika: ${daneAnkiety}

ZASADY:
1. Jeśli na którymś ze zdjęć nie widać wyraźnie całej stojącej sylwetki (np. sama twarz na pierwszym planie, ujęcie na siedząco lub ciemność), zwróć:
{"odrzucone":true,"powod":"Jedno ze zdjęć (np. selfie samej twarzy) nie pokazuje całej stojącej postury. Zrób 3 wyraźne zdjęcia od stóp do głów: Przód, Bok i Tył."}
2. Jeśli wszystkie 3 ujęcia są poprawne, oceń postawę i proporcje (bez diagnoz medycznych i bez obietnic efektów) oraz wskaż konkretne poprawki w ćwiczeniach i makroskładnikach (B/T/W). Zwróć WYŁĄCZNIE czysty JSON:
        const btnApply = document.getElementById('btn-apply-cycle');
        if (btnApply) {
          btnApply.addEventListener('click', () => {
            try {
              const neon = JSON.parse(localStorage.getItem('fx_neon') || '{}');
              if (json.data.noweMakro) {
                neon.k = json.data.noweMakro.kcal || neon.k;
                neon.b = json.data.noweMakro.b || neon.b;
                neon.t = json.data.noweMakro.t || neon.t;
                neon.w = json.data.noweMakro.w || neon.w;
              }
              if (Array.isArray(json.data.noweCwiczenia) && Array.isArray(neon.plan) && neon.plan[0]) {
                json.data.noweCwiczenia.forEach((cw) => {
                  neon.plan[0].ex.push({ n: cw.nazwa, s: cw.serie || 3, r: cw.powt || '10-12' });
                });
              }
              localStorage.setItem('fx_neon', JSON.stringify(neon));
              localStorage.setItem('formix_cykl_start_v1', String(Date.now()));
              if (typeof window.drw === 'function') window.drw();
              btnApply.disabled = true;
              btnApply.textContent = '✓ ZAPISANO NOWY CYKL 28 DNI';
              const msgEl = document.getElementById('apply-cycle-msg');
              if (msgEl) {
                msgEl.style.display = 'block';
                msgEl.textContent = 'Makro, nowe ćwiczenia oraz licznik Dzień 1/28 zostały zaktualizowane!';
              }
            } catch (err) {}
          });
        }

              if (json.data.noweMakro) {
                neon.k = json.data.noweMakro.kcal || neon.k;
                neon.b = json.data.noweMakro.b || neon.b;
                neon.t = json.data.noweMakro.t || neon.t;
                neon.w = json.data.noweMakro.w || neon.w;
              }
              if (Array.isArray(json.data.noweCwiczenia) && Array.isArray(neon.plan) && neon.plan[0]) {
                json.data.noweCwiczenia.forEach((cw) => {
                  neon.plan[0].ex.push({ n: cw.nazwa, s: cw.serie || 3, r: cw.powt || '10-12' });
                });
              }
              localStorage.setItem('fx_neon', JSON.stringify(neon));
              localStorage.setItem('formix_cykl_start_v1', String(Date.now()));
              if (typeof window.drw === 'function') window.drw();
              btnApply.disabled = true;
              btnApply.textContent = '✓ ZAPISANO NOWY CYKL 28 DNI';
              const msgEl = document.getElementById('apply-cycle-msg');
              if (msgEl) {
                msgEl.style.display = 'block';
                msgEl.textContent = 'Makro, nowe ćwiczenia oraz licznik Dzień 1/28 zostały zaktualizowane!';
              }
            } catch (err) {}
          });
        }
false,
  "ocenaPostury": "2-3 zdania podsumowujące postawę z przodu, boku i tyłu",
  "poprawkiCwiczenia": ["konkretna zmiana w planie 1", "konkretna zmiana w planie 2"],
  "korektaMakro": "Konkretna wskazówka co zmienić w kaloriach, białku, węglowodanach i tłuszczach na kolejne 28 dni"
}`;

        const parts = [{ text: promptPostura }];
        listaZdjec.slice(0, 3).forEach((img) => {
          parts.push({
            inline_data: {
              mime_type: img.mimeType || "image/jpeg",
              data: img.data
            }
          });
        });

        const r = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0.25, responseMimeType: "application/json" } })
        });
        const d = await r.json();
        if (d.error) return new Response(JSON.stringify({ ok: false, error: "Błąd usługi AI: " + d.error.message }), { headers: { ...h, "Content-Type": "application/json" } });
        const parsed = JSON.parse(d?.candidates?.[0]?.content?.parts?.[0]?.text || "{}");
        if (parsed.odrzucone) return new Response(JSON.stringify({ ok: false, rejected: true, error: parsed.powod }), { headers: { ...h, "Content-Type": "application/json" } });
        return new Response(JSON.stringify({ ok: true, mode: "sylwetka", data: parsed }), { headers: { ...h, "Content-Type": "application/json" } });
      }

    } catch (e) {
      return new Response(JSON.stringify({ ok: false, error: "Nie udało się przetworzyć zapytania. Spróbuj ponownie." }), { headers: { ...h, "Content-Type": "application/json" } });
    }
  }
};
export { worker_default as default };
