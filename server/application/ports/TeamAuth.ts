export interface TeamSessions {
  sign(id: string, lifetimeSeconds: number): string;
  verify(cookie: unknown): string | null;
}

export interface TeamIdentityProvider {
  loginUrl(origin: string, returnTo: string): string;
  readAssertion(params: URLSearchParams, returnTo: string): TeamIdentityAssertion | null;
}

export interface TeamIdentityAssertion {
  account: string;
  verify(): Promise<boolean>;
}
