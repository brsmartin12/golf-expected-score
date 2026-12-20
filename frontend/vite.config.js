// Vite is the build tool: it serves the app in development (fast, with hot
// reloading) and bundles it for production with `npm run build`.
//
// The React plugin teaches it two things: how to compile JSX -- the HTML-ish
// syntax in .jsx files, which is not valid JavaScript and must be transformed
// into function calls -- and how to hot-reload a component without throwing
// away the state of the rest of the page.
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    // Pinned so the address is always the same. Saved courses live in the
    // browser per *origin* -- scheme, host and port -- so if Vite quietly moved
    // to 5174 because 5173 was busy, the courses saved on 5173 would seem to
    // vanish. They would still be there, just on the other port.
    port: 5173,
    strictPort: true,
  },
});
