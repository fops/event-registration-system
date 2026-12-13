import { escapeHtml } from '../../../shared/middleware/escape-html.js';
import type { LoginPageOptions } from '../auth.types.js';

const STYLES = `
  body { font-family: system-ui, sans-serif; background: #f4f6f8; display: grid; place-items: center; min-height: 100vh; margin: 0; }
  main { background: #fff; padding: 2rem; border-radius: 8px; width: min(22rem, 90vw); box-shadow: 0 2px 12px #0002; }
  label { display: block; margin-top: 1rem; font-size: .9rem; }
  input { width: 100%; box-sizing: border-box; padding: .6rem; margin-top: .3rem; border: 1px solid #c0cad4; border-radius: 4px; }
  button, .provider { margin-top: 1.5rem; width: 100%; box-sizing: border-box; padding: .7rem; border: 0; border-radius: 4px; }
  button { background: #3040d0; color: #fff; }
  .provider { display: block; text-align: center; background: #24292f; color: #fff; text-decoration: none; }
  p[role=alert] { color: #b00020; }
  .hint { color: #5b6673; font-size: .85rem; text-align: center; }
`;

export function loginPage(options: LoginPageOptions): string {
  const alert = options.error ? `<p role="alert">${escapeHtml(options.error)}</p>` : '';

  const github = options.githubPath
    ? `<a class="provider" href="${escapeHtml(options.githubPath)}">Sign in with GitHub</a>
  <p class="hint">Works for invited accounts: an administrator adds your GitHub email under Users.</p>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign in - Event Registration</title>
<style>${STYLES}</style>
</head>
<body>
<main>
  <h1>Event Registration</h1>
  ${alert}
  <form method="post" action="${escapeHtml(options.action)}">
    <input type="hidden" name="_csrf" value="${escapeHtml(options.csrfToken)}">
    <label>Email <input type="email" name="email" autocomplete="username" required></label>
    <label>Password <input type="password" name="password" autocomplete="current-password" required></label>
    <button type="submit">Sign in</button>
  </form>
  ${github}
</main>
</body>
</html>`;
}
