import { describe, expect, it } from "vitest";
import { buildDiscoveredElementTree } from "@/lib/analyzer/element-tree";
import { detectProtectionScreen } from "@/lib/analyzer/website-analyzer";
import { createInitialStudioState, studioReducer } from "@/lib/editor/studio-reducer";
import { buildGeneratedCodePackage } from "@/lib/export/code-generator";
import { buildMasterImplementationPrompt } from "@/lib/export/master-prompt";
import { runUniversalAnalysisPipeline } from "@/lib/orchestrator";
import {
  buildRecolorOverrideCss,
  sanitizeHtmlForPreview,
} from "@/lib/recolor/recolor-engine";

const STOREFRONT_HTML = `<!doctype html>
<html lang="en">
  <head>
    <title>ShopPeak — Marketplace & Electronics Storefront</title>
    <style>
      body { background: #ffffff; color: #111827; font-family: Inter, sans-serif; }
      .announcement-bar { background: #1e293b; color: #ffffff; padding: 6px 12px; }
      .product-card { border: 1px solid #e5e7eb; padding: 16px; border-radius: 12px; transition: transform 0.25s ease; }
      .price { font-weight: 700; color: #b91c1c; }
    </style>
  </head>
  <body>
    <div class="announcement-bar">Free express delivery on orders over $49</div>
    <header>
      <a class="logo" href="/">ShopPeak</a>
      <form role="search" action="/search">
        <input type="search" placeholder="Search products..." />
      </form>
      <nav><a href="/deals">Deals</a><a href="/electronics">Audio</a></nav>
    </header>
    <main>
      <section class="hero">
        <h1>Studio Headphones & Desk Audio</h1>
        <button class="cta">Shop New Arrivals</button>
      </section>
      <section class="products">
        <article class="product-card" data-product-id="sku-101">
          <img src="https://example.com/headphones.png" alt="Headphones" />
          <h3>Studio Wireless ANC Headphones</h3>
          <div class="rating" aria-label="4.8 out of 5">4.8 (320)</div>
          <div class="price">$199.00</div>
          <span class="sale-badge">20% OFF</span>
          <button class="add-to-cart">Add to Cart</button>
        </article>
      </section>
    </main>
    <footer>Copyright ShopPeak Commerce</footer>
  </body>
</html>`;

describe("Universal E-Commerce Intelligence & Full Live Studio Editing", () => {
  it("detects e-commerce DOM elements only when present and avoids false positives on editorial pages", async () => {
    const commerce = await runUniversalAnalysisPipeline(
      { files: [{ name: "storefront.html", buffer: Buffer.from(STOREFRONT_HTML) }] },
      { skipSave: true }
    );

    expect(commerce.extraction.structure.ecommerce?.hasAnnouncementBar).toBe(true);
    expect(commerce.extraction.structure.ecommerce?.searchBarCount).toBeGreaterThanOrEqual(1);
    expect(commerce.extraction.structure.ecommerce?.productCardCount).toBeGreaterThanOrEqual(1);
    expect(commerce.extraction.structure.ecommerce?.priceCount).toBeGreaterThanOrEqual(1);
    expect(commerce.extraction.structure.ecommerce?.ratingCount).toBeGreaterThanOrEqual(1);
    expect(commerce.extraction.structure.ecommerce?.addToCartCount).toBeGreaterThanOrEqual(1);

    const flatIds = commerce.extraction.elementTree?.flatMap((n) => [
      n.id,
      ...(n.children?.map((c) => c.id) ?? []),
    ]);
    expect(flatIds).toEqual(
      expect.arrayContaining([
        "el-announcement",
        "el-search",
        "el-product-cards",
        "el-pricing",
        "el-ratings",
        "el-cta-cart",
      ])
    );

    const editorial = await runUniversalAnalysisPipeline(
      {
        files: [
          {
            name: "editorial.html",
            buffer: Buffer.from(
              "<html><body><header><nav><a href='/'>Essays</a></nav></header><main><h1>Quiet Journal</h1><p>Minimal typography essay.</p></main><footer>Note</footer></body></html>"
            ),
          },
        ],
      },
      { skipSave: true }
    );
    const editorialIds = editorial.extraction.elementTree?.map((n) => n.id) ?? [];
    expect(editorialIds).not.toContain("el-product-cards");
    expect(editorialIds).not.toContain("el-cta-cart");
  }, 20_000);

  it("handles Amazon/Flipkart anti-automation blocks honestly without claiming Creators API is rendering", () => {
    const blockedAmazon = detectProtectionScreen(
      "Amazon.com",
      "Sorry, we just need to make sure you're not a robot. Type the characters you see.",
      503,
      "www.amazon.com"
    );
    expect(blockedAmazon).not.toBeNull();
    expect(blockedAmazon?.status).toBe("blocked");
    expect(blockedAmazon?.message).toMatch(/Creators API/i);
    expect(blockedAmazon?.message).toMatch(/screenshot|HTML|ZIP/i);

    const sanitized = sanitizeHtmlForPreview(STOREFRONT_HTML, "https://shoppeak.example");
    expect(sanitized).toContain('data-chroma-el="el-announcement"');
    expect(sanitized).toContain('data-chroma-el="el-product-cards"');
    expect(sanitized).toContain('data-chroma-el="el-cta-cart"');
  });

  it("supports full element editing (Type, Layout, Media, Motion, Viewport, Lock, Visibility) and syncs Prompt & Code", async () => {
    const analysis = await runUniversalAnalysisPipeline(
      { files: [{ name: "storefront.html", buffer: Buffer.from(STOREFRONT_HTML) }] },
      { skipSave: true }
    );
    const palette = analysis.palettes[0];
    let state = createInitialStudioState(palette.id, palette.themePolarity, "el-hero");

    // Multi-select + Typography + Layout + Motion + Responsive Tablet edit
    state = studioReducer(state, {
      type: "SELECT_ELEMENT",
      elementId: "el-product-cards",
      additive: true,
    });
    expect(state.selectedElementIds).toEqual(["el-hero", "el-product-cards"]);

    state = studioReducer(state, {
      type: "SET_ELEMENT_PROPERTY",
      elementId: "el-hero",
      selector: ".hero",
      label: "Hero Section",
      property: "fontFamily",
      value: "Georgia, serif",
    });
    state = studioReducer(state, {
      type: "SET_ELEMENT_PROPERTY",
      elementId: "el-hero",
      selector: ".hero",
      label: "Hero Section",
      property: "padding",
      value: "32px 24px",
    });
    state = studioReducer(state, {
      type: "SET_ELEMENT_PROPERTY",
      elementId: "el-hero",
      selector: ".hero",
      label: "Hero Section",
      property: "transitionDuration",
      value: "350ms",
    });
    state = studioReducer(state, {
      type: "SET_ELEMENT_PROPERTY",
      elementId: "el-hero",
      selector: ".hero",
      label: "Hero Section",
      property: "padding",
      value: "16px",
      viewport: "mobile",
    });
    state = studioReducer(state, {
      type: "SET_ELEMENT_PROPERTY",
      elementId: "el-hero",
      selector: ".hero",
      label: "Hero Section",
      property: "textContent",
      value: "Redesigned Wireless Audio Showcase",
    });
    state = studioReducer(state, {
      type: "SET_ELEMENT_PROPERTY",
      elementId: "el-hero",
      selector: ".hero",
      label: "Hero Section",
      property: "imageSrc",
      value: "https://cdn.example.com/custom-banner.png",
    });

    // Lock prevents subsequent edits on that element until unlocked
    state = studioReducer(state, {
      type: "TOGGLE_ELEMENT_LOCK",
      elementId: "el-hero",
      selector: ".hero",
      label: "Hero Section",
    });
    expect(state.present.elementOverrides["el-hero"]?.locked).toBe(true);

    const lockedAttempt = studioReducer(state, {
      type: "SET_ELEMENT_PROPERTY",
      elementId: "el-hero",
      selector: ".hero",
      label: "Hero Section",
      property: "padding",
      value: "99px",
    });
    expect(lockedAttempt.present.elementOverrides["el-hero"]?.padding).toBe("32px 24px");

    // Visibility toggle on separate element + undo verification
    state = studioReducer(state, {
      type: "TOGGLE_ELEMENT_VISIBILITY",
      elementId: "el-announcement",
      selector: ".announcement-bar",
      label: "Announcement Bar",
    });
    expect(state.present.elementOverrides["el-announcement"]?.hidden).toBe(true);

    const overrideCss = buildRecolorOverrideCss(
      palette.tokens,
      {},
      state.present.elementOverrides
    );
    expect(overrideCss).toContain("font-family: Georgia, serif");
    expect(overrideCss).toContain("padding: 32px 24px");
    expect(overrideCss).toContain("transition-duration: 350ms");
    expect(overrideCss).toContain("@media (max-width: 640px)");
    expect(overrideCss).toContain("display: none !important");

    const masterPrompt = buildMasterImplementationPrompt({
      analysis,
      palette,
      tokenOverrides: state.present.tokenOverrides,
      customTokens: state.present.customTokens,
      elementOverrides: state.present.elementOverrides,
      baselineTokens: palette.tokens,
    });
    expect(masterPrompt).toContain('fontFamily="Georgia, serif"');
    expect(masterPrompt).toContain('textContent="Redesigned Wireless Audio Showcase"');
    expect(masterPrompt).toContain('imageSrc="https://cdn.example.com/custom-banner.png"');
    expect(masterPrompt).toContain("mobile(@media <=640px)");

    const codePkg = buildGeneratedCodePackage({
      analysis,
      palette,
      tokenOverrides: state.present.tokenOverrides,
      customTokens: state.present.customTokens,
      elementOverrides: state.present.elementOverrides,
    });
    const cssFile = codePkg.files.find((f) => f.path.endsWith("chroma-tokens.css"))?.content ?? "";
    expect(cssFile).toContain("font-family: Georgia, serif;");
    expect(cssFile).toContain("transition-duration: 350ms;");
    expect(cssFile).toContain("@media (max-width: 640px)");
    expect(cssFile).toContain("display: none;");

    const guideFile = codePkg.files.find((f) => f.path === "INTEGRATION-STEPS.md")?.content ?? "";
    expect(guideFile).toContain("Redesigned Wireless Audio Showcase");
    expect(guideFile).toContain("https://cdn.example.com/custom-banner.png");

    // Verify Undo restores visibility state
    const undone = studioReducer(state, { type: "UNDO" });
    expect(undone.present.elementOverrides["el-announcement"]?.hidden).toBeUndefined();
    const elementTreeNodes = buildDiscoveredElementTree(STOREFRONT_HTML, analysis.extraction);
    expect(elementTreeNodes.length).toBeGreaterThan(0);
  }, 20_000);
});
