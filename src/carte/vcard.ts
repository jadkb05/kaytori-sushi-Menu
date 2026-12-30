/** Fiche contact (.vcf) du restaurant : vCard 3.0, le format lu par iOS et Android. Données : SITE. */
import { SITE } from "../config/site";

const escape = (s: string) => s.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\n/g, "\\n");

/** Lignes de 75 octets au plus (RFC 2426), sans couper un caractère UTF-8. */
function fold(line: string): string {
  const out: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const n = new TextEncoder().encode(char).length;
    if (size + n > 75) {
      out.push(current);
      current = " ";
      size = 1;
    }
    current += char;
    size += n;
  }
  return [...out, current].join("\r\n");
}

/** `photo` : logo JPEG en base64. */
export function buildVcard(photo: string): string {
  const name = `${SITE.nameAccent} Sushi`;
  const street = SITE.address.replace(new RegExp(`, ${SITE.city}$`), "");
  return [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "N:;;;;",
    `FN:${escape(name)}`,
    `ORG:${escape(name)}`,
    "X-ABShowAs:COMPANY",
    `TEL;TYPE=WORK,VOICE,PREF:+${SITE.phoneFixeE164}`,
    `TEL;TYPE=CELL,VOICE:+${SITE.callE164}`,
    `item1.TEL:+${SITE.whatsappE164}`,
    "item1.X-ABLabel:WhatsApp",
    `ADR;TYPE=WORK:;;${escape(street)};${escape(SITE.city)};;;Maroc`,
    "URL:https://www.kaytori.com/",
    `item2.URL:${SITE.instagram}`,
    "item2.X-ABLabel:Instagram",
    `PHOTO;ENCODING=b;TYPE=JPEG:${photo}`,
    "END:VCARD",
  ].map(fold).join("\r\n") + "\r\n";
}
