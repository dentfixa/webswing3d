# usage: python3 tools/shot.py <query> <script.json>   script: list of [js, outfile|null]
import asyncio, sys, base64, time, json
from playwright.async_api import async_playwright
q=sys.argv[1]; steps=json.loads(open(sys.argv[2]).read(),strict=False); W=int(sys.argv[3]) if len(sys.argv)>3 else 1280; H=int(sys.argv[4]) if len(sys.argv)>4 else 720
mobile='mobile' in sys.argv
UA='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--webswing-probe'])
        if mobile: ctx=await b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True,user_agent=UA)
        else: ctx=await b.new_context(viewport={'width':W,'height':H})
        pg=await ctx.new_page(); logs=[]
        pg.on('console',lambda m:logs.append(f'{m.type}: {m.text[:600]}')); pg.on('pageerror',lambda e:logs.append(f'PAGEERROR: {e}'))
        t0=time.time(); await pg.goto(f'http://127.0.0.1:27410/index.html?capture=1&{q}',timeout=300000)
        for _ in range(400):
            if any('PAGEERROR' in l or 'error' in l[:6] for l in logs): break
            try:
                if await pg.evaluate('!!(window.APP&&APP.ready)'): break
            except Exception: pass
            await asyncio.sleep(.5)
        ok=await pg.evaluate('!!(window.APP&&APP.ready)')
        print('ready',ok,round(time.time()-t0,1),'s', await pg.evaluate('JSON.stringify(window.APP&&APP.OUT)') if ok else '')
        if ok:
          for js,out in steps:
            t=time.time()
            try: r=await pg.evaluate(js)
            except Exception as e: print('ERR',js[:80],e); continue
            if r is not None: print('->',str(r)[:800])
            if out:
                d=await pg.evaluate('APP.grab()'); open(out,'wb').write(base64.b64decode(d.split(',')[1])); print(out,round(time.time()-t,1),'s')
        print('\n'.join(l for l in logs if 'GPU stall' not in l and 'Automatic fallback' not in l)[:4000])
        await b.close()
asyncio.run(main())
