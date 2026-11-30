// Old URLs -> new first-person URLs. Next carries the original query string over to the destination, so the backend's
// OAuth callback redirect (/settings?connected=1, ?google_error=...) lands on /how-i-work with its query intact.
const moved = [
  ['/brief', '/home'],
  ['/approvals', '/decide'],
  ['/calendar', '/inbox'],
  ['/audit', '/activity'],
  ['/settings', '/how-i-work'],
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  async redirects() {
    return moved.map(([source, destination]) => ({ source, destination, permanent: true }))
  },
}

export default nextConfig
