(() => {
  "use strict";
  const stage = document.querySelector("main.wrap");
  if (!stage) return;

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Mercado Negro Pix";
  stage.prepend(button);

  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-label", "Mercado Negro Pix");
  Object.assign(dialog.style, {
    width: "min(96vw, 1100px)",
    height: "94dvh",
    padding: "0",
    border: "0",
    background: "#161510"
  });
  const frame = document.createElement("iframe");
  frame.title = "Mercado Negro Pix";
  frame.allow = "clipboard-write";
  Object.assign(frame.style, { width: "100%", height: "100%", border: "0" });
  dialog.append(frame);
  document.body.append(dialog);

  // fmCloud é uma constante global do bundle de conta, não uma propriedade de window.
  window.fmMarketPixClient = () => typeof fmCloud === "undefined" ? null : fmCloud.socialClient();
  function openMarketPix() {
    if (dialog.open) return true;
    if (!window.fmMarketPixClient()) return false;
    frame.src = new URL("mercado-negro-pix.html", location.href).href;
    dialog.showModal();
    return true;
  }
  window.fmOpenMarketPix = openMarketPix;
  button.addEventListener("click", openMarketPix);
  dialog.addEventListener("close", () => frame.removeAttribute("src"));
  window.addEventListener("message", event => {
    if (event.origin === location.origin && event.source === frame.contentWindow &&
        event.data?.type === "close-market-pix") dialog.close();
  });
})();

