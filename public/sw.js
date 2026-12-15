self.addEventListener("fetch", event=>{
if(event.request.mode==="navigate"&&new URL(event.request.url).pathname==="/")
event.respondWith(fetch(event.request).catch(()=>new Response('<meta name="viewport" content="width=device-width"><title>Nupix offline</title><body style="background:#08151c;color:white;font:20px system-ui;padding:10%"><h1>Nupix</h1><p>Offline. Reconnect to load your matches.</p><button onclick="location.reload()">Try again</button>',{headers:{"Content-Type":"text/html"}})))
})
