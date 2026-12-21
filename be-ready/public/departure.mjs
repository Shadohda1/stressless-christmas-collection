import {hasRestrictions} from './planner.mjs'

export function due(appointment, now, acknowledged) {
  if (acknowledged !== false || !Number.isFinite(now) ||
      appointment === null || typeof appointment !== "object") return false;

  const { depart, start } = appointment;
  return Number.isFinite(depart) && Number.isFinite(start) &&
    depart <= start && now >= depart &&
    (now < start || now - start < 300_000);
}

export function suggestions(appointment) {
  const { title, documents } = appointment ?? {};
  const normalize = value => typeof value === "string"
    ? value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
        .replace(/[\s\p{Pd}]+/gu, " ").trim()
    : "";

  const name = normalize(title);
  const listed = (Array.isArray(documents) ? documents : [documents]).map(normalize);
  if (appointment?.noTravel || appointment?.suggestionsOff || appointment?.restricted || hasRestrictions(appointment?.source) ||
      ['title','place','room','instructions','documents','preparation','notes','parking','entrance'].some(k=>hasRestrictions(appointment?.[k]))) return [];
  const job = /\b(?:job|employment|hiring) interview\b|\binterview for (?:a |the )?job\b|^interview$/.test(name);
  const care = /\b(?:doctor|physician|clinic|dentist)\b|\bdental (?:appointment|visit|checkup)\b/.test(name);
  const medical = care || /\bmedical (?:appointment|visit)\b|\bannual physical\b/.test(name);

  const items = [];
  const add = (label, pattern) => {
    if (!listed.some(item => pattern.test(item))) items.push(label);
  };

  add("Phone", /\b(?:smart ?phones?|(?:cell |mobile )?phones?)(?! numbers?\b)\b/);
  add("Keys", /\bkeys\b|\b(?:house|car|home) key\b|^key$/);
  if (job || medical) {
    add("Photo ID", /\b(?:i\.?d(?:s)?|identification|passports?|driver(?:['’]s|s)? licen[cs]es?)\b/);
  }
  if (job) add("Résumé (digital copy if useful)", /\b(?:resumes?|cv|curriculum vitae)\b/);
  if (medical) add("Insurance card (if applicable)", /\binsurance cards?\b/);
  return items;
}
