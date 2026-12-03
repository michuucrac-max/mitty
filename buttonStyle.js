import { ButtonBuilder } from "discord.js";

// Normaliza todos los botones de Molly para que siempre tengan emoji + texto.
// Se aplica de forma global a los botones construidos por cualquier módulo.
const originalSetLabel = ButtonBuilder.prototype.setLabel;
ButtonBuilder.prototype.setLabel = function (label) {
  let value = String(label ?? "").trim();
  const hasSeparateEmoji = Boolean(this.data?.emoji);
  const hasInlineEmoji = /\p{Extended_Pictographic}/u.test(value);
  const hasWords = /[\p{L}\p{N}]/u.test(value);

  if (!hasWords) value = (value ? value + " " : "") + "Abrir";
  if (!hasSeparateEmoji && !hasInlineEmoji) value = "🔹 " + value;

  return originalSetLabel.call(this, value.slice(0, 80));
};
