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

    async function sendCodeEmail(customerEmail) {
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
            text: `Dziękujemy za zakup FORMIX PRO! Twój indywidualny kod aktywacyjny na 30 dni (1 urządzenie): ${newCode}. Jak aktywować: 1) Wejdź na formixapp.pl 2) Kliknij POSTĘPY na dolnym pasku 3) Wejdź w USTAWIENIA (Profil, kody PRO i kopia) 4) Wpisz kod i kliknij Aktywuj.`,
            html: `<div style="font-family:Arial,sans-serif;background:#05070b;color:#fff;padding:24px;border-radius:14px;"><h2 style="color:#84ff00;margin-top:0;">Dziękujemy za zakup FORMIX PRO!</h2><p>Twój indywidualny kod na <b>30 dni pełnego dostępu</b> (1 kod = 1 urządzenie):</p><div style="background:#0d141d;border:2px solid #84ff00;padding:16px;font-size:22px;font-weight:900;letter-spacing:2px;text-align:center;border-radius:10px;color:#84ff00;margin:16px 0;">${newCode}</div><p><b>Jak aktywować dostęp w 10 sekund:</b></p><ol style="line-height:1.6;"><li>Wejdź na <a href="https://formixapp.pl" style="color:#84ff00;">https://formixapp.pl</a></li><li>Kliknij <b>POSTĘPY</b> w dolnym menu</li><li>Wejdź w <b>USTAWIENIA</b> (sekcja: <i>Profil, kody PRO i kopia</i>)</li><li>Wpisz powyższy kod i kliknij <b>Aktywuj</b></li></ol></div>`
          })
        });
        mailResult = await mailRes.json().catch(() => null);
      }
      return { newCode, mailResult };
    }
    __name(sendCodeEmail, "sendCodeEmail");

    if (req.method === "GET") {
      const urlObj = new URL(req.url);

      if (urlObj.searchParams.get("auto_send_code") === "1") {
        if (urlObj.searchParams.get("secret") !== "FORMIXADMIN2026") {
          return new Response(JSON.stringify({ error: "Brak autoryzacji" }), { status: 401, headers: { ...h, "Content-Type": "application/json" } });
        }
        const customerEmail = (urlObj.searchParams.get("email") || "").trim().toLowerCase();
        if (!customerEmail || !customerEmail.includes("@")) {
          return new Response(JSON.stringify({ error: "Brak poprawnego emaila" }), { status: 400, headers: { ...h, "Content-Type": "application/json" } });
        }
        const { newCode, mailResult } = await sendCodeEmail(customerEmail);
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
      return new Response("OK", { headers: h });
    }
    if (req.method !== "POST") return new Response("OK", { headers: h });

    const urlPost = new URL(req.url);
    if (urlPost.searchParams.get("stripe_webhook") === "1") {
      try {
        const event = await req.json();
        if (event.type === "checkout.session.completed") {
          const session = event.data?.object || {};
          const customerEmail = (session.customer_details?.email || session.customer_email || "").trim().toLowerCase();
          if (customerEmail && customerEmail.includes("@")) {
            await sendCodeEmail(customerEmail);
          }
        }
        return new Response(JSON.stringify({ received: true }), { headers: { ...h, "Content-Type": "application/json" } });
      } catch (err) {
        return new Response(JSON.stringify({ error: "Webhook error" }), { status: 400, headers: { ...h, "Content-Type": "application/json" } });
      }
    }

    try {
      const body = await req.json();
      const { imageBase64, mimeType, mode, profil, pytanie, historia, kod, deviceId } = body;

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
