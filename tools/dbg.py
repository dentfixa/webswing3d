# usage: python3 tools/dbg.py <page?query> <out.jpg> [W H]
import asyncio, sys, base64, time
from playwright.async_api import async_playwright
async def main():
    W=int(sys.argv[3]) if len(sys.argv)>3 else 1400; H=int(sys.argv[4]) if len(sys.argv)>4 else 900
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--webswing-probe'])
        pg=await b.new_page(viewport={'width':W,'height':H}); logs=[]
        pg.on('console',lambda m:logs.append(f'{m.type}: {m.text[:400]}')); pg.on('pageerror',lambda e:logs.append(f'PAGEERROR: {e}'))
        await pg.goto('http://127.0.0.1:27410/'+sys.argv[1],timeout=300000)
        for _ in range(600):
            if await pg.evaluate('!!window.DONE') or any('PAGEERROR' in l for l in logs): break
            await asyncio.sleep(.5)
        if await pg.evaluate('!!window.DONE'):
            d=await pg.evaluate("document.querySelector('canvas').toDataURL('image/jpeg',.9)"); open(sys.argv[2],'wb').write(base64.b64decode(d.split(',')[1])); print('saved')
        print('\n'.join(logs)[:3000]); await b.close()
asyncio.run(main())
