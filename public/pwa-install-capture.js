window.__pdfForgeInstallCaptureReady = true;

window.addEventListener("beforeinstallprompt", function (event) {
  event.preventDefault();
  window.__pdfForgeInstallPrompt = event;
});

window.addEventListener("appinstalled", function () {
  window.__pdfForgeInstallPrompt = null;
});
