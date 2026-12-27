// Caduceus's de-identifier, src/caduceus/deid/safe_harbor.py in its repository, ported to run in the page. What the chart
// knows of the patient goes however it is written, then whatever has the shape of an identifier, and each becomes a
// numbered placeholder. tools/caduceus/deid.py runs the original and this one over the same texts and compares them.

/* ---------- Text as the patterns read it ---------- */

// What looks alike is read as the plain one: dashes, quotes, dots, the few Latin letters Unicode does not take apart, and
// the Cyrillic and Greek ones that pass for Latin.
const ALIKE = new Map([
  ...[..."‐‑‒–—―−"].map((c) => [c, "-"]),
  ...[..."‘’ʼ′`´"].map((c) => [c, "'"]),
  ...[..."·•∙"].map((c) => [c, "."]),
  ...[..."øØłŁđĐðÐıßæÆœŒ"].map((c, i) => [c, "oOlLdDdDisaAoO"[i]]),
  ...[..."АВЕІЈКМНОРСТУХаеіјорсухѕΑΒΕΖΗΙΚΜΝΟΡΤΥΧο"].map((c, i) => [c, "ABEIJKMHOPCTYXaeijopcyxsABEZHIKMNOPTYXo"[i]]),
]);

/** Accents joined to their letters, and nothing without a width between two of them. */
export const clean = (text) => text.normalize("NFC").replace(/\p{Cf}/gu, "");

/** The same characters without their accents, one for one: a place in one is the same place in the other. */
const plain = (chars) =>
  chars.map((c) => {
    const [first] = (ALIKE.get(c) ?? c).normalize("NFKD");
    return first.length === 1 ? first : "\ufffd";
  }).join("");

const wordsOf = (text) => plain([...text]).match(/[\p{L}\p{N}]+/gu) ?? [];
const digitsOf = (text) => text.replace(/\D/g, "");

/* ---------- What has the shape of an identifier ---------- */

const months = "January February March April May June July August September October November December Jan Feb Mar Apr Jun Jul Aug Sept Sep Oct Nov Dec".split(" ");
// In small letters, "may" and "march" are verbs.
const MONTH = `(?:${[...months, ...months.map((m) => m.toUpperCase()), ...months.filter((m) => !["May", "March", "Mar"].includes(m)).map((m) => m.toLowerCase())].join("|")})`;
const YEAR = "(?:\\d{4}|'?\\d{2})";
const STATE = "(?:A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY]|New Mexico|Texas|Arizona|Colorado)";
const UNIT = "(?:,?\\s+(?:(?:Apt|Apartment|Suite|Ste|Unit)\\b\\.?\\s*|#\\s*)[A-Za-z0-9-]+)?";

// In order: where two overlap, the earlier wins. Only the group `it` goes, where a pattern has one; it always ends it.
const PATTERNS = [
  ["EMAIL", String.raw`\b[\w.+-]+@[\w-]+\.[\w.-]*\w`],
  ["URL", String.raw`\b(?:https?:\/\/|www\.)\S*[\w\/\]]`, "i"],
  ["URL", String.raw`\b(?:[a-z0-9-]+\.)+(?:com|org|net|edu|gov|info|health|example)\b(?::\d+)?(?:\/(?:\S*[\w\/\]])?)?`, "i"],
  ["IP", String.raw`\b(?:\d{1,3}\.){3}\d{1,3}\b`],
  ["SSN", String.raw`\b\d{3}[-. ]\d{2}[-. ]\d{4}\b`],
  ["PHONE", String.raw`(?<![\w.])(?:\+?1[\s.\/-]{0,2})?(?:\(\d{3}\)|\d{3})[\s.\/-]{0,3}\d{3}[\s.\/-]{0,3}\d{4}\b`],
  ["PHONE", String.raw`\b[2-9]\d{2}-\d{4}\b(?!\s*(?:mg|mcg|g|ml|units?|iu|steps|k?cal|calories|feet|ft|m|meters)\b)`, "i"],
  ["RECORD_NUMBER", String.raw`\b(?:MRN|MBI|SSN|medical record|member|account|acct|policy|subscriber|beneficiary|license|serial|chart|claim|group|authorization|auth)\b[\s:#=.]*(?:(?:number|num|no|ID|is|was)\b[\s:#=.]*){0,3}(?<it>(?!\d+-[A-Z]{3,}\b)(?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{3,})\b`, "i"],
  ["RECORD_NUMBER", String.raw`\b\d[A-Z][A-Z0-9]\d-?[A-Z][A-Z0-9]\d-?[A-Z]{2}\d{2}\b`],
  ["RECORD_NUMBER", String.raw`\b(?!(?:CPT|HCPCS|ICD|LCD|NCD|NDC|DRG)-?\d)[A-Z]{2,5}-?\d{5,}\b`],
  // Before the others, or 14-Nov-53 would be read as the 53rd of November and keep its 14.
  ["DATE", String.raw`\b\d{1,2}(?:st|nd|rd|th)?[\s.-]*(?:of\s+)?${MONTH}[\s.,-]*'?\d{2}(?!\w|,?\s*\d{4}\b)`],
  ["DATE", String.raw`\b${MONTH}\.?[\s-]+\d{1,2}(?:st|nd|rd|th)?(?:(?:,\s*|\s+|-)${YEAR})?(?!\w)`],
  ["DATE", String.raw`\b\d{1,2}(?:st|nd|rd|th)?[\s-]*(?:of\s+)?${MONTH}(?![A-Za-z])\.?(?:[\s,-]*${YEAR}(?!\w))?`],
  ["DATE", String.raw`\b${MONTH}\.?,?(?:\s+(?:of\s+)?|-)(?:\d{4}|'\d{2})(?!\w)`],
  ["DATE", String.raw`\b(?:January|February|April|June|July|August|September|October|November|December)\b`],
  ["DATE", String.raw`\b(?:in|since|until|last|by|early|late|mid)[\s-]+(?<it>March|May)\b`],
  ["DATE", String.raw`\b\d{4}([-\/.])\d{2}\1\d{2}(?:T[\d:.]+(?:Z|[+-]\d{2}:\d{2})?)?(?!\w)`],
  ["DATE", String.raw`\b\d{1,2}([-\/.])\d{1,2}\1(?:\d{4}|\d{2})\b`],
  ["DATE", String.raw`\b\d{1,2}\s?\/\s?\d{1,2}\s?\/\s?(?:\d{4}|\d{2})\b`],
  ["DATE", String.raw`\b\d{1,2}\/\d{4}\b`],
  ["DATE", String.raw`\b(?:born|DOB|birth ?date|date of birth)\b[\s:]*(?<it>\d{6})\b`, "i"],
  ["DATE", String.raw`\b(?:on|since|dated|born|DOB)\s+(?<it>(?:0?[1-9]|1[0-2])\/(?:0?[1-9]|[12]\d|3[01]))\b(?!\/)`, "i"],
  ["RECORD_NUMBER", String.raw`\b\d{7,}\b`],
  ["RECORD_NUMBER", String.raw`\b(?=[A-Z]*\d)(?=\d*[A-Z])[A-Z0-9]{10,}\b`],
  ["ADDRESS", String.raw`\b\d{1,6}\s+(?:[A-Z][a-z]+\s){1,3}(?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Way|Boulevard|Blvd|Court|Ct|Place|Pl|Trail|Trl|Circle|Cir)\b\.?${UNIT}`],
  ["ADDRESS", String.raw`\b\d{1,6}\s+(?:Avenida|Calle|Callejon|Camino|Caminito|Paseo|Placita|Plaza|Via|Vista)(?:\s+(?:de|del|el|la|las|los|[A-Z][a-z]+)\b)+${UNIT}`],
  ["ADDRESS", String.raw`\bP\.?\s?O\.?\s?Box\s+\d+\b`, "i"],
  ["ZIP", String.raw`\b${STATE}\s+\d{5}(?:-\d{4})?\b`],
  ["AGE_OVER_89", String.raw`\b(?:9\d|1[0-2]\d)[\s-]*(?:(?:years?|yrs?)\b\.?[\s-]*(?:old|of\s+age)\b|y(?:\.?\s?\/?\s?o)?\b\.?)`, "i"],
  ["AGE_OVER_89", String.raw`\b(?:ninety(?:[\s-]+(?:one|two|three|four|five|six|seven|eight|nine))?|(?:a|one)\s+hundred(?:(?:\s+and)?\s+\w+)?)[\s-]+years?[\s-]+(?:old|of\s+age)\b`, "i"],
  ["AGE_OVER_89", String.raw`\bage[ds]?\b:?\s*(?<it>9\d|1[0-2]\d)\b`, "i"],
].map(([kind, shape, flags = ""]) => [kind, new RegExp(shape, `g${flags}`)]);

/* ---------- What the chart knows, however it is written ---------- */

const [START, END] = ["(?<![\\p{L}\\p{N}])", "(?![\\p{L}\\p{N}])"];
const [START_NAME, END_NAME] = ["(?<!\\p{L})", "(?!\\p{L})"]; // a digit may touch a name: romero54
const [WORD_GAP, DIGIT_GAP] = ["(?:\\s+|,\\s*|[_.\\/'\\-])?", "[\\s()._\\/\\-]{0,3}"];
const TITLE = "(?:(?<=\\bMr\\s)|(?<=\\bMs\\s)|(?<=\\bMrs\\s)|(?<=\\bMr\\.\\s)|(?<=\\bMs\\.\\s)|(?<=\\bMrs\\.\\s))";
const STREETS = Object.entries({ Street: "St", Avenue: "Ave", Road: "Rd", Lane: "Ln", Drive: "Dr", Boulevard: "Blvd", Court: "Ct", Place: "Pl", Trail: "Trl", Circle: "Cir" });
const PARTICLES = new Set(["De", "Del", "Di", "Du", "El", "La", "Le", "St", "Jr", "Sr", "II", "IV"]);
const ORDINARY = new Set("Am An As At Be By Do Go He If In Is It Me My No Of On Or So To Up Us We".split(" "));

/** What a person may be called by: every part of two letters or more, but not an initial, a "de la" or a "Jr". */
const nameParts = (name) =>
  name.split(/[\s-]+/).filter((part) => {
    const letters = wordsOf(part).join("");
    return letters.length > 2 || (letters.length === 2 && /^\p{Lu}/u.test(letters) && !PARTICLES.has(letters));
  });

/** Everything in the chart that would say who this is, longest first, so a whole name goes before its parts. */
function knownValues({ names = [], born, address = [], city, zip, phones = [], emails = [], records = [] }) {
  const values = names.flatMap((name) => [name, ...nameParts(name)].map((part) => ["NAME", part]));
  if (born) {
    const [year, month, day] = born.split("-");
    const [m, d] = [Number(month), Number(day)];
    values.push(...[born, `${months[m - 1]} ${d}, ${year}`, `${m}/${d}/${year}`, `${month}/${day}/${year}`].map((date) => ["DATE", date]));
  }
  values.push(...address.map((line) => ["ADDRESS", line]), ["CITY", city], ["ZIP", zip]);
  values.push(...phones.map((n) => ["PHONE", n]), ...emails.map((e) => ["EMAIL", e]), ...records.map((n) => ["RECORD_NUMBER", n]));
  const once = new Map(values.filter(([, value]) => value).map((pair) => [pair.join("|"), pair]));
  return [...once.values()].sort((a, b) => [...b[1]].length - [...a[1]].length);
}

/** A name charted as "?" is nobody's, and neither is the telephone number "none". */
const saysSomething = (kind, value) => (["PHONE", "RECORD_NUMBER", "ZIP"].includes(kind) ? /\d/ : /[\p{L}\p{N}]/u).test(plain([...value]));

/** The ways a person writes a value the chart knows, as patterns over plain text: the fullest first. */
function patternsFor(kind, value) {
  if (!saysSomething(kind, value)) return [];
  const words = wordsOf(value);
  const whole = words.join("");
  const digits = digitsOf(value);
  const [start, end] = kind === "NAME" || kind === "CITY" ? [START_NAME, END_NAME] : [START, END];
  if (kind === "NAME" && whole.length === 2) {
    // Ng and Li are names, "ng" and "li" are not; Do and No are both.
    return [new RegExp(`${ORDINARY.has(whole) ? TITLE : start}(?:${whole}|${whole.toUpperCase()})${end}`, "gu")];
  }
  let ways;
  if (kind === "NAME" && words.length === 1) ways = [whole, [...whole].join("[\\s.\\-]")]; // and spelled out
  else if (kind === "NAME") ways = [words.join(WORD_GAP), words[0][0] + words.at(-1)]; // and as a user name: gromero
  else if (kind === "PHONE" && digits.length >= 10) ways = [`(?:\\+?1[\\s.\\/\\-]{0,2})?\\(?${[...digits.slice(-10)].join(DIGIT_GAP)}`, [...digits.slice(-7)].join(DIGIT_GAP)];
  else if (kind === "PHONE" || kind === "RECORD_NUMBER") ways = [[...whole].join(DIGIT_GAP), ...(digits.length >= 6 && digits.length < whole.length && whole.length < 15 ? [digits] : [])];
  else if (kind === "ADDRESS" && words.length > 1 && /^\d+$/.test(words[0])) {
    // The number and the street as far as it is written out, and the street without its number.
    const named = words.map((word) => {
      const street = STREETS.find((names) => names.includes(word));
      return street ? `(?:${street.join("|")})` : word;
    });
    const rest = named.slice(2);
    ways = [`${named[0]}${WORD_GAP}${named[1]}${rest.map((word) => `(?:${WORD_GAP}${word}`).join("")}${")?".repeat(rest.length)}`, ...(rest.length ? [named.slice(1, 3).join(WORD_GAP)] : [])];
  } else if (kind === "ZIP") ways = [`${whole}(?:-\\d{4})?`];
  else if (kind === "CITY" || kind === "ADDRESS") ways = [words.join(WORD_GAP)];
  else ways = [plain([...value]).replace(/[$()*+.?[\\\]^{|}/]/g, "\\$&")];
  return ways.filter(Boolean).map((way) => new RegExp(start + way + end, "giu"));
}

/** Muñoz and MUNOZ get one placeholder, and so do (505) 555-0182 and 505.555.0182. */
const same = (value) => plain([...value]).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

/**
 * What the chart knows and the text still says. This looks in another way than the patterns do, so that one mistake does
 * not get past both: the text is taken apart into words, and into all of its digits in a row.
 */
function leftOver(text, known) {
  const rest = plain([...text.replace(/\[[A-Z_]+_\d+\]/g, " ")]);
  const runs = (string) => string.match(/\p{L}+|\p{N}+/gu) ?? [];
  const words = runs(rest);
  const said = ` ${words.join(" ")} `.toLowerCase();
  const digits = digitsOf(rest);
  return known.some(([kind, value]) => {
    if (!saysSomething(kind, value)) return false;
    const its = runs(plain([...value]));
    const whole = its.join("");
    const number = digitsOf(value);
    if (kind === "NAME" && whole.length === 2) return !ORDINARY.has(whole) && (words.includes(whole) || words.includes(whole.toUpperCase()));
    if (said.includes(` ${its.join(" ")} `.toLowerCase())) return true;
    return ["PHONE", "RECORD_NUMBER"].includes(kind) && number.length >= 7 && whole.length - number.length <= 5 && digits.includes(number.slice(-10));
  });
}

/**
 * The text as it may leave, in pieces: what stays as it was, and each placeholder with where in the text it came from.
 * `refused` says that something the chart knows is still in it. Such a text is never stamped, and only a stamped one is
 * ever sent.
 */
export function deidentify(text, patient) {
  const counts = {};
  const tokens = new Map();
  const source = [...clean(text)];
  // A character is one of the text's own, or stands for a stretch of it.
  let now = source.map((char, i) => ({ char, from: i, to: i + 1 }));

  const tokenFor = (kind, value) => {
    const key = same(value);
    if (!tokens.has(key)) tokens.set(key, `[${kind}_${(counts[kind] = (counts[kind] ?? 0) + 1)}]`);
    return tokens.get(key);
  };

  function replace(kind, pattern) {
    const next = [];
    let last = 0;
    for (const match of plain(now.map((c) => c.char)).matchAll(pattern)) {
      const end = match.index + match[0].length;
      const start = match.groups?.it ? end - match.groups.it.length : match.index;
      const taken = now.slice(start, end);
      const token = kind === "AGE_OVER_89" ? "90 or older" : tokenFor(kind, taken.map((c) => c.char).join(""));
      const mark = { kind, token, from: taken[0].from, to: taken.at(-1).to };
      next.push(...now.slice(last, start), ...[...token].map((char) => ({ char, from: mark.from, to: mark.to, mark })));
      last = end;
    }
    if (last) now = [...next, ...now.slice(last)];
  }

  const known = knownValues(patient);
  const ways = known.map(([kind, value]) => [kind, patternsFor(kind, value)]);
  // Every value in full, and only then what is written of it in part.
  for (const [kind, [full]] of ways) if (full) replace(kind, full);
  for (const [kind, [, ...parts]] of ways) for (const part of parts) replace(kind, part);
  for (const [kind, pattern] of PATTERNS) replace(kind, pattern);
  const year = Number(patient.born?.slice(0, 4));
  if (year <= new Date().getFullYear() - 90) replace("DATE", new RegExp(`\\b${year}\\b`, "g")); // it says an age over 89 too

  const pieces = [];
  for (const { char, mark } of now) {
    if (pieces.length && pieces.at(-1).mark === mark) pieces.at(-1).text += char;
    else pieces.push({ text: char, mark });
  }
  const out = now.map((c) => c.char).join("");
  return { source, text: out, pieces, marks: pieces.flatMap(({ mark }) => mark ?? []), refused: leftOver(out, known) };
}
