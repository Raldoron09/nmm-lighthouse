import { defineConfig } from 'vite'

// 127.0.0.1 means "this computer only". Other devices cannot connect.
const HOST = '127.0.0.1'
const PORT = 5173

// These rules tell the browser to block anything that is not from this app.
const headers = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "style-src 'self' 'unsafe-inline'", // Vite adds styles this way while developing
    "img-src 'self' data: blob:",
    `connect-src 'self' ws://${HOST}:${PORT}`, // lets Vite refresh the page when you save
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; '),
}

export default defineConfig({
  server: { host: HOST, port: PORT, strictPort: true, headers },
  preview: { host: HOST, port: PORT, strictPort: true, headers },
})
