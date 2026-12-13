import type { z } from 'zod';
import { AppError } from '../../../shared/errors/app-error.js';
import {
  GITHUB_MESSAGES,
  GITHUB_REQUEST_TIMEOUT_MS,
  GITHUB_SCOPE,
  GITHUB_URLS,
  GITHUB_USER_AGENT,
} from './github.constants.js';
import { emailsResponse, tokenResponse, userResponse } from './github.schema.js';
import type { GithubClient, GithubClientOptions, GithubIdentity } from './github.types.js';

function unavailable(cause: unknown): AppError {
  return new AppError('AUTH_PROVIDER_UNAVAILABLE', GITHUB_MESSAGES.unavailable, { cause });
}

export function createGithubClient(options: GithubClientOptions): GithubClient {
  const send = options.fetch ?? fetch;

  /** Fetches JSON and validates it; any surprise from GitHub becomes one clear error. */
  async function request<Schema extends z.ZodType>(
    url: string,
    schema: Schema,
    init: RequestInit,
  ): Promise<z.output<Schema>> {
    try {
      const response = await send(url, {
        ...init,
        signal: AbortSignal.timeout(GITHUB_REQUEST_TIMEOUT_MS),
      });

      if (!response.ok) {
        throw new Error(`GitHub responded with HTTP ${response.status}`);
      }

      return schema.parse(await response.json());
    } catch (error) {
      throw unavailable(error);
    }
  }

  async function exchangeCode(code: string, codeVerifier: string): Promise<string> {
    const body = JSON.stringify({
      client_id: options.clientId,
      client_secret: options.clientSecret,
      code,
      code_verifier: codeVerifier,
      redirect_uri: options.redirectUri,
    });

    const token = await request(GITHUB_URLS.token, tokenResponse, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body,
    });

    return token.access_token;
  }

  return {
    authorizationUrl({ state, codeChallenge }) {
      const url = new URL(GITHUB_URLS.authorize);

      url.search = new URLSearchParams({
        client_id: options.clientId,
        redirect_uri: options.redirectUri,
        scope: GITHUB_SCOPE,
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        allow_signup: 'false',
      }).toString();

      return url.toString();
    },

    async fetchIdentity(code, codeVerifier): Promise<GithubIdentity> {
      // The access token lives only in this call; it is never stored.
      const accessToken = await exchangeCode(code, codeVerifier);
      const headers = {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${accessToken}`,
        'user-agent': GITHUB_USER_AGENT,
      };

      const user = await request(`${GITHUB_URLS.api}/user`, userResponse, { headers });
      const emails = await request(`${GITHUB_URLS.api}/user/emails`, emailsResponse, { headers });
      const primary = emails.find((entry) => entry.primary && entry.verified);

      return { id: String(user.id), verifiedEmail: primary?.email.toLowerCase() ?? null };
    },
  };
}
