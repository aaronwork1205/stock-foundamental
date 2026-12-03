export function possibleGuidance(paragraphs) {
  return paragraphs.filter(text=>text.length>=35 && text.length<=1500 &&
    /\b(outlook|guidance|expect(?:s|ed)?|forecast|anticipate(?:s|d)?)\b/i.test(text) &&
    /\b(revenue|sales|margin|tax|expense|income|profit|earnings|cash flow|capital expenditures)\b/i.test(text) &&
    /(?:\d|\$|percent)/i.test(text)).slice(0,30);
}
