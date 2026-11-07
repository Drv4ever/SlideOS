import { describe, it, expect } from "vitest";
import { themes, CURATED_LOOKUP, resolveTheme, FONT_PAIRINGS } from "../../utils/themes.js";

const HEX = /^#[0-9a-fA-F]{6}$/;

describe("themes", () => {
  it("every theme is well-formed with light and dark palettes", () => {
    expect(themes.length).toBeGreaterThanOrEqual(12);
    for (const t of themes) {
      expect(t.id, t.name).toBeTruthy();
      expect(t.name, t.id).toBeTruthy();
      expect(t.fontFamily.heading, t.id).toBeTruthy();
      expect(t.fontFamily.body, t.id).toBeTruthy();
      expect(t.cardStyle, `${t.id} cardStyle`).toBeDefined();
      expect(t.demoDeck.length, `${t.id} demoDeck`).toBe(3);

      for (const [key, val] of Object.entries(t.colors)) {
        expect(val, `${t.id}.colors.${key}`).toMatch(HEX);
      }
      for (const [key, val] of Object.entries(t.darkColors)) {
        expect(val, `${t.id}.darkColors.${key}`).toMatch(HEX);
      }
    }
  });

  it("CURATED_LOOKUP covers every theme id", () => {
    for (const t of themes) {
      expect(CURATED_LOOKUP[t.id]).toBeDefined();
      expect(CURATED_LOOKUP[t.id].name).toBe(t.name);
      expect(CURATED_LOOKUP[t.id].demoDeck).toHaveLength(3);
    }
  });

  it("ships the handwriting/cursive themes", () => {
    const byId = Object.fromEntries(themes.map((t) => [t.id, t]));
    expect(byId.cursive.fontFamily.heading).toBe("Segoe Script");
    expect(byId.brush.fontFamily.heading).toBe("Brush Script MT");
    expect(byId.handwritten.fontFamily.heading).toBe("Lucida Handwriting");
    for (const id of ["cursive", "brush", "handwritten"]) {
      expect(byId[id].fontFamily.body, id).toBeTruthy();
    }
  });

  it("resolveTheme correctly resolves light and dark variants", () => {
    const light = resolveTheme("cornflower", "light");
    expect(light.mode).toBe("light");
    expect(light.colors.background).toBe("#ffffff");
    expect(light.colors.cardFill).toBeDefined();

    const dark = resolveTheme("cornflower", "dark");
    expect(dark.mode).toBe("dark");
    expect(dark.colors.background).toBe("#0a0f1d");
    expect(dark.colors.text).toBe("#f1f5f9");
  });

  it("FONT_PAIRINGS offers curated options", () => {
    expect(FONT_PAIRINGS.length).toBeGreaterThanOrEqual(5);
    for (const fp of FONT_PAIRINGS) {
      expect(fp.name).toBeTruthy();
      expect(fp.heading).toBeTruthy();
      expect(fp.body).toBeTruthy();
    }
  });
});
