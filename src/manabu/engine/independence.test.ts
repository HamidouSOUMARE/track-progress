// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Le moteur doit pouvoir être extrait dans une app Manabu autonome : il
 * n'importe que ses propres fichiers.
 */
describe("indépendance du moteur", () => {
  const folder = fileURLToPath(new URL(".", import.meta.url));
  const sources = readdirSync(folder).filter(
    (name) => name.endsWith(".ts") && !name.endsWith(".test.ts"),
  );

  it.each(sources)("%s n'importe que des fichiers du moteur", (name) => {
    const code = readFileSync(`${folder}/${name}`, "utf8");
    const imports = [...code.matchAll(/from\s+["']([^"']+)["']/g)].map((match) => match[1]);

    expect(imports.every((path) => path?.startsWith("./"))).toBe(true);
  });
});
