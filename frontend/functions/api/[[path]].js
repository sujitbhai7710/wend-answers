/**
 * Cloudflare Pages Functions - API Proxy
 * Routes API calls through service binding to the Worker
 * This avoids double API calls since the Worker is bound directly to Pages
 */

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  // Build the target path (everything after /api/)
  const apiPath = url.pathname.replace(/^\/api/, '') + url.search;

  // If we have a service binding to the Worker, use it directly
  if (env.API_WORKER) {
    const workerUrl = new URL(apiPath, 'https://wend-answers-api.wendapi.workers.dev');
    const workerRequest = new Request(workerUrl.toString(), {
      method: request.method,
      headers: request.headers,
      body: request.body,
    });

    try {
      const response = await env.API_WORKER.fetch(workerRequest);
      // Add CORS headers to the response
      const newHeaders = new Headers(response.headers);
      newHeaders.set('Access-Control-Allow-Origin', '*');
      newHeaders.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      newHeaders.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');

      return new Response(response.body, {
        status: response.status,
        headers: newHeaders,
      });
    } catch (error) {
      return new Response(JSON.stringify({ error: 'Worker binding failed: ' + error.message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }
  }

  // Fallback: proxy to the public Worker URL
  const workerPublicUrl = 'https://wend-answers-api.wendapi.workers.dev';
  const targetUrl = workerPublicUrl + '/api' + apiPath;

  try {
    const proxyResponse = await fetch(targetUrl, {
      method: request.method,
      headers: {
        'Content-Type': request.headers.get('Content-Type') || 'application/json',
        ...(request.headers.get('Authorization') && {
          'Authorization': request.headers.get('Authorization'),
        }),
      },
      body: request.method !== 'GET' && request.method !== 'HEAD' ? request.body : undefined,
    });

    const responseBody = await proxyResponse.text();
    return new Response(responseBody, {
      status: proxyResponse.status,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: 'API proxy failed: ' + error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }
}
