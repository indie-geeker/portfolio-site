import { test, expect, type Page } from "@playwright/test";
import { startSite } from "../helpers/production";

let site: Awaited<ReturnType<typeof startSite>>;
test.beforeAll(async () => (site = await startSite()));
test.afterAll(async () => site?.stop());

async function topTag(page: Page) {
  return (await page.locator(".hero-deck__card.is-top .hero-deck__meta > :first-child").textContent())?.trim();
}

async function waitForHeroDeck(page: Page, path = "/en/") {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => sessionStorage.setItem("studio-intro-seen", "1"));
  await page
    .context()
    .route(/https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) => route.abort());
  await page.goto(site.origin + path, { waitUntil: "load" });
  const top = page.locator(".hero-deck__card.is-top");
  await expect(top).toBeVisible();
  // Wait for React island hydration (tick attaches inline transform).
  await expect
    .poll(() => top.evaluate((el) => (el as HTMLElement).style.transform))
    .not.toBe("");
}

test("hero card deck supports fast long drags, flicks, rapid consecutive swipes, cancel recovery, and clicks", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await waitForHeroDeck(page);
  expect(await topTag(page)).toBe("01 / SYSTEM");

  const deck = page.locator(".hero-deck");
  const box = (await deck.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height * 0.62;

  // 1. Instant 1-step long whip LEFT (-460px) -> 02
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx - 460, cy, { steps: 1 });
  await page.mouse.up();
  await expect.poll(() => topTag(page)).toBe("02 / MOTION");
  await page.waitForTimeout(300);
  expect(await topTag(page)).toBe("02 / MOTION");
  expect(page.url()).toBe(site.origin + "/en/");

  // 2. Instant 1-step long whip RIGHT past the right edge of the 1280px viewport -> 01
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(1480, cy, { steps: 1 });
  await page.mouse.up();
  await expect.poll(() => topTag(page)).toBe("01 / SYSTEM");
  await page.waitForTimeout(300);
  expect(await topTag(page)).toBe("01 / SYSTEM");

  // 3. Moderate casual drag right past the 48px threshold (~62px slowly) -> 02
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx - 62, cy, { steps: 8 });
  await page.waitForTimeout(180);
  await page.mouse.up();
  await expect.poll(() => topTag(page)).toBe("02 / MOTION");

  // 4. Short brisk flick with slight reverse recoil on mouse-button lift (-36px -> -32px) -> 03
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.waitForTimeout(15);
  await page.mouse.move(cx - 36, cy, { steps: 1 });
  await page.waitForTimeout(12);
  await page.mouse.move(cx - 32, cy, { steps: 1 });
  await page.mouse.up();
  await expect.poll(() => topTag(page)).toBe("03 / SHIP");

  // 5. Slow short drag held still before release (-30px, 200ms pause) -> springs back, stays on 03
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx - 30, cy, { steps: 5 });
  await page.waitForTimeout(200);
  await page.mouse.up();
  await page.waitForTimeout(150);
  expect(await topTag(page)).toBe("03 / SHIP");
  expect(page.url()).toBe(site.origin + "/en/");

  // 6. Rapid back-to-back 3x left swipes (60ms apart, while previous cards are still flying out)
  //    03 -> 04 -> 01 -> 02
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx - 220, cy, { steps: 2 });
    await page.mouse.up();
    await page.waitForTimeout(60);
  }
  await expect.poll(() => topTag(page)).toBe("02 / MOTION");

  // 7. Rapid back-to-back 2x right swipes (60ms apart, while pullBack card is still gliding in)
  //    02 -> 01 -> 04
  for (let i = 0; i < 2; i++) {
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 220, cy, { steps: 2 });
    await page.mouse.up();
    await page.waitForTimeout(60);
  }
  await expect.poll(() => topTag(page)).toBe("04 / WRITE");
  await page.waitForTimeout(350);

  // 8. Lost pointer capture mid-drag must NOT abort tracking on window -> 01
  await page.evaluate(
    ({ x, y }) => {
      const card = document.querySelector(".hero-deck__card.is-top")!;
      const deckEl = document.querySelector(".hero-deck")!;
      card.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 11, pointerType: "mouse", button: 0, buttons: 1, clientX: x, clientY: y }));
      document.body.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 11, pointerType: "mouse", buttons: 1, clientX: x - 40, clientY: y }));
      deckEl.dispatchEvent(new PointerEvent("lostpointercapture", { bubbles: true, pointerId: 11, pointerType: "mouse" }));
      document.body.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 11, pointerType: "mouse", buttons: 1, clientX: x - 260, clientY: y }));
      document.body.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 11, pointerType: "mouse", button: 0, buttons: 0, clientX: x - 260, clientY: y }));
    },
    { x: cx, y: cy },
  );
  await expect.poll(() => topTag(page)).toBe("01 / SYSTEM");

  // 9. pointercancel reporting (0, 0) after a real horizontal drag (+240px) still commits right swipe -> 04
  await page.evaluate(
    ({ x, y }) => {
      const card = document.querySelector(".hero-deck__card.is-top")!;
      card.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 12, pointerType: "mouse", button: 0, buttons: 1, clientX: x, clientY: y }));
      document.body.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 12, pointerType: "mouse", buttons: 1, clientX: x + 240, clientY: y }));
      document.body.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerId: 12, pointerType: "mouse", clientX: 0, clientY: 0 }));
    },
    { x: cx, y: cy },
  );
  await expect.poll(() => topTag(page)).toBe("04 / WRITE");

  // 10. Window blur mid-drag after moving left -260px still commits left swipe -> 01
  await page.evaluate(
    ({ x, y }) => {
      const card = document.querySelector(".hero-deck__card.is-top")!;
      card.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 13, pointerType: "mouse", button: 0, buttons: 1, clientX: x, clientY: y }));
      document.body.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 13, pointerType: "mouse", buttons: 1, clientX: x - 260, clientY: y }));
      window.dispatchEvent(new Event("blur"));
    },
    { x: cx, y: cy },
  );
  await expect.poll(() => topTag(page)).toBe("01 / SYSTEM");

  // 11. Dropped pointerup outside window: re-entering with buttons=0 commits and unblocks deck -> 02
  await page.evaluate(
    ({ x, y }) => {
      const card = document.querySelector(".hero-deck__card.is-top")!;
      card.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 14, pointerType: "mouse", button: 0, buttons: 1, clientX: x, clientY: y }));
      document.body.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 14, pointerType: "mouse", buttons: 1, clientX: x - 200, clientY: y }));
      document.body.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 14, pointerType: "mouse", buttons: 0, clientX: x + 40, clientY: y }));
    },
    { x: cx, y: cy },
  );
  await expect.poll(() => topTag(page)).toBe("02 / MOTION");

  // 12. Touch swipe with slight initial vertical wobble (-4, +9) then long horizontal sweep (-190, +16) -> 03
  await page.evaluate(
    ({ x, y }) => {
      const card = document.querySelector(".hero-deck__card.is-top")!;
      card.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 21, pointerType: "touch", button: 0, buttons: 1, clientX: x, clientY: y }));
      document.body.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 21, pointerType: "touch", buttons: 1, clientX: x - 4, clientY: y + 9 }));
      document.body.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 21, pointerType: "touch", buttons: 1, clientX: x - 190, clientY: y + 16 }));
      document.body.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 21, pointerType: "touch", button: 0, buttons: 0, clientX: x - 190, clientY: y + 16 }));
    },
    { x: cx, y: cy },
  );
  await expect.poll(() => topTag(page)).toBe("03 / SHIP");

  // 13. Vertical touch scroll does NOT switch card
  await page.evaluate(
    ({ x, y }) => {
      const card = document.querySelector(".hero-deck__card.is-top")!;
      card.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 22, pointerType: "touch", button: 0, buttons: 1, clientX: x, clientY: y }));
      document.body.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 22, pointerType: "touch", buttons: 1, clientX: x + 3, clientY: y - 30 }));
      document.body.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 22, pointerType: "touch", buttons: 1, clientX: x - 90, clientY: y - 140 }));
      document.body.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 22, pointerType: "touch", button: 0, buttons: 0, clientX: x - 90, clientY: y - 140 }));
    },
    { x: cx, y: cy },
  );
  await page.waitForTimeout(100);
  expect(await topTag(page)).toBe("03 / SHIP");

  // 14. Plain click on a visible peeking background card brings it to the front
  await page.waitForTimeout(350);
  await page.mouse.move(cx, cy);
  await page.waitForTimeout(450);
  const peekHit = await page.evaluate(() => {
    const deckRect = document.querySelector(".hero-deck")!.getBoundingClientRect();
    for (let y = deckRect.top - 40; y < deckRect.bottom; y += 8) {
      for (let x = deckRect.left - 20; x < deckRect.right + 120; x += 8) {
        const el = document.elementFromPoint(x, y)?.closest<HTMLElement>(".hero-deck__card:not(.is-top)");
        if (el) {
          const tag = el.querySelector(".hero-deck__meta > :first-child")?.textContent?.trim() ?? "";
          return { x, y, tag };
        }
      }
    }
    return null;
  });
  expect(peekHit).not.toBeNull();
  await page.mouse.click(peekHit!.x, peekHit!.y);
  await expect.poll(() => topTag(page)).toBe(peekHit!.tag);
  expect(page.url()).toBe(site.origin + "/en/");

  // 14b. Dragging starting on a peeking background card swipes the top card (without jumping to the peek card)
  await page.waitForTimeout(350);
  await page.mouse.move(cx, cy);
  await page.waitForTimeout(450);
  const beforePeekDrag = await topTag(page);
  const peekDragHit = await page.evaluate(() => {
    const deckRect = document.querySelector(".hero-deck")!.getBoundingClientRect();
    for (let y = deckRect.top + 80; y < deckRect.top + 240; y += 8) {
      for (let x = deckRect.right + 120; x > deckRect.left; x -= 8) {
        const isPeek = (px: number, py: number) =>
          Boolean(document.elementFromPoint(px, py)?.closest(".hero-deck__card:not(.is-top)"));
        if (isPeek(x, y) && isPeek(x - 16, y) && isPeek(x, y + 16)) {
          return { x: x - 8, y: y + 8 };
        }
      }
    }
    return null;
  });
  expect(peekDragHit).not.toBeNull();
  await page.mouse.move(peekDragHit!.x, peekDragHit!.y);
  await page.waitForTimeout(50);
  const targetAtDown = await page.evaluate(
    ({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest(".hero-deck__card:not(.is-top)")),
    peekDragHit!,
  );
  expect(targetAtDown).toBe(true);
  await page.mouse.down();
  await page.mouse.move(peekDragHit!.x - 160, peekDragHit!.y, { steps: 2 });
  await page.mouse.up();
  const orderTags = ["01 / SYSTEM", "02 / MOTION", "03 / SHIP", "04 / WRITE"];
  const expectedAfterPeekDrag = orderTags[(orderTags.indexOf(beforePeekDrag!) + 1) % orderTags.length];
  await expect.poll(() => topTag(page)).toBe(expectedAfterPeekDrag);
  expect(page.url()).toBe(site.origin + "/en/");

  // 15. Plain click on top card still navigates to /en/work
  await page.waitForTimeout(350);
  await page.mouse.click(cx, cy);
  await expect(page).toHaveURL(site.origin + "/en/work");

  expect(errors).toEqual([]);
});
