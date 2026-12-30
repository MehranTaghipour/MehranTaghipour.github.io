// Steps through the 11 layers of the image feature. The layers were computed beforehand and are plain images.
const sheets = [...document.querySelectorAll('.sheet')];
function pick(k) {
  $('template').value = k; $('templateOut').textContent = k;
  $('aligned').style.setProperty('--k', k - 1);
  $('layer').src = `../images/feature-${k}.png`;
  $('fit').textContent = `Aligned to template ${k}`; $('which').textContent = `Layer ${k}`;
  sheets.forEach((s, i) => s.setAttribute('aria-pressed', i === k - 1));
}
$('template').addEventListener('input', e => pick(+e.target.value));
sheets.forEach((s, i) => s.addEventListener('click', () => pick(i + 1)));
pick(1);
