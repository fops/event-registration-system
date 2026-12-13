const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

export function loginPage(options: { action: string; csrfToken: string; error?: string }): string {
  const alert = options.error ? `<p role="alert">${escapeHtml(options.error)}</p>` : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign in - Event Registration</title>
<style>
  body { font-family: system-ui, sans-serif; background: #f4f6f8; display: grid; place-items: center; min-height: 100vh; margin: 0; }
  main { background: #fff; padding: 2rem; border-radius: 8px; width: min(22rem, 90vw); box-shadow: 0 2px 12px #0002; }
  label { display: block; margin-top: 1rem; font-size: .9rem; }
  input { width: 100%; box-sizing: border-box; padding: .6rem; margin-top: .3rem; border: 1px solid #c0cad4; border-radius: 4px; }
  button { margin-top: 1.5rem; width: 100%; padding: .7rem; border: 0; border-radius: 4px; background: #3040d0; color: #fff; }
  p[role=alert] { color: #b00020; }
</style>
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
</main>
</body>
</html>`;
}
