/**
 * Shared-element page transitions (Android "shared element" / Material container
 * transform), on top of Astro's ClientRouter view transitions.
 *
 * Markup contract:
 *   - [data-shared="<key>"] marks an element that represents one thing (a project
 *     card, its hero cover...). A link that is, or contains, such an element morphs
 *     it into the element with the same key on the next page.
 *   - [data-shared-landing] marks the header block of a page. When the next page has
 *     no element with the key, the clicked card expands into that block instead.
 *
 * Only one pair of elements carries a view-transition-name per navigation, assigned
 * just before the snapshots and cleared once the transition finishes, so static
 * duplicate names (the same project on the deck and in the grid) can never clash.
 * Going back reverses the last morph into the card the visitor came from.
 */

const NAME = "shared-el";

interface Memo {
  key: string;
  fromPath: string;
  toPath: string;
  fromDeck: boolean;
}

declare global {
  interface Window {
    __sharedTransitions?: boolean;
  }
}

const isDeck = (el: Element | null) => !!el?.closest(".hero-deck, .card-dock");

const visibleInViewport = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
};

/** Pick the element for `key` in a document, preferring deck or non-deck copies. */
function findShared(doc: Document, key: string, preferDeck: boolean): HTMLElement | null {
  const all = Array.from(doc.querySelectorAll<HTMLElement>("[data-shared]")).filter(
    (el) => el.dataset.shared === key,
  );
  if (!all.length) return null;
  return all.find((el) => isDeck(el) === preferDeck) ?? all[0];
}

function setName(el: HTMLElement | null) {
  if (!el) return;
  el.style.setProperty("view-transition-name", NAME);
  el.style.setProperty("view-transition-class", "shared");
}

function clearNames(doc: Document) {
  doc.querySelectorAll<HTMLElement>("[style*='view-transition-name']").forEach((el) => {
    if (el.style.getPropertyValue("view-transition-name") === NAME) {
      el.style.removeProperty("view-transition-name");
      el.style.removeProperty("view-transition-class");
    }
  });
}

export function installSharedTransitions(): void {
  if (window.__sharedTransitions) return;
  window.__sharedTransitions = true;

  let memo: Memo | null = null;
  let pending: { key: string; preferDeck: boolean; landing: boolean } | null = null;

  const reduced = () =>
    document.documentElement.dataset.motion === "reduced" ||
    (document.documentElement.dataset.motion !== "full" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  document.addEventListener("astro:before-preparation", (ev) => {
    pending = null;
    clearNames(document);
    if (reduced()) return;
    const e = ev as Event & { sourceElement?: Element; to: URL; from: URL; direction?: string };
    const toPath = e.to.pathname;
    const fromPath = e.from.pathname;

    // Forward: a link that is or contains a shared element.
    const link = e.sourceElement?.closest?.("a") ?? null;
    const source =
      (link?.matches("[data-shared]") ? (link as HTMLElement) : null) ??
      link?.querySelector<HTMLElement>("[data-shared]") ??
      null;
    if (source?.dataset.shared && visibleInViewport(source)) {
      const key = source.dataset.shared;
      const fromDeck = isDeck(source);
      setName(source);
      memo = { key, fromPath, toPath, fromDeck };
      pending = { key, preferDeck: false, landing: true };
      return;
    }

    // Back (browser back, or any link to the page we came from): reverse the morph.
    if (memo && toPath === memo.fromPath && fromPath === memo.toPath) {
      const here =
        findShared(document, memo.key, false) ??
        document.querySelector<HTMLElement>("[data-shared-landing]");
      if (here && visibleInViewport(here)) {
        setName(here);
        pending = { key: memo.key, preferDeck: memo.fromDeck, landing: false };
      }
      memo = null;
    }
  });

  document.addEventListener("astro:before-swap", (ev) => {
    const e = ev as Event & { newDocument: Document; viewTransition?: ViewTransition };
    if (!pending) return;
    const { key, preferDeck, landing } = pending;
    pending = null;
    const target =
      findShared(e.newDocument, key, preferDeck) ??
      (landing ? e.newDocument.querySelector<HTMLElement>("[data-shared-landing]") : null);
    if (!target) {
      // Nothing to land on: drop the old name so the page cross-fades normally.
      clearNames(document);
      return;
    }
    setName(target);
    const done = () => clearNames(document);
    if (e.viewTransition) {
      e.viewTransition.finished.then(done, done);
    } else {
      window.setTimeout(done, 1200);
    }
  });
}
