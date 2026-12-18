import * as cheerio from "cheerio";
import type { DiscoveredElementNode, ExtractedWebsiteEvidence } from "@/types/chroma";

/**
 * Extracts a hierarchical Element Explorer tree from sanitized HTML and
 * extracted visual telemetry, covering Website, Header, Nav, Hero, Typography,
 * Buttons, Links, Cards, Sections, Forms, Images, Footer, Charts, Backgrounds, Borders, States.
 */
export function buildDiscoveredElementTree(
  rawHtml: string,
  extraction: ExtractedWebsiteEvidence
): DiscoveredElementNode[] {
  const $ = rawHtml ? cheerio.load(rawHtml) : null;
  const { visual, structure, content, status } = extraction;

  const isUnavailable =
    (status === "blocked" || status === "auth_required" || status === "error") &&
    structure.domNodes === 0 &&
    content.headings.length === 0;
  if (isUnavailable) {
    return [];
  }

  const hasHeader = Boolean($ && ($("header").length > 0 || structure.hasHeader));
  const hasNav = Boolean($ && ($("nav a").length > 0 || structure.navLinksCount > 0));
  const hasHero = Boolean($ && ($("h1, [class*='hero']").length > 0 || structure.hasHero || content.headings.length > 0));
  const hasButtons = Boolean($ && ($("button, [role='button'], a[class*='btn'], a[class*='cta'], input[type='submit']").length > 0 || structure.buttonCount > 0));
  const hasLinks = Boolean($ && ($("a").length > 0 || structure.navLinksCount > 0));
  const hasSections = Boolean($ && ($("section, main").length > 0 || structure.sectionsCount > 0));
  const hasCards = Boolean($ && ($("[class*='card'], article").length > 0 || structure.cardCount > 0));
  const hasForms = Boolean($ && ($("form, input, select, textarea").length > 0 || structure.formCount > 0));
  const hasCharts = Boolean($ && ($("svg, canvas, [class*='chart']").length > 0 || (structure.chartCount ?? 0) > 0));
  const hasImages = Boolean($ && ($("img").length > 0 || structure.imageCount > 0));
  const hasFooter = Boolean($ && ($("footer").length > 0 || structure.hasFooter));

  const primaryAccent = visual.accentHexes[0] ?? "#2563EB";
  const borderHex = visual.borders[0] ?? "#E2E8F0";

  const nodes: DiscoveredElementNode[] = [
    {
      id: "el-website",
      category: "Website",
      label: "Website Root Canvas",
      selector: "body",
      tagName: "body",
      properties: {
        background: visual.backgroundHex,
        text: visual.primaryTextHex,
      },
      children: [
        {
          id: "el-backgrounds",
          category: "Backgrounds",
          label: "Page & Section Backgrounds",
          selector: "html, body, main",
          tagName: "main",
          properties: {
            background: visual.backgroundHex,
            gradient: visual.gradients[0],
          },
        },
        ...(visual.borders.length > 0 || hasCards || hasHeader
          ? [
              {
                id: "el-borders",
                category: "Borders" as const,
                label: "Borders & Dividers",
                selector: "header, footer, [class*='card'], article, input",
                tagName: "div",
                properties: {
                  border: borderHex,
                },
              },
            ]
          : []),
      ],
    },
  ];

  if (hasHeader || hasNav) {
    nodes.push({
      id: "el-header",
      category: "Header",
      label: "Header & Top Bar",
      selector: "header",
      tagName: "header",
      properties: {
        background: visual.surfaceHex,
        text: visual.primaryTextHex,
        border: borderHex,
      },
      children: hasNav
        ? [
            {
              id: "el-navigation",
              category: "Navigation",
              label: `Navigation Links (${structure.navLinksCount})`,
              selector: "header nav a, nav a",
              tagName: "a",
              properties: {
                text: visual.primaryTextHex,
                hover: primaryAccent,
                focus: primaryAccent,
              },
            },
          ]
        : [],
    });
  }

  if (hasHero) {
    nodes.push({
      id: "el-hero",
      category: "Hero",
      label: "Hero Section",
      selector: "main section:first-of-type, [class*='hero']",
      tagName: "section",
      properties: {
        background: visual.backgroundHex,
        text: visual.primaryTextHex,
        gradient: visual.gradients[0],
      },
    });
  }

  nodes.push({
    id: "el-typography",
    category: "Typography",
    label: "Headings & Body Copy",
    selector: "h1, h2, h3, p",
    tagName: "h1",
    properties: {
      text: visual.primaryTextHex,
    },
    children: [
      {
        id: "el-headings",
        category: "Typography",
        label: `Headings (${content.headings.length})`,
        selector: "h1, h2, h3, h4, h5, h6",
        tagName: "h1",
        properties: { text: visual.primaryTextHex },
      },
      {
        id: "el-body-copy",
        category: "Typography",
        label: "Body & Muted Paragraphs",
        selector: "p, li, small",
        tagName: "p",
        properties: { text: visual.primaryTextHex },
      },
    ],
  });

  if (hasButtons) {
    nodes.push({
      id: "el-buttons",
      category: "Buttons",
      label: `Buttons & CTAs (${structure.buttonCount})`,
      selector: "button, [role='button'], a[class*='btn'], a[class*='cta'], input[type='submit']",
      tagName: "button",
      properties: {
        background: primaryAccent,
        text: "#FFFFFF",
        border: primaryAccent,
        hover: primaryAccent,
        active: primaryAccent,
        focus: primaryAccent,
        disabled: "#94A3B8",
        borderRadius: "8px",
        opacity: 1,
      },
    });
  }

  if (hasLinks) {
    nodes.push({
      id: "el-links",
      category: "Links",
      label: "Inline Text Links",
      selector: "a:not([class*='btn']):not([class*='button'])",
      tagName: "a",
      properties: {
        text: primaryAccent,
        hover: primaryAccent,
        focus: primaryAccent,
      },
    });
  }

  if (hasSections) {
    nodes.push({
      id: "el-sections",
      category: "Sections",
      label: `Page Sections (${structure.sectionsCount})`,
      selector: "main > section",
      tagName: "section",
      properties: {
        background: visual.backgroundHex,
        border: borderHex,
      },
    });
  }

  if (hasButtons || hasForms || hasLinks) {
    nodes.push({
      id: "el-states",
      category: "States",
      label: "Interactive Focus & Disabled States",
      selector: ":focus-visible, [disabled]",
      tagName: "button",
      properties: {
        focus: primaryAccent,
        disabled: "#CBD5E1",
      },
    });
  }

  if (hasCards) {
    nodes.push({
      id: "el-cards",
      category: "Cards",
      label: `Cards & Panels (${structure.cardCount})`,
      selector: "[class*='card'], article, [class*='panel']",
      tagName: "article",
      properties: {
        background: visual.surfaceHex,
        text: visual.primaryTextHex,
        border: borderHex,
        borderRadius: "12px",
        opacity: 1,
      },
    });
  }

  if (hasForms) {
    nodes.push({
      id: "el-forms",
      category: "Forms",
      label: `Forms & Inputs (${structure.formCount})`,
      selector: "form, input, select, textarea",
      tagName: "input",
      properties: {
        background: visual.surfaceHex,
        text: visual.primaryTextHex,
        border: borderHex,
        focus: primaryAccent,
        borderRadius: "8px",
      },
    });
  }

  if (hasImages) {
    nodes.push({
      id: "el-images",
      category: "Images",
      label: `Images & Media (${structure.imageCount})`,
      selector: "img, figure",
      tagName: "img",
      properties: {
        border: borderHex,
        borderRadius: "8px",
        opacity: 1,
      },
    });
  }

  if (hasCharts) {
    nodes.push({
      id: "el-charts",
      category: "Charts",
      label: `SVG Icons & Charts (${structure.svgCount})`,
      selector: "svg, [class*='chart']",
      tagName: "svg",
      properties: {
        svgFill: primaryAccent,
        svgStroke: visual.primaryTextHex,
      },
    });
  }

  const ecom = structure.ecommerce;
  if (ecom) {
    if (ecom.hasAnnouncementBar) {
      nodes.push({
        id: "el-announcement",
        category: "Announcement",
        label: "Announcement / Promo Bar",
        selector: '[class*="announcement"], [class*="promo-bar"], [id*="announcement"]',
        tagName: "div",
        properties: { background: primaryAccent, text: "#FFFFFF" },
      });
    }
    if (ecom.searchBarCount > 0) {
      nodes.push({
        id: "el-search",
        category: "Search",
        label: `Search Input (${ecom.searchBarCount})`,
        selector: 'input[type="search"], [role="search"], input[placeholder*="search" i]',
        tagName: "input",
        properties: { background: visual.surfaceHex, text: visual.primaryTextHex, border: borderHex },
      });
    }
    if (ecom.productCardCount > 0) {
      nodes.push({
        id: "el-product-cards",
        category: "Products",
        label: `Product Cards (${ecom.productCardCount})`,
        selector: '[class*="product-card"], [class*="product_card"], [data-asin], [data-component-type*="product"], [class*="product-item"]',
        tagName: "article",
        properties: { background: visual.surfaceHex, text: visual.primaryTextHex, border: borderHex, borderRadius: "10px" },
      });
    }
    if (ecom.priceCount > 0) {
      nodes.push({
        id: "el-pricing",
        category: "Pricing",
        label: `Pricing Display (${ecom.priceCount})`,
        selector: '[class*="price"], [data-testid*="price"]',
        tagName: "span",
        properties: { text: visual.primaryTextHex },
      });
    }
    if (ecom.ratingCount > 0) {
      nodes.push({
        id: "el-ratings",
        category: "Ratings",
        label: `Ratings & Reviews (${ecom.ratingCount})`,
        selector: '[class*="rating"], [class*="stars"]',
        tagName: "div",
        properties: { text: primaryAccent },
      });
    }
    if (ecom.addToCartCount > 0) {
      nodes.push({
        id: "el-cta-cart",
        category: "Cart",
        label: `Add-to-Cart / Buy Actions (${ecom.addToCartCount})`,
        selector: '[class*="add-to-cart"], [id*="add-to-cart"], button[name*="add"]',
        tagName: "button",
        properties: { background: primaryAccent, text: "#FFFFFF", borderRadius: "8px" },
      });
    }
  }

  if (hasFooter) {
    nodes.push({
      id: "el-footer",
      category: "Footer",
      label: "Footer",
      selector: "footer",
      tagName: "footer",
      properties: {
        background: visual.surfaceHex,
        text: visual.primaryTextHex,
        border: borderHex,
      },
    });
  }

  return nodes;
}
