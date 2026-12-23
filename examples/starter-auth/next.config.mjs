/** @type {import('next').NextConfig} */
const nextConfig = {
  logging: { serverFunctions: false },
  transpilePackages: ['@opensaas/stack-ui', '@opensaas/stack-core', '@opensaas/stack-auth'],
}
export default nextConfig
