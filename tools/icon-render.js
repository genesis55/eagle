const q = new URLSearchParams(location.search), size = +q.get('size') || 32, pad = q.get('bg') ? Math.round(size * 0.08) : 0;
if (pad) document.body.style.background = '#fff';
Object.assign(document.getElementById('i').style, { width: (size - 2 * pad) + 'px', height: (size - 2 * pad) + 'px', margin: pad + 'px' });
