// Nova-3 multilingual's supported hint codes. Do not pass arbitrary Telegram
// locale tags to Deepgram, which rejects an unsupported hint for the whole file.
const languages = new Set(
  "af ar be bn bs bg ca cs da de el en es et fa fi fr gl gu he hi hr hu id it ja kn ko lt lv mk mr ms nl no pl pt ro ru sk sl sr sv sw ta te th tl tr uk vi xh zh zu".split(
    " ",
  ),
);

export function deepgramLanguageHint(locale?: string) {
  const tag = locale?.trim().toLowerCase();
  if (!tag || !/^[a-z]{2}(?:-[a-z0-9]{2,8})*$/u.test(tag)) return;
  if (tag === "zh-hk") return "zh-HK";
  const base = tag.split("-")[0];
  return base && languages.has(base) ? base : undefined;
}
