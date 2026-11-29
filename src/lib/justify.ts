// Arranges an album's collage so that no space is wasted: every row runs from edge to edge, and
// the rows are as close to one height as the photos allow. The photos keep their order.
//
// How: for the width at hand, try every way of cutting the sequence of photos into rows and keep
// the one whose row heights stray least from the height the design aims for (--row in the CSS).
// The last row is filled like the others, unless that would make it far too tall (an album with
// one or two photos); then it stays at a sensible height and does not reach the right edge.
//
// The result is written as CSS rules, one per photo, into a <style> element of its own. The rules
// are percentages of the collage's width, so the rows stay flush while a window is being resized.
//
// IMPORTANT: this function is self-contained on purpose. The Travel page also embeds its text
// in the page (src/app/travel/page.tsx), so that the collage is arranged before the first paint,
// without waiting for the rest of the scripts. It must not use anything defined outside itself.

export function justifyGallery(gallery: HTMLElement, by?: string): void {
  const cells: HTMLElement[] = [];
  for (let i = 0; i < gallery.children.length; i++) {
    const child = gallery.children[i] as HTMLElement;
    if (child.classList.contains("cell")) cells.push(child);
  }

  // this album's <style> element
  const album = gallery.getAttribute("data-album") || "";
  let style: Element | null = null;
  const styles = document.head.querySelectorAll("style[data-gallery]");
  for (let i = 0; i < styles.length; i++) if (styles[i].getAttribute("data-gallery") === album) style = styles[i];
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("data-gallery", album);
    if (by) style.setAttribute("data-by", by);
    document.head.appendChild(style);
  }

  const computed = window.getComputedStyle(gallery);
  const width = gallery.clientWidth;
  const gap = parseFloat(computed.columnGap) || 0;
  const target = parseFloat(computed.getPropertyValue("--row")) || 240;
  const count = cells.length;
  if (!count || !width) {
    style.textContent = "";
    return;
  }
  const ratios: number[] = []; // width / height of each photo
  for (let i = 0; i < count; i++) ratios.push(parseFloat(cells[i].style.getPropertyValue("--ar")) || 1.5);

  // Rows this low are not worth considering. The last row is stretched to fill the width only up
  // to `stretch`; beyond that (an album with one or two photos) it is shown at `tallest` and does
  // not reach the right edge. On a phone a single upright photo may still fill the width.
  const lowest = target * 0.45;
  const tallest = target * 2.2;
  const stretch = Math.max(target * 2.6, width < 500 ? width * 1.5 : 0);

  // best[j]: the lowest cost of arranging the first j photos. start[j]: where the last row of that arrangement begins.
  const best: number[] = [0];
  const start: number[] = [0];
  for (let j = 1; j <= count; j++) {
    best[j] = Infinity;
    start[j] = j - 1;
    let sum = 0;
    for (let i = j - 1; i >= 0; i--) {
      sum += ratios[i];
      const inRow = j - i;
      const height = (width - (inRow - 1) * gap) / sum; // the height at which these photos fill the width
      if (height < lowest && inRow > 1) break; // adding more photos only makes the row lower
      let cost: number;
      if (height > stretch && j === count) {
        // the last row, too tall if stretched: keep it at the limit and count the width it leaves empty
        const used = (tallest * sum + (inRow - 1) * gap) / width;
        cost = Math.pow(Math.log(tallest / target), 2) + 2 * Math.pow(1 - used, 2);
      } else {
        cost = Math.pow(Math.log(height / target), 2) + (height > stretch ? 4 : 0);
      }
      if (best[i] + cost < best[j]) {
        best[j] = best[i] + cost;
        start[j] = i;
      }
    }
  }

  // Walk back through the chosen rows and write each photo's width.
  const selector = '.gallery[data-album="' + album.replace(/["\\]/g, "\\$&") + '"] > .cell:nth-child(';
  let css = "";
  let end = count;
  while (end > 0) {
    const first = start[end];
    let sum = 0;
    for (let k = first; k < end; k++) sum += ratios[k];
    const spare = (end - first - 1) * gap;
    const capped = end === count && (width - spare) / sum > stretch;
    for (let k = first; k < end; k++) {
      const basis = capped ? (tallest * ratios[k]).toFixed(2) + "px" : "calc((100% - " + spare + "px) * " + (ratios[k] / sum).toFixed(6) + " - 0.02px)";
      css += selector + (k + 1) + "){flex:0 0 " + basis + "}";
    }
    end = first;
  }
  style.textContent = css;
}

/** Removes an album's rules, when its collage leaves the page. */
export function forgetGallery(album: string): void {
  document.head.querySelectorAll("style[data-gallery]").forEach((style) => {
    if (style.getAttribute("data-gallery") === album) style.remove();
  });
}
