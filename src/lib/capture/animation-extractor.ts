import * as cheerio from "cheerio";

export interface AnimationMetadata {
  status: "captured" | "partial" | "unavailable";
  keyframes: string[];
  transitionCount: number;
  animatedSvgCount: number;
  canvasWebglCount: number;
  carouselCount: number;
  libraries: string[];
}

export function createEmptyAnimationMetadata(
  status: AnimationMetadata["status"] = "unavailable"
): AnimationMetadata {
  return {
    status,
    keyframes: [],
    transitionCount: 0,
    animatedSvgCount: 0,
    canvasWebglCount: 0,
    carouselCount: 0,
    libraries: [],
  };
}

/**
 * Safely extracts CSS animation, transition, animated SVG, Canvas/WebGL, carousel,
 * and motion library signatures from captured HTML and CSS without executing untrusted scripts.
 */
export function extractAnimationsFromMarkup(
  rawHtml: string,
  cssText = ""
): AnimationMetadata {
  try {
    const keyframesSet = new Set<string>();
    const librariesSet = new Set<string>();

    let combinedCss = cssText;
    let animatedSvgCount = 0;
    let canvasWebglCount = 0;
    let carouselCount = 0;

    if (rawHtml && rawHtml.trim().length > 0) {
      const $ = cheerio.load(rawHtml);
      animatedSvgCount = $("svg animate, svg animatetransform, svg animatemotion").length;
      canvasWebglCount = $("canvas").length;
      carouselCount = $(
        '[aria-roledescription="carousel"], [class*="carousel"], [class*="swiper"], [class*="slider"]'
      ).length;

      $("style").each((_, el) => {
        combinedCss += `\n${$(el).text()}`;
      });

      const lowerHtml = rawHtml.toLowerCase();
      if (lowerHtml.includes("data-framer-") || lowerHtml.includes("framer-motion")) {
        librariesSet.add("Framer Motion");
      }
      if (lowerHtml.includes("gsap") || lowerHtml.includes("scrolltrigger")) {
        librariesSet.add("GSAP");
      }
      if ($("lottie-player, dotlottie-player, [class*='lottie']").length > 0 || lowerHtml.includes("lottie")) {
        librariesSet.add("Lottie");
      }
      if ($("canvas[data-rive], [class*='rive']").length > 0 || lowerHtml.includes("@rive-app")) {
        librariesSet.add("Rive");
      }
      if ($("[data-aos], [data-scroll]").length > 0) {
        librariesSet.add("Scroll-Triggered Effects");
      }
    }

    const kfMatches = combinedCss.matchAll(/@(?:-\w+-)?keyframes\s+([a-zA-Z0-9_-]+)/g);
    for (const m of kfMatches) {
      if (m[1] && keyframesSet.size < 25) {
        keyframesSet.add(m[1]);
      }
    }

    const transitionMatches = combinedCss.match(/\btransition(?:-property|-duration)?\s*:/gi) ?? [];

    if (keyframesSet.size > 0) librariesSet.add("CSS Keyframes");
    if (transitionMatches.length > 0) librariesSet.add("CSS Transitions");

    return {
      status: rawHtml || cssText ? "captured" : "unavailable",
      keyframes: Array.from(keyframesSet),
      transitionCount: transitionMatches.length,
      animatedSvgCount,
      canvasWebglCount,
      carouselCount,
      libraries: Array.from(librariesSet),
    };
  } catch {
    return createEmptyAnimationMetadata("unavailable");
  }
}
