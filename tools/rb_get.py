# Rocketbox (MIT) download + per-character texture atlas: body 2048 | head 1024 (top) / opacity 1024 (bottom) -> 3072x2048
import json, os, sys, subprocess, urllib.request, hashlib
from PIL import Image
ROOT='/workspace/webswing3d/assets_src/rb'
PICK={'Business_Female_01':'P','Business_Female_02':'P','Business_Female_03':'P','Female_Adult_01':'A','Female_Adult_04':'A','Female_Adult_11':'A','Female_Adult_13':'A','Sports_Female_02':'P',
      'Business_Male_02':'P','Business_Male_04':'P','Business_Male_06':'P','Delivery_Male_01':'P','Male_Adult_04':'A','Male_Adult_06':'A','Male_Adult_08':'A','Male_Adult_12':'A'}
API='https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master:Assets/Avatars/%s/%s?recursive=1'
RAW='https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/%s/%s/%s'
only=sys.argv[1:]
for name,k in PICK.items():
  if only and name not in only: continue
  grp='Professions' if k=='P' else 'Adults'; d=f'{ROOT}/{name}'; os.makedirs(d+'/Export',exist_ok=True); os.makedirs(d+'/Textures',exist_ok=True)
  if os.path.exists(d+'/atlas_d.png'): print('have',name); continue
  tree=json.load(urllib.request.urlopen(API%(grp,name)))['tree']
  files=[x['path'] for x in tree if x['type']=='blob' and 'facial' not in x['path'] and not x['path'].endswith('.png') and (x['path'].endswith('.fbx') or x['path'].endswith('.tga'))]
  for f in files:
    if not os.path.exists(f'{d}/{f}'): urllib.request.urlretrieve(RAW%(grp,name,f),f'{d}/{f}')
  tx=lambda s:[f for f in files if f.endswith(s)]
  def L(s,mode='RGB'):
    f=tx(s); return Image.open(f'{d}/{f[0]}').convert(mode) if f else None
  for kind in ['color','normal']:
    A=Image.new('RGB',(3072,2048),(128,128,255) if kind=='normal' else (90,90,90))
    b=L('body_'+kind+'.tga'); h=L('head_'+kind+'.tga'); A.paste(b.resize((2048,2048)),(0,0)); A.paste(h.resize((1024,1024),Image.LANCZOS),(2048,0))
    if kind=='color':
      o=L('opacity_color.tga','RGBA')
      if o: A.paste(o.convert('RGB').resize((1024,1024),Image.LANCZOS),(2048,1024)); al=Image.new('L',(3072,2048),255); al.paste(o.split()[3].resize((1024,1024),Image.LANCZOS),(2048,1024)); al.save(d+'/atlas_a.png')
    A.save(d+('/atlas_d.png' if kind=='color' else '/atlas_n.png'))
  # specular -> roughness atlas (spec bright = smooth)
  R=Image.new('L',(3072,2048),180); 
  for s,pos,sz in [('body_specular.tga',(0,0),2048),('head_specular.tga',(2048,0),1024)]:
    im=L(s,'L')
    if im: R.paste(im.resize((sz,sz),Image.LANCZOS).point(lambda v:int(255-v*0.55)),pos)
  R.save(d+'/atlas_r.png')
  fbx=[f for f in files if f.endswith('.fbx')][0]
  subprocess.run(['/tmp/fbx/FBX2glTF','--binary','-o',d+'/raw',f'{d}/{fbx}'],capture_output=True)
  h=hashlib.sha256(open(f'{d}/{fbx}','rb').read()).hexdigest()
  json.dump({'name':name,'group':grp,'fbx':fbx,'sha256_fbx':h,'url':RAW%(grp,name,fbx),'textures':[f for f in files if f.endswith('.tga')]},open(d+'/src.json','w'))
  for f in files:
    if f.endswith('.tga'): os.remove(f'{d}/{f}')
  print('ok',name,h[:12],flush=True)
