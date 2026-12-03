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
})();