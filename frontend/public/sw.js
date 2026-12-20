// The offline page ships inside the worker. No account data enters Cache Storage.
const offlinePage = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#050b14">
<title>OmniNexus • Offline</title>
<style>
  * { box-sizing: border-box }
  body { margin: 0; display: grid; min-height: 100vh; min-height: 100dvh; place-items: center;
    background: radial-gradient(ellipse at 45% 0%, #0d2b40, #050b14 70%);
    color: #f8fafc; font: 16px/1.6 system-ui, sans-serif }
  main { width: min(100%, 26rem); padding: 1.5rem }
  strong { color: #67e8f9; font-size: .85rem; letter-spacing: .15em }
  h1 { margin: 1rem 0; line-height: 1.15; letter-spacing: -.04em }
  p { color: #bdcee0 }
  a { display: inline-block; margin-top: 1rem; padding: .8rem 1.5rem; background: #22d3ee;
    color: #03111c; font-weight: 700; border-radius: .8rem; text-decoration: none }
</style>
</head>
<body><main>
  <strong>OMNINEXUS</strong>
  <h1>Connection lost</h1>
  <p>Check your internet connection and try again to reopen your workspace.</p>
  <a href="">Try again</a>
</main></body>
</html>`;

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || /^\/api(?:\/|$)/.test(url.pathname)) return;

  // Preserve HTTP errors and redirects. Only network failure triggers the fallback.
  event.respondWith(fetch(request).catch(() => new Response(offlinePage, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  })));
});
