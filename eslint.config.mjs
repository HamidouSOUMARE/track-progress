import coreWebVitals from "eslint-config-next/core-web-vitals";
import typescriptConfig from "eslint-config-next/typescript";

const config = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "next-env.d.ts",
      // Routes générées par Workflow au build.
      "src/app/.well-known/workflow/**",
    ],
  },
  ...coreWebVitals,
  ...typescriptConfig,
];

export default config;
