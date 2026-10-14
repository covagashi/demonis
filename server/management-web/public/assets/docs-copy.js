
document.addEventListener("click", function(event) {
  var button = event.target.closest("[data-copy-code]");
  if (!button) return;

  var card = button.closest(".menu-admin-code-card");
  var code = card ? card.querySelector("pre code") : null;
  if (!code) return;

  var text = code.textContent || "";
  var originalLabel = button.textContent;

  function confirmCopy() {
    button.textContent = "Copié";
    window.setTimeout(function() {
      button.textContent = originalLabel;
    }, 1400);
  }

  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(confirmCopy).catch(function() {
      fallbackCopy(text, confirmCopy);
    });
    return;
  }

  fallbackCopy(text, confirmCopy);
});

function fallbackCopy(text, onSuccess) {
  var textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  try {
    if(document.execCommand("copy")){onSuccess();}
  } finally {
    document.body.removeChild(textarea);
  }
}
