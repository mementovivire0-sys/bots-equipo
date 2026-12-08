/** @type {import('next').NextConfig} */
const nextConfig = {
  // No crear AGENTS.md propio de Next.js: las reglas de las IAs están en el AGENTS.md de la raíz del repo.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
