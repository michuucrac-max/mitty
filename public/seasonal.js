(() => {
  "use strict";

  // Molly follows the U.S. Northern Hemisphere meteorological calendar:
  // Winter: Dec-Feb | Spring: Mar-May | Summer: Jun-Aug | Fall: Sep-Nov.
  // Read the month in U.S. Eastern Time so the season does not depend on
  // the visitor's device timezone or hemisphere.
  const seasons = {
    spring: { name: "Primavera", image: "https://cdn.discordapp.com/attachments/1567006532531658794/1578094646553215076/images_72.jpg?ex=6b12f2ab&is=6b11a12b&hm=febd153bb1442131b21e9d01d4ee40cdbb7dc98995a02b470d6d0cd66c1eb81f&" },
    summer: { name: "Verano", image: "https://cdn.discordapp.com/attachments/1567006532531658794/1578094667927654541/images_73.jpg?ex=6b12f2b0&is=6b11a130&hm=c7c46774f89467e7a613e42d1ebcbcdeccc678e0778aa9275e6a05ee51f5d5eb&" },
    autumn: { name: "Otoño", image: "https://cdn.discordapp.com/attachments/1567006532531658794/1578094672125894797/images_74.jpg?ex=6b12f2b1&is=6b11a131&hm=3f17289bc0478ff395763080c5470757aeafd8005f62e47af5d91bca6c84199e&" },
    winter: { name: "Invierno", image: "https://cdn.discordapp.com/attachments/1567006532531658794/1578094685975482499/images_71.jpg?ex=6b12f2b4&is=6b11a134&hm=02bf46eba4644b8107ddd25a1a2ab364c01933d081914f83e9f5a96c261bb7da&" }
  };

  const month = Number(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "numeric"
  }).format(new Date()));

  const key = month === 12 || month <= 2 ? "winter"
    : month <= 5 ? "spring"
    : month <= 8 ? "summer"
    : "autumn";

  const selected = seasons[key];
  const root = document.documentElement;
  const applySeason = () => {
    root.dataset.season = key;
    root.dataset.seasonName = selected.name;
    if(root.dataset.background!=="special" && root.dataset.background!=="solid") root.style.setProperty("--molly-season-image", 'url("' + selected.image + '")');
    if (document.body) {
      document.body.dataset.season = key;
      if(root.dataset.background!=="special" && root.dataset.background!=="solid") document.body.style.setProperty("--molly-season-image", 'url("' + selected.image + '")');
    }
  };

  applySeason();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applySeason, { once: true });
  }

  // Hidden route: unlocks personalization only; there is no embedded game.
  const riddleKey = "molly_web_secret_route_v4";
  const defaults = { stage: 0, serversAt: 0, infoStep: 0, nachi: 0, ellie: 0, unlocked: false };
  const readRiddle = () => { try { return { ...defaults, ...JSON.parse(localStorage.getItem(riddleKey) || "{}") }; } catch { return { ...defaults }; } };
  const saveRiddle = value => { try { localStorage.setItem(riddleKey, JSON.stringify(value)); } catch {} };
  const riddle = readRiddle();
  const path = location.pathname.replace(/\/$/, "") || "/";
  const homeLink = event => event.target.closest('a[href="/"], .molly-global-brand');
  const notifyFound = () => {
    let note = document.getElementById("molly-secret-found");
    if (!note) {
      note = document.createElement("div");
      note.id = "molly-secret-found";
      note.setAttribute("role", "status");
      note.setAttribute("aria-live", "polite");
      note.textContent = "¡Has encontrado algo! Dirígete hacia abajo.";
      Object.assign(note.style, { position:"fixed", left:"50%", bottom:"22px", transform:"translateX(-50%)", zIndex:"10020", width:"min(92vw,520px)", padding:"15px 20px", border:"1px solid #ff9ed288", borderRadius:"16px", background:"linear-gradient(110deg,#351b43f5,#21152ff5)", color:"#fff5ff", fontWeight:"850", textAlign:"center", boxShadow:"0 12px 38px #0009" });
      document.body.append(note);
    }
    note.hidden = false;
    clearTimeout(note._hideTimer);
    note._hideTimer = setTimeout(() => { note.hidden = true; }, 4200);
    const rewardSection = document.getElementById("molly-secret-customization");
    if (rewardSection) rewardSection.hidden = false;
  };
  const claimReward = async () => {
    try {
      localStorage.setItem("molly_secret_reward_pending", "1");
      const me = await fetch("/api/auth/me", { credentials:"same-origin", cache:"no-store" }).then(response => response.json());
      if (!me.authenticated || !me.csrfToken) return;
      const result = await fetch("/api/preferences/claim-secret-reward", {
        method:"POST", credentials:"same-origin",
        headers:{ "Content-Type":"application/json", "x-csrf-token":me.csrfToken },
        body:JSON.stringify({ source:"riddle" })
      });
      if (!result.ok) return;
      localStorage.removeItem("molly_secret_reward_pending");
    } catch {}
  };
  const unlockCustomization = () => {
    const current = readRiddle();
    if (current.unlocked) { notifyFound(); return; }
    current.unlocked = true;
    current.stage = 5;
    saveRiddle(current);
    notifyFound();
    claimReward();
  };
  if (riddle.unlocked || riddle.stage >= 5) {
    const rewardSection = document.getElementById("molly-secret-customization");
    if (rewardSection) rewardSection.hidden = false;
  } else if (path === "/" && riddle.stage === 0) {
    let reachedBottom = false;
    addEventListener("scroll", () => {
      if (scrollY + innerHeight >= document.documentElement.scrollHeight - 35) reachedBottom = true;
    }, { passive:true });
    document.addEventListener("click", event => {
      if (!reachedBottom || !event.target.closest('a[href="#inicio"]')) return;
      const current = readRiddle();
      if (current.stage === 0) { current.stage = 1; saveRiddle(current); }
    }, true);
  } else if (path === "/servers" && riddle.stage === 1) {
    if (!riddle.serversAt) { riddle.serversAt = Date.now(); saveRiddle(riddle); }
    document.addEventListener("click", event => {
      if (!homeLink(event)) return;
      const current = readRiddle();
      if (current.stage !== 1 || !current.serversAt) return;
      if (Date.now() - current.serversAt >= 5000) {
        current.stage = 2;
        current.infoStep = 0;
        saveRiddle(current);
      }
    }, true);
  } else if (path === "/info" && riddle.stage === 2) {
    const order = ["embeds", "economia", "novedades"];
    const visit = () => {
      const section = location.hash.replace(/^#/, "").toLowerCase();
      const current = readRiddle();
      if (current.stage !== 2 || !order[current.infoStep]) return;
      if (section === order[current.infoStep]) {
        current.infoStep += 1;
        if (current.infoStep >= order.length) current.stage = 3;
        saveRiddle(current);
      }
    };
    visit();
    addEventListener("hashchange", visit);
    document.addEventListener("click", event => {
      const link = event.target.closest('a[href^="#"]');
      if (!link) return;
      setTimeout(visit, 0);
    }, true);
    document.addEventListener("click", event => {
      if (!homeLink(event)) return;
      const current = readRiddle();
      if (current.stage === 3) { current.stage = 4; saveRiddle(current); }
    }, true);
  } else if (path === "/" && riddle.stage === 4) {
    const bindDevelopers = () => {
      const team = document.getElementById("developers");
      if (!team) return;
      [...team.querySelectorAll(".dev")].forEach((card, index) => {
        if (card.dataset.secretBound) return;
        const name = card.querySelector(".dev-name")?.textContent?.toLowerCase() || "";
        const who = name.includes("nachi") ? "nachi" : name.includes("ellie") ? "ellie" : index === 0 ? "nachi" : index === 1 ? "ellie" : "";
        if (!who) return;
        card.dataset.secretBound = "1";
        card.style.cursor = "pointer";
        card.addEventListener("click", () => {
          const current = readRiddle();
          if (current.stage !== 4) return;
          current[who] = Math.min((current[who] || 0) + 1, who === "nachi" ? 6 : 7);
          saveRiddle(current);
          if (current.nachi >= 6 && current.ellie >= 7) unlockCustomization();
        });
      });
    };
    const team = document.getElementById("developers");
    if (team) {
      new MutationObserver(bindDevelopers).observe(team, { childList:true, subtree:true });
      bindDevelopers();
    }
  }

})();
