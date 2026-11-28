# usage: python3 tools/vid.py <query> <outdir> <nframes> <fps> W H   — scripted swing sequence, one JPEG per frame
import asyncio, sys, base64, time, os
from playwright.async_api import async_playwright
q,out,N,FPS,W,H=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]),int(sys.argv[6]); EVERY=int(sys.argv[7]) if len(sys.argv)>7 else 1
os.makedirs(out,exist_ok=True)
# per-frame script: hold swing; at t=1.5s tap jump (slingshot+flip, chain re-attach with other hand); again at 3.3s
SCRIPT="""([f,rend])=>{ const FPS=%d; const t=f/FPS; const K=APP.keys, I=APP.input;
  if(f===0){ APP.forceSwing=false; APP.hero.pos.x-=APP.G.AVR/2+2.5; APP.sim(1/60,30); APP.cam.yaw=0; APP.cam.pitch=-.05; window.EV=[]; APP.hero.on&&0; }
  const at=x=>Math.abs(t-x)<0.5/FPS;
  K.KeyW = t<1.6; K.ShiftLeft = t>0.5&&t<1.6;
  if(at(1.45)) I.jump=true;
  APP.forceSwing = (t>1.7&&t<6.2);
  if(at(3.0)||at(4.5)) I.jump=true;
  if(t>6.2&&t<6.3) APP.cam.pitch=.55;
  if(at(6.35)) APP.forceZip=true;
  APP.cam.lastLook=-1e9;
  APP.sim(1/(FPS*2),1); if(rend) APP.step(1/(FPS*2),1,true); else APP.sim(1/(FPS*2),1);
  const h=APP.hero; return [h.mode,h.anim||'',h.speed.toFixed(1),h.pos.y.toFixed(1)].join(' ')+'|'+(rend?APP.grab():''); }"""%(FPS)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--webswing-probe'])
    ctx=await b.new_context(viewport={'width':W,'height':H}); pg=await ctx.new_page()
    await pg.goto(f'http://127.0.0.1:27410/index.html?capture=1&{q}',timeout=300000)
    for _ in range(200):
      if await pg.evaluate('!!(window.APP&&APP.ready)'): break
      await asyncio.sleep(.5)
    t0=time.time()
    for f in range(N):
      rend=(f%EVERY==0); r=await pg.evaluate(SCRIPT,[f,rend]); info,d=r.split('|',1)
      if rend: open(f'{out}/f{f:04d}.jpg','wb').write(base64.b64decode(d.split(',')[1]))
      if f%10==0: print(f,info,round(time.time()-t0,1),flush=True)
    await b.close()
asyncio.run(main())
