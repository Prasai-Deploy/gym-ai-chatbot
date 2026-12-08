import { createServer, request } from 'node:http';

const routes = [
  { prefix: '/auth/v1', port: 5292 },
  { prefix: '/rest/v1', port: 5293 },
];

const gateway = createServer((incoming, outgoing) => {
  const url = new URL(incoming.url, 'http://127.0.0.1:5290');
  const route = routes.find(({ prefix }) => url.pathname === prefix || url.pathname.startsWith(prefix + '/'));
  const upstream = request({
    hostname: '127.0.0.1', port: route?.port ?? 5291, method: incoming.method,
    path: (route ? url.pathname.slice(route.prefix.length) || '/' : url.pathname) + url.search,
    headers: { ...incoming.headers, host: '127.0.0.1:5290' },
  }, response => {
    outgoing.writeHead(response.statusCode ?? 502, response.headers);
    response.pipe(outgoing);
  });
  upstream.on('error', () => {
    if (outgoing.headersSent) outgoing.destroy();
    else outgoing.writeHead(502).end('Local demo service unavailable');
  });
  incoming.pipe(upstream);
});

gateway.listen(5290, '127.0.0.1', () => console.log('STRIVA owner demo gateway ready on port 5290'));
