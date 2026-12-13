export type LoginPageOptions = {
  action: string;
  csrfToken: string;
  error?: string | undefined;
  /** Present only when GitHub sign-in is configured. */
  githubPath?: string | undefined;
};
