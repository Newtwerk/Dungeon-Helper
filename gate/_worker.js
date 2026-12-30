// The public address of the server: a Cloudflare Pages project that passes everything to the Worker.
// A workers.dev address would show the name of the Cloudflare account; a pages.dev one doesn't.
export default { fetch: (req, env) => env.SERVER.fetch(req) };
