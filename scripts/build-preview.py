"""Inline the Expo web export into one self-contained HTML page for the preview artifact."""
import re, sys, pathlib
dist = pathlib.Path(sys.argv[1]); out = pathlib.Path(sys.argv[2])
html = (dist / 'index.html').read_text()
srcs = re.findall(r'<script src="([^"]+)" defer></script>', html)
html = re.sub(r'<script src="[^"]+" defer></script>', '', html)
html = re.sub(r'<link rel="icon"[^>]*/>', '', html)
html = html.replace('<meta httpEquiv="X-UA-Compatible" content="IE=edge" />', '')
pre = """<script>
// The preview is served from a single file: start the router at "/" and keep storage optional.
try { if (location.pathname !== '/') history.replaceState(null, '', '/'); } catch (e) {}
</script>
<style>
  html, body { background: #0E1116; }
  @media (prefers-color-scheme: light) { html, body { background: #F3F4F6; } }
  #root { max-width: 520px; margin: 0 auto; box-shadow: 0 0 0 1px rgba(127,127,127,.18); }
</style>"""
html = html.replace('</head>', pre + '</head>')
scripts = ''
for s in srcs:
    js = (dist / s.lstrip('/')).read_text()
    js = js.replace('</script', '<\\/script')
    scripts += f'<script>{js}</script>\n'
html = html.replace('</body>', scripts + '</body>')
out.write_text(html)
print(out, round(out.stat().st_size / 1e6, 2), 'MB', len(srcs), 'scripts')
