declare module 'cloudflare:workers' {
  export const env: {
    AUTH_ENV?: string
    HYPERDRIVE: { connectionString: string }
  }
}
