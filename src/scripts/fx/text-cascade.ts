import gsap from "gsap";
import type { ScrollTrigger } from "gsap/ScrollTrigger";

/**
 * Character cascade: every heading line sits in its own
 * mask, and its characters rise from below with a per-line offset
 * (yPercent 110 + line * 20), a short per-character stagger and power3.out.
 *
 * The heading keeps an aria-label with its full text; the per-character spans
 * are aria-hidden so screen readers read words, not letters.
 */

export interface CascadeLine {
  mask: HTMLElement;
  chars: HTMLElement[];
}

// CJK and full-width ranges: every character is its own "word" so lines can wrap anywhere.
const CJK = /[⺀-⿟　-〿぀-ヿ㄀-ㇿ㐀-䶿一-鿿豈-﫿＀-￯]/;

function makeChar(ch: string, chars: HTMLElement[]): HTMLElement {
  const span = document.createElement("span");
  span.className = "cascade-char";
  span.textContent = ch;
  chars.push(span);
  return span;
}

function appendSplit(node: Node, parent: HTMLElement, chars: HTMLElement[]) {
  if (node.nodeType === Node.TEXT_NODE) {
    const tokens = (node.textContent || "").split(/(\s+)/);
    for (const token of tokens) {
      if (!token) continue;
      if (/^\s+$/.test(token)) {
        parent.appendChild(document.createTextNode(" "));
        continue;
      }
      let word: HTMLElement | null = null;
      for (const ch of Array.from(token)) {
        if (CJK.test(ch)) {
          word = null;
          parent.appendChild(makeChar(ch, chars));
          continue;
        }
        if (!word) {
          word = document.createElement("span");
          word.className = "cascade-word";
          parent.appendChild(word);
        }
        word.appendChild(makeChar(ch, chars));
      }
    }
    return;
  }
  if (node.nodeType === Node.ELEMENT_NODE) {
    const el = node as HTMLElement;
    // Keep inline styling wrappers such as <span class="dot-accent">.
    const clone = el.cloneNode(false) as HTMLElement;
    for (const child of Array.from(el.childNodes)) appendSplit(child, clone, chars);
    parent.appendChild(clone);
  }
}

/** Splits a heading into masked lines (one per <br>) of characters. Idempotent. */
export function splitCascade(el: HTMLElement): CascadeLine[] {
  if (el.dataset.cascadeReady === "true") {
    return Array.from(el.querySelectorAll<HTMLElement>(":scope > .split-mask")).map((mask) => ({
      mask,
      chars: Array.from(mask.querySelectorAll<HTMLElement>(".cascade-char")),
    }));
  }

  const groups: ChildNode[][] = [[]];
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === Node.ELEMENT_NODE && (node as Element).tagName === "BR") {
      groups.push([]);
    } else {
      groups[groups.length - 1].push(node);
    }
  }
  const nonEmpty = groups.filter((g) => g.some((n) => (n.textContent || "").trim().length > 0));
  if (nonEmpty.length === 0) return [];

  const label = (el.textContent || "").replace(/\s+/g, " ").trim();
  const lines: CascadeLine[] = [];
  const fragment = document.createDocumentFragment();
  for (const group of nonEmpty) {
    const mask = document.createElement("span");
    mask.className = "split-mask";
    mask.setAttribute("aria-hidden", "true");
    const inner = document.createElement("span");
    inner.className = "split-inner";
    const chars: HTMLElement[] = [];
    for (const node of group) appendSplit(node, inner, chars);
    mask.appendChild(inner);
    fragment.appendChild(mask);
    lines.push({ mask, chars });
  }
  el.replaceChildren(fragment);
  if (label && !el.hasAttribute("aria-label")) el.setAttribute("aria-label", label);
  el.dataset.cascadeReady = "true";
  return lines;
}

export interface CascadeOptions {
  delay?: number;
  scrollTrigger?: ScrollTrigger.Vars;
}

/** Builds the rise-in timeline for split lines. Characters start hidden below their mask. */
export function cascadeIn(lines: CascadeLine[], opts: CascadeOptions = {}): gsap.core.Timeline {
  const tl = gsap.timeline({
    delay: opts.delay ?? 0,
    scrollTrigger: opts.scrollTrigger,
    onComplete: () => {
      gsap.set(
        lines.flatMap((l) => l.chars),
        { clearProps: "transform,opacity" },
      );
    },
  });
  lines.forEach((line, i) => {
    if (line.chars.length === 0) return;
    // Long lines get a tighter stagger so no line takes much longer than ~0.7 s to start its last letter.
    const each = Math.min(0.035, 0.7 / line.chars.length);
    // Opacity rides along so letters of a heading that wraps onto several visual lines
    // (one mask) never show through the line below while they rise.
    tl.fromTo(
      line.chars,
      { yPercent: 110 + i * 20, opacity: 0 },
      { yPercent: 0, opacity: 1, duration: 1.1, ease: "power3.out", stagger: { each } },
      i * 0.1,
    );
  });
  return tl;
}

/** Flies characters up and out of their masks (loader exit). */
export function cascadeOut(lines: CascadeLine[], at = 0): gsap.core.Timeline {
  const tl = gsap.timeline({ delay: at });
  lines.forEach((line, i) => {
    if (line.chars.length === 0) return;
    tl.to(
      line.chars,
      {
        yPercent: (j: number) => -(110 + j * 2 + i * 20),
        duration: 0.9,
        ease: "power3.in",
        stagger: { each: Math.min(0.03, 0.5 / line.chars.length) },
      },
      i * 0.08,
    );
  });
  return tl;
}
