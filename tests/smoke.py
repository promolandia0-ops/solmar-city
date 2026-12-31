import os,sys,threading,http.server,functools,json,time,pathlib,base64
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parent.parent
results=pathlib.Path(os.environ.get('SOLMAR_TEST_OUTPUT',root/'tests'/'output'))
results.mkdir(parents=True,exist_ok=True)
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
NOGL=os.environ.get('NOGL','1')=='1'
stub="""THREE.PMREMGenerator=class {fromScene(){return {texture:new THREE.Texture(),dispose(){}}} dispose(){} };
THREE.WebGLRenderer = class {
 constructor(o){this.domElement=o.canvas;this.shadowMap={};this.info={render:{calls:0,triangles:0},memory:{geometries:0,textures:0},reset(){}};this.capabilities={getMaxAnisotropy:()=>1,isWebGL2:true};this._size=[800,400];}
 setSize(w,h){this._size=[w,h];this.domElement.width=w;this.domElement.height=h;}
 setPixelRatio(){} getDrawingBufferSize(v){return v.set(...this._size)} getContext(){return {getExtension:()=>null,getParameter:()=>0}} setRenderTarget(){} getRenderTarget(){return null} initTexture(){} compile(){} render(){} };
"""
errors=[]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-renderer-backgrounding','--disable-background-timer-throttling'])
 page=browser.new_page(viewport={'width':800,'height':400},device_scale_factor=1)
 page.on('pageerror',lambda e: (errors.append('PAGE '+str(e)),print('PAGE',e,flush=True)))
 page.on('console',lambda m: (errors.append('CONSOLE '+m.text),print('CONSOLE',m.text[:600],flush=True)) if m.type=='error' else None)
 page.on('requestfailed',lambda r: (errors.append('FAILED '+r.url+' '+str(r.failure)),print('FAILED',r.url,r.failure,flush=True)) if r.url.startswith('http://127.0.0.1') else None)
 page.route('**/js/core.js',lambda route: route.fulfill(body=stub+(root/'js/core.js').read_text(),content_type='application/javascript')) if NOGL else page.route('**/js/core.js',lambda route: route.fulfill(body=(root/'js/core.js').read_text().replace('stencil: false','stencil: false, preserveDrawingBuffer: true'),content_type='application/javascript'))
 if len(sys.argv)>1 and pathlib.Path(sys.argv[1]).name=='convite-retoma.js':
  page.add_init_script("""
    localStorage.setItem('solmar_hero','moreno');
    localStorage.setItem('solmar_hist',JSON.stringify({feito:{m1:1},convite:{fase:'pier',lojaCarro:true,compras:['camPreta','calPreta']}}));
    localStorage.setItem('solmar_visual_moreno',JSON.stringify({camisa:'camPreta',calca:'calPreta'}));
  """)
 # Prevent external font calls from affecting test; assets remain local.
 page.route('https://**/*',lambda route: route.abort())
 try:
  page.goto('http://127.0.0.1:%d/index.html?autoplay=1&time=1'%server.server_port,wait_until='domcontentloaded',timeout=120000)
  page.wait_for_function('window.__ready === true',timeout=180000)
  print('BOOT',page.evaluate("({mods:G.mods.length,errors:G.mods.filter(m=>m._err).map(m=>m.name),player:[G.Player.x,G.Player.y,G.Player.z],stations:G.Metro.st.map(s=>({name:s.name,x:s.x,y:s.y,z:s.z,sup:s.sup})),escalators:G.Escadas.l.map(e=>({x:e.x,y:e.y,z:e.z,dir:e.sobe,len:e.len})),three:THREE.REVISION})"),flush=True)
  if not NOGL: page.screenshot(path=str(results/'boot.png'),timeout=120000)
  if len(sys.argv)>1:
   page.evaluate('(v)=>window.__testGL=v',not NOGL)
   result=page.evaluate(pathlib.Path(sys.argv[1]).read_text())
   for name,data in (result.pop('photos',{}) if isinstance(result,dict) else {}).items():
    (results/f'{name}.png').write_bytes(base64.b64decode(data.split(',',1)[1]))
   if not NOGL and isinstance(result,dict) and result.get('credits'): page.screenshot(path=str(results/'credits.png'),timeout=120000)
   print('STEPS',json.dumps(result,ensure_ascii=False),flush=True)
  print('ERROR_COUNT',len(errors),flush=True)
 except Exception as e:
  print('STACK',str(e),flush=True)
  try: print('STATE',page.evaluate("({ready:window.__ready,load:document.getElementById('ltxt')?.innerText,mods:window.G?.mods?.length})"),flush=True)
  except: pass
  sys.exit(1)
 finally: browser.close()
sys.exit(bool(errors))
