import { escapeHtml } from './escape-html.js';

export function errorPage(message: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Event Registration</title>
<style>body { font-family: system-ui, sans-serif; display: grid; place-items: center; min-height: 100vh; margin: 0; }</style>
</head>
<body>
<main>
  <h1>${escapeHtml(message)}</h1>
  <p><a href="/admin">Back to the dashboard</a></p>
</main>
</body>
</html>`;
}
