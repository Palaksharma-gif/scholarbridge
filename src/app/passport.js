// The Privacy Passport: encrypted with AES-GCM (key from a passphrase via PBKDF2), kept in IndexedDB.
const DB = "scholarbridge", STORE = "passport";
const open = () => new Promise((resolve, reject) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
async function tx(mode, run) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = run(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); resolve(req.result); };
    t.onerror = () => { db.close(); reject(t.error); };
  });
}
async function deriveKey(passphrase, salt) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" }, base,
    { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function savePassport(profile, passphrase) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await deriveKey(passphrase, salt),
    new TextEncoder().encode(JSON.stringify(profile)));
  await tx("readwrite", (s) => s.put({ salt, iv, data }, "me"));
}
export async function unlockPassport(passphrase) {
  const rec = await tx("readonly", (s) => s.get("me"));
  if (!rec) return null;
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: rec.iv }, await deriveKey(passphrase, rec.salt), rec.data);
  return JSON.parse(new TextDecoder().decode(plain));
}
export const hasPassport = async () => Boolean(await tx("readonly", (s) => s.get("me")));
export const deletePassport = () => tx("readwrite", (s) => s.delete("me"));
