/* English page-title artwork fallback.
 *
 * The four English title lockups are images with real text alternatives. If a
 * title image cannot be loaded, hide the broken image and reveal the existing
 * real DOM fallback text instead: the home title has its own fallback span,
 * and the result/leaderboard/share headings reuse their existing
 * `.art-title__text` copy. When the image is healthy, the fallback stays
 * hidden and the image's alt is the only accessible name in the H1.
 *
 * The sync also runs once immediately, so an image that failed before this
 * module was evaluated (complete === true, naturalWidth === 0) is handled.
 * CSS handles language switching; this module only records the failure on the
 * image's wrapper and toggles the hidden attribute.
 */

function syncTitle(image) {
  const wrapper = image.parentElement;
  const fallback = wrapper?.querySelector("[data-title-fallback]");
  if (!wrapper || !fallback) return;

  const failed = image.complete && image.naturalWidth === 0;
  image.hidden = failed;
  fallback.hidden = !failed;

  if (failed) {
    wrapper.dataset.titleFailed = "true";
  } else {
    delete wrapper.dataset.titleFailed;
  }
}

for (const image of document.querySelectorAll("img[data-title-art]")) {
  const sync = () => syncTitle(image);
  image.addEventListener("error", sync);
  image.addEventListener("load", sync);
  sync();
}
