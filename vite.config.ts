import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

const localAdminApi: Plugin = {
  name: "local-admin-api",
  apply: "serve",
  configureServer(server) {
    const routes: Record<string, string> = {
      "/api/admin/auth": "/api/admin/auth.ts",
      "/api/admin/bookings": "/api/admin/bookings.ts",
      "/api/bookings": "/api/bookings.ts",
      "/api/payments/checkout": "/api/payments/checkout.ts",
      "/api/webhooks/bachs": "/api/webhooks/bachs.ts",
    };

    server.middlewares.use(async (request, response, next) => {
      const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
      const modulePath = routes[pathname];
      if (!modulePath) return next();

      try {
        let body: unknown;
        let rawBody = "";
        if (request.method !== "GET" && request.method !== "HEAD") {
          const chunks: Buffer[] = [];
          for await (const chunk of request) chunks.push(Buffer.from(chunk));
          rawBody = Buffer.concat(chunks).toString("utf8");
          if (rawBody) {
            try {
              body = JSON.parse(rawBody);
            } catch {
              response.statusCode = 400;
              response.setHeader("Content-Type", "application/json");
              response.end(JSON.stringify({ error: "Invalid JSON body." }));
              return;
            }
          }
        }

        const { default: handler } = await server.ssrLoadModule(modulePath) as {
          default: (req: unknown, res: unknown) => Promise<unknown> | unknown;
        };
        const localResponse = {
          status(code: number) {
            response.statusCode = code;
            return localResponse;
          },
          json(value: unknown) {
            response.setHeader("Content-Type", "application/json");
            response.end(JSON.stringify(value));
          },
          setHeader(name: string, value: string) {
            response.setHeader(name, value);
          },
        };
        const localRequest = modulePath === "/api/webhooks/bachs.ts"
          ? { method: request.method, headers: request.headers, async *[Symbol.asyncIterator]() { yield Buffer.from(rawBody); } }
          : { method: request.method, headers: request.headers, body };
        await handler(localRequest, localResponse);
      } catch (error) {
        server.ssrFixStacktrace(error as Error);
        response.statusCode = 500;
        response.setHeader("Content-Type", "application/json");
        response.end(JSON.stringify({ error: "Local admin API failed. Check the dev-server terminal." }));
      }
    });
  },
};

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const localEnvironment = loadEnv(mode, process.cwd(), "");
  for (const [key, value] of Object.entries(localEnvironment)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }

  return {
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), localAdminApi],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  };
});
