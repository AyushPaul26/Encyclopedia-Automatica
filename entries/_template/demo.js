// Optional. Runs in a sandboxed iframe with:
//   - a <canvas id="demo" width="720" height="400">
//   - an empty <div id="controls"> for buttons and sliders
// No network, no imports, no storage, no popups. Plain browser JavaScript only.

const canvas = document.getElementById('demo');
const ctx = canvas.getContext('2d');
const controls = document.getElementById('controls');

let t = 0;
function frame() {
  t += 0.02;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#b4441f';
  ctx.beginPath();
  ctx.arc(360 + Math.cos(t) * 200, 200, 20, 0, Math.PI * 2);
  ctx.fill();
  requestAnimationFrame(frame);
}
frame();
