// Service worker: membuat DuitKu tetap terbuka tanpa internet.
//
// - Halaman selalu diambil dari jaringan dulu. Salinannya hanya dipakai kalau
//   jaringan gagal atau terlalu lama menjawab.
// - Halaman akun berisi data keuangan, jadi disimpan terpisah dan dihapus
//   saat pengguna keluar atau akunnya berganti (lihat src/lib/offline.ts).
// - Selain halaman dan aset, semua permintaan (menyimpan data, login, API)
//   lewat begitu saja tanpa disentuh.

const PUBLIC_PAGES = "duitku-public-v1";
const ACCOUNT_PAGES = "duitku-account-v1";
const ASSETS = "duitku-assets-v1";
const CACHES = [PUBLIC_PAGES, ACCOUNT_PAGES, ASSETS];

const OFFLINE_PAGE = "/offline";
const OWNER_KEY = "/__owner";
const SAVED_AT = "x-saved-at";
const ACCOUNT_PATH =
  /^\/(dashboard|transactions|recurring|wallets|categories|allocation|goals|splits|reports)$/;

const SLOW_NETWORK_MS = 8000;
const MAX_ASSETS = 300;

// Naik setiap halaman akun dihapus. Pengambilan yang dimulai sebelumnya tidak
// boleh menyimpan hasilnya lagi sesudah itu.
let accountGeneration = 0;

// set-owner dan save-pages dikerjakan berurutan: halaman akun baru tidak boleh
// disimpan sebelum milik akun sebelumnya selesai dihapus.
let pending = Promise.resolve();

self.addEventListener("install", (event) => {
  event.waitUntil(savePage(OFFLINE_PAGE).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((n) => n.startsWith("duitku-") && !CACHES.includes(n))
            .map((n) => caches.delete(n))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(assetFirstFromCache(request));
  } else if (request.mode === "navigate" && !url.pathname.startsWith("/api/")) {
    event.respondWith(openPage(event, url));
  }
});

self.addEventListener("message", (event) => {
  const { type, pages, maxAge, userId } = event.data ?? {};
  if (type === "save-pages") event.waitUntil(inOrder(() => savePages(pages, maxAge)));
  if (type === "set-owner") event.waitUntil(inOrder(() => setOwner(userId)));
  if (type === "clear-account") {
    event.waitUntil(
      clearAccount().then(() => event.ports[0]?.postMessage("done"))
    );
  }
});

function inOrder(task) {
  pending = pending.then(task).catch(() => {});
  return pending;
}

// ---------- halaman ----------

function cacheNameFor(path) {
  if (ACCOUNT_PATH.test(path)) return ACCOUNT_PAGES;
  if (path === "/" || path === OFFLINE_PAGE || path.startsWith("/guest/")) {
    return PUBLIC_PAGES;
  }
  return null;
}

// Halaman tamu isinya sama untuk semua parameter alamat (datanya dari
// localStorage). Halaman akun dirender server menurut parameternya, jadi
// hanya versi tanpa parameter yang disimpan.
function pageKey(url) {
  const name = cacheNameFor(url.pathname);
  if (!name || (name === ACCOUNT_PAGES && url.search)) return null;
  return url.pathname;
}

async function findPage(path) {
  const cache = await caches.open(cacheNameFor(path));
  return cache.match(path);
}

async function openPage(event, url) {
  const key = pageKey(url);
  const generation = accountGeneration;
  const network = fetch(event.request).then((response) => {
    if (key) {
      event.waitUntil(
        storePage(key, response.clone(), generation).catch(() => {})
      );
    }
    return response;
  });
  event.waitUntil(network.catch(() => {}));

  const saved = key ? await findPage(key) : undefined;
  try {
    return await (saved ? Promise.race([network, slowNetwork()]) : network);
  } catch {
    if (saved) return saved;
    const from = encodeURIComponent(url.pathname + url.search);
    if (url.pathname !== OFFLINE_PAGE && (await findPage(OFFLINE_PAGE))) {
      return Response.redirect(`${OFFLINE_PAGE}?from=${from}`);
    }
    return Response.error();
  }
}

function slowNetwork() {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error("Jaringan lambat")), SLOW_NETWORK_MS);
  });
}

async function savePage(path) {
  const generation = accountGeneration;
  const response = await fetch(path, {
    cache: "no-store",
    credentials: "same-origin",
    headers: { Accept: "text/html" },
  });
  await storePage(path, response, generation);
}

// Satu per satu, supaya tidak berebut jaringan dengan yang sedang dibuka.
// Halaman yang salinannya lebih baru dari maxAge (ms) dilewati.
async function savePages(pages, maxAge) {
  for (const path of pages) {
    if (!cacheNameFor(path)) continue;
    try {
      const saved = await findPage(path);
      const age = Date.now() - Number(saved?.headers.get(SAVED_AT) ?? 0);
      if (age > maxAge) await savePage(path);
    } catch {
      // gagal satu halaman tidak menghentikan yang lain
    }
  }
}

async function storePage(path, response, generation) {
  const isHtml = response.headers.get("content-type")?.includes("text/html");
  // dialihkan berarti bukan halaman yang diminta, mis. sesi habis ke /login
  if (!response.ok || response.redirected || !isHtml) return;

  const html = await response.text();
  // tanpa aset yang lengkap halamannya tidak bisa jalan, jadi asetnya dulu
  await saveAssets(assetUrls(html));

  const name = cacheNameFor(path);
  if (name === ACCOUNT_PAGES && generation !== accountGeneration) return;
  const savedAt = String(Date.now());
  const cache = await caches.open(name);
  await cache.put(
    path,
    // penanda ini memberi tahu halaman bahwa ia dibuka dari salinan
    new Response(html.replace("<html", `<html data-saved-at="${savedAt}"`), {
      headers: {
        "content-type": "text/html; charset=utf-8",
        [SAVED_AT]: savedAt,
      },
    })
  );
  await trimAssets();
}

// ---------- aset ----------

// Next mengirim data halaman dalam beberapa potongan teks, dan potongannya bisa
// jatuh di tengah alamat berkas. Karena itu potongannya disambung dulu.
const DATA_CHUNK = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
const ASSET_URL =
  /\/_next\/static\/[^"'\\\s<>()]+?\.(?:js|css|woff2)(?:\?[^"'\\\s<>()]*)?/g;

function assetUrls(html) {
  let data = "";
  const markup = html.replace(DATA_CHUNK, (_, chunk) => {
    data += chunk;
    return "";
  });
  return [...new Set(`${markup}\n${data}`.match(ASSET_URL) ?? [])];
}

async function assetFirstFromCache(request) {
  const cache = await caches.open(ASSETS);
  const saved = await cache.match(request.url);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request.url, response.clone());
  return response;
}

async function saveAssets(urls) {
  const cache = await caches.open(ASSETS);
  await Promise.all(
    urls.map(async (url) => {
      if (await cache.match(url)) return;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Aset gagal diunduh: ${url}`);
      await cache.put(url, response);
    })
  );
}

// Aset versi lama menumpuk tiap ada pembaruan. Yang tertua dibuang, kecuali
// yang masih dipakai salinan halaman.
async function trimAssets() {
  const cache = await caches.open(ASSETS);
  const requests = await cache.keys();
  const excess = requests.length - MAX_ASSETS;
  if (excess <= 0) return;

  const used = new Set();
  for (const name of [PUBLIC_PAGES, ACCOUNT_PAGES]) {
    const pages = await caches.open(name);
    for (const page of await pages.matchAll()) {
      for (const url of assetUrls(await page.text())) {
        used.add(new URL(url, self.location.origin).href);
      }
    }
  }
  const unused = requests.filter((r) => !used.has(r.url)).slice(0, excess);
  await Promise.all(unused.map((r) => cache.delete(r)));
}

// ---------- akun ----------

async function clearAccount() {
  accountGeneration++;
  await caches.delete(ACCOUNT_PAGES);
}

async function setOwner(userId) {
  const saved = await (await caches.open(ACCOUNT_PAGES)).match(OWNER_KEY);
  if (saved && (await saved.text()) === userId) return;
  await clearAccount();
  const cache = await caches.open(ACCOUNT_PAGES);
  await cache.put(OWNER_KEY, new Response(userId));
}
