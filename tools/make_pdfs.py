# Regenerate downloads/*.pdf. Serve the repo first:  python3 -m http.server 8123   (then run this from the repo root).
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page()
        for src,out in [('manual.html','Zeetapee-Manual.pdf'),('text-guide.html','Zeetapee-Text-Play-Guide.pdf')]:
            await pg.goto('http://localhost:8123/'+src); await pg.wait_for_timeout(1500)
            await pg.pdf(path='downloads/'+out, format='A4', print_background=True, prefer_css_page_size=True,
              display_header_footer=True, header_template='<span></span>', footer_template='<div style="width:100%;text-align:center;font:8px Georgia;color:#8a7a4a">Zeetapee: The Last Key · <span class="pageNumber"></span>/<span class="totalPages"></span></div>', margin={'top':'16mm','bottom':'16mm','left':'14mm','right':'14mm'})
        await b.close()
asyncio.run(main())
