// Si un fichier de l'appli n'arrive pas (réseau coupé au mauvais moment), on recharge une fois, puis on propose un bouton.
(function () {
  var fait = false;
  function bloque() { return document.querySelector('#contenu > .attente'); }
  function secourir() {
    var zone = bloque(), b, deja = true;
    if (fait || !zone) return;
    fait = true;
    try { deja = sessionStorage.getItem('jp:secours'); sessionStorage.setItem('jp:secours', '1'); } catch (e) { /* stockage refusé */ }
    if (!deja) { setTimeout(function () { location.reload(); }, 1500); return; }
    zone.textContent = 'L’appli n’a pas pu s’ouvrir. ';
    b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn--orange'; b.textContent = 'Réessayer'; b.onclick = function () { location.reload(); };
    zone.appendChild(b);
  }
  addEventListener('error', function (e) { if (e.target && e.target.tagName === 'SCRIPT') secourir(); }, true);
  setTimeout(secourir, 15000);
  addEventListener('load', function () { setTimeout(function () { if (!bloque()) try { sessionStorage.removeItem('jp:secours'); } catch (e) { /* rien */ } }, 3000); });
})();
