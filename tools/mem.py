# iPhone-emulated load test: python3 -u mem.py URL outpng [seconds]
import asyncio,sys,time,subprocess,json
from playwright.async_api import async_playwright
URL=sys.argv[1]; OUT=sys.argv[2]; T=float(sys.argv[3]) if len(sys.argv)>3 else 150
UA='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
EST=r"""(()=>{const A=window.APP;if(!A)return null;const T=A.THREE;let geo=0,ntri=0,calls=0;const gs=new Set(),ts=new Set();
A.scene.traverse(o=>{if(o.geometry&&!gs.has(o.geometry)){gs.add(o.geometry);const g=o.geometry;const sz=a=>a.isInterleavedBufferAttribute?a.data.array.byteLength:a.count*a.itemSize*a.array.BYTES_PER_ELEMENT;for(const k in g.attributes){geo+=sz(g.attributes[k]);}if(g.userData.ca)geo+=sz(g.userData.ca[1]);if(g.index)geo+=sz(g.index);}
 if(o.isInstancedMesh){geo+=o.instanceMatrix.array.byteLength;if(o.instanceColor)geo+=o.instanceColor.array.byteLength;}
 const ms=Array.isArray(o.material)?o.material:(o.material?[o.material]:[]);for(const m of ms){for(const k in m){const v=m[k];if(v&&v.isTexture)ts.add(v);}if(m.uniforms)for(const k in m.uniforms){const v=m.uniforms[k].value;if(v&&v.isTexture)ts.add(v);}}});
if(A.scene.environment)ts.add(A.scene.environment);
let tex=0,texIOS=0;for(const t of ts){const im=t.image;if(!im)continue;const w=im.width||0,h=im.height||0;if(t.isCompressedTexture){const bp=[36196,37492,33776,35917].includes(t.format)?.5:1;tex+=w*h*bp*1.33;texIOS+=w*h*.5*1.33;continue;}texIOS+=w*h*4*1.33*(t.type===T.HalfFloatType?2:1);const bpp=t.type===T.HalfFloatType?(t.format===T.RedFormat?2:8):(t.type===T.FloatType?(t.format===T.RedFormat?4:16):4);tex+=w*h*bpp*(t.generateMipmaps!==false&&t.minFilter!==T.LinearFilter&&t.minFilter!==T.NearestFilter?1.33:1);}
const info=A.renderer.info;const pm=performance.memory;
return {geoMB:+(geo/1048576).toFixed(1),texMB_est:+(tex/1048576).toFixed(1),texMB_iOS_ETC1:+(texIOS/1048576).toFixed(1),ntex:ts.size,ngeo:gs.size,gpuTextures:info.memory.textures,gpuGeoms:info.memory.geometries,calls:info.render.calls,tris:info.render.triangles,
 jsHeapMB:pm?+(pm.usedJSHeapSize/1048576).toFixed(1):null,canvas:[A.renderer.domElement.width,A.renderer.domElement.height],lite:A.LITE??null,tiles:A.tileModels??null}})()"""
def rss():
    out=subprocess.run(['ps','-eo','pid,ppid,rss,args'],capture_output=True,text=True).stdout.splitlines()[1:]
    P={}
    for l in out:
        p=l.split(None,3)
        if len(p)<4: continue
        P[int(p[0])]=(int(p[1]),int(p[2]),p[3])
    root=[pid for pid,(pp,r,a) in P.items() if '--webswing-mem-probe' in a]
    if not root: return 0,0,0
    keep=set(root); ch=True
    while ch:
        ch=False
        for pid,(pp,r,a) in P.items():
            if pp in keep and pid not in keep: keep.add(pid); ch=True
    tot=gpu=rend=0
    for pid in keep:
        pp,r,a=P[pid]; tot+=r
        if '--type=gpu' in a: gpu+=r
        if '--type=renderer' in a: rend+=r
    return tot/1024,gpu/1024,rend/1024
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-precise-memory-info','--js-flags=--max-old-space-size=1024','--webswing-mem-probe'])
        ctx=await b.new_context(viewport={'width':390,'height':844},device_scale_factor=3,is_mobile=True,has_touch=True,user_agent=UA)
        pg=await ctx.new_page(); cdp=await ctx.new_cdp_session(pg); await cdp.send('Network.enable')
        net={'bytes':0,'n':0,'by':{}}; urls={}
        def onresp(e): urls[e['requestId']]=e['response']['url']
        def fin(e):
            net['bytes']+=e['encodedDataLength']; net['n']+=1
            u=urls.get(e['requestId'],'?'); host=u.split('/')[2] if '//' in u else u
            k='plateau' if 'plateau' in host else ('cdn' if 'jsdelivr' in host or 'unpkg' in host else ('gsi' if 'gsi' in host else 'site'))
            net['by'][k]=net['by'].get(k,0)+e['encodedDataLength']
        cdp.on('Network.responseReceived',onresp); cdp.on('Network.loadingFinished',fin)
        logs=[]; pg.on('console',lambda m:logs.append(m.text[:200]+(' @'+m.location.get('url','') if 'Failed' in m.text else ''))); pg.on('pageerror',lambda e:logs.append('PAGEERROR '+str(e)[:200]))
        crashed=[False]; pg.on('crash',lambda *a:crashed.__setitem__(0,True))
        TL=[]; t0=time.time(); peak=(0,0,0); ready=None; firstNet=None
        try: await pg.goto(URL,timeout=120000,wait_until='commit')
        except Exception as e: print('goto',e)
        while time.time()-t0<T and not crashed[0]:
            r=rss(); peak=tuple(max(a,b) for a,b in zip(peak,r)); TL.append((round(time.time()-t0),round(r[2]),round(r[1])))
            try:
                if ready is None and await pg.evaluate("!document.getElementById('loading')"): ready=time.time()-t0; firstNet=net['bytes']
            except Exception: pass
            await asyncio.sleep(.5)
        est=None
        if not crashed[0]:
            try: est=await pg.evaluate(EST); await pg.screenshot(path=OUT)
            except Exception as e: print('est err',e)
        res={'url':URL,'crashed':crashed[0],'ready_s':None if ready is None else round(ready,1),'download_at_ready_MB':None if firstNet is None else round(firstNet/1048576,2),'download_total_MB':round(net['bytes']/1048576,2),'by_MB':{k:round(v/1048576,2) for k,v in net['by'].items()},'requests':net['n'],'peak_rss_MB':{'all':round(peak[0]),'gpu':round(peak[1]),'renderer':round(peak[2])},'end_rss_MB':dict(zip(['all','gpu','renderer'],[round(x) for x in rss()])),'timeline':TL[::4],'scene':est}
        print(json.dumps(res,ensure_ascii=False,indent=1)); print('\n'.join(l for l in logs if 'GPU stall' not in l)[-1500:])
        await b.close()
asyncio.run(main())
