export type GithubIdentity = {
  id: string;
  /** The primary address, only when GitHub has verified it. */
  verifiedEmail: string | null;
};

export type GithubClient = {
  authorizationUrl(attempt: { state: string; codeChallenge: string }): string;
  fetchIdentity(code: string, codeVerifier: string): Promise<GithubIdentity>;
};

export type GithubClientOptions = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  fetch?: typeof fetch;
};

export type GithubAttempt = {
  state: string;
  codeVerifier: string;
  startedAt: number;
};
