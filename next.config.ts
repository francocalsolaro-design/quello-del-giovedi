import type { NextConfig } from "next";

// Nota: Cache Components è disattivato di proposito. L'app è interamente
// privata e autenticata: ogni pagina dipende dalla sessione dell'utente e
// deve mostrare sempre dati aggiornati dal database, quindi non c'è nulla
// da pre-renderizzare staticamente.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
