from cena import *
from PIL import Image,ImageDraw,ImageFont
def fonte(n,t): 
    import glob
    for q in ([f'/home/claude/filme/f_{n}.ttf'] if n else [])+['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']:
        if os.path.exists(q): return ImageFont.truetype(q,t)
def conta(arq,tit,sub,val,venc,cor,selo=None,seed=1):
    W,H=1050,1480; im=Image.new('RGB',(W,H),(250,249,245)); d=ImageDraw.Draw(im); r=np.random.RandomState(seed); B=fonte('BarlowCondensed_700',74); b=fonte('BarlowCondensed_700',46); t=fonte('BarlowCondensed_500',36); A=fonte('Anton_400',96)
    d.rectangle((0,0,W,190),fill=cor); d.text((50,28),tit,font=B,fill='white'); d.text((52,116),sub,font=t,fill='white'); d.text((50,230),'CLIENTE: RAVI   ·   RUA DAS PALMEIRAS',font=t,fill=(60,60,60)); y=300
    for i in range(8): d.rectangle((50,y,W-50,y+56),fill=(238,238,234) if i%2 else (250,249,245)); d.text((66,y+8),['Consumo do mês','Taxa de serviço','Multa por atraso','Juros','Mês anterior','Iluminação da rua','Ajuste','Total'][i],font=t,fill=(70,70,70)); d.text((W-230,y+8),f'R$ {r.randint(8,190)},{r.randint(10,99)}',font=t,fill=(70,70,70)); y+=62
    d.rectangle((50,840,500,1000),outline=cor,width=5); d.text((70,856),'VENCIMENTO',font=t,fill=(90,90,90)); d.text((70,902),venc,font=B,fill=(30,30,30)); d.rectangle((530,840,W-50,1000),outline=cor,width=5); d.text((550,856),'VALOR A PAGAR',font=t,fill=(90,90,90)); d.text((550,902),val,font=B,fill=(30,30,30))
    x=60
    while x<W-70: w=int(r.choice([3,5,8,11])); d.rectangle((x,1230,x+w,1400),fill=(20,20,20)); x+=w+int(r.choice([4,6,9]))
    d.line((40,1160,W-40,1160),fill=(150,150,150),width=3); d.text((50,1170),'Autenticação no verso',font=t,fill=(130,130,130))
    if selo:
        s=Image.new('RGBA',(760,220),(0,0,0,0)); q=ImageDraw.Draw(s); q.rounded_rectangle((8,8,752,212),18,outline=(196,28,28,225),width=12); w=q.textlength(selo,font=A); q.text(((760-w)/2,40),selo,font=A,fill=(196,28,28,225)); s=s.rotate(17,expand=True,resample=Image.BICUBIC); im.paste(s,(150,480),s)
    im.save(CA+arq)
def contas():
    conta('c1.png','SOLMAR ENERGIA','Conta de luz','R$ 287,40','10/12',(196,120,20),'VENCIDA',1); conta('c2.png','ÁGUAS DE SOLMAR','Conta de água','R$ 142,75','15/12',(28,96,150),None,2); conta('c3.png','PREFEITURA DE SOLMAR','Imposto da casa · 2ª via','R$ 618,00','05/12',(40,110,70),'2º AVISO',3); conta('c4.png','FINANCIADORA','Parcela do carro 31 de 48','R$ 734,90','20/12',(90,40,110),None,4); conta('c5.png','MERCADINHO DA ESQUINA','Conta do mês','R$ 209,30','28/12',(150,40,40),None,5)
def papel(tex,p,rot,w=.148,h=.209,on=.004,seed=0,tilt=None):
    nx,ny=14,18; r=np.random.RandomState(seed); a=r.rand(4)*6; VV=[];F=[]
    for j in range(ny+1):
        for i in range(nx+1): u,v=i/nx-.5,j/ny-.5; z=on*(np.sin(u*3+a[0])*.5+np.sin(v*4+a[1]+u*2)*.5+1)+on*2.2*max(0,abs(u+v*.6)-.55)**1.5; VV.append((u*w,v*h,z))
    for j in range(ny):
        for i in range(nx): q=j*(nx+1)+i; F.append((q,q+1,q+nx+2,q+nx+1))
    me=bpy.data.meshes.new('papel'); me.from_pydata(VV,[],F); uv=me.uv_layers.new(); 
    for l in me.loops: v=VV[l.vertex_index]; uv.data[l.index].uv=(v[0]/w+.5,v[1]/h+.5)
    me.polygons.foreach_set('use_smooth',np.ones(len(F),bool)); o=bpy.data.objects.new('papel',me); bpy.context.collection.objects.link(o); m=mat('papel_'+tex,(1,1,1),.75); N=m.node_tree.nodes; t=N.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(CA+tex,check_existing=True); b=N['Principled BSDF']; ge=N.new('ShaderNodeNewGeometry'); mx=N.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.inputs[7].default_value=(.86,.85,.82,1); m.node_tree.links.new(ge.outputs['Backfacing'],mx.inputs[0]); m.node_tree.links.new(t.outputs[0],mx.inputs[6]); m.node_tree.links.new(mx.outputs[2],b.inputs['Base Color'])
    tl=N.new('ShaderNodeBsdfTranslucent'); m.node_tree.links.new(t.outputs[0],tl.inputs[0]); ms=N.new('ShaderNodeMixShader'); ms.inputs[0].default_value=.22; m.node_tree.links.new(b.outputs[0],ms.inputs[1]); m.node_tree.links.new(tl.outputs[0],ms.inputs[2]); m.node_tree.links.new(ms.outputs[0],N['Material Output'].inputs[0]); me.materials.append(m)
    o.location=p; o.rotation_euler=(*(tilt or (0,0)),math.radians(rot)); return o
def torno(n,P,m,seg=40,loc=(0,0,0)):
    VV=[(r*math.sin(2*math.pi*i/seg),r*math.cos(2*math.pi*i/seg),z) for r,z in P for i in range(seg)]; F=[(j*seg+i,j*seg+(i+1)%seg,(j+1)*seg+(i+1)%seg,(j+1)*seg+i) for j in range(len(P)-1) for i in range(seg)]; me=bpy.data.meshes.new(n); me.from_pydata(VV,[],F); me.polygons.foreach_set('use_smooth',np.ones(len(F),bool)); o=bpy.data.objects.new(n,me); bpy.context.collection.objects.link(o); o.location=loc; me.materials.append(m); return o
def caneca(p,cor=(.75,.2,.09),rot=0):
    m=mat('caneca',cor,.18,Coat_Weight=.5); a=torno('caneca',[(.001,.0),(.034,.0),(.038,.004),(.040,.03),(.0405,.092),(.0385,.094),(.0368,.092),(.0365,.03),(.034,.008),(.001,.007)],m,48,p); torno('cafe',[(.0005,.078),(.0368,.078)],mat('cafe',(.018,.008,.004),.06),48,p)
    bpy.ops.mesh.primitive_torus_add(major_radius=.026,minor_radius=.0055,major_segments=36,minor_segments=12,location=(p[0]+.052*math.cos(rot),p[1]+.052*math.sin(rot),p[2]+.048),rotation=(math.pi/2,0,rot)); q=bpy.context.object; q.data.materials.append(m); q.data.polygons.foreach_set('use_smooth',np.ones(len(q.data.polygons),bool)); return a
def chave_perfil(m,p,rot,z=0,s=1):
    P=[]; 
    for a in np.linspace(35,325,22): P.append((-.012+ -.0*0+.0115*math.cos(math.radians(a)),.0115*math.sin(math.radians(a))))
    P=[(x,y) for x,y in P]; P+=[(-.002,-.0042),(.030,-.0042),(.034,-.001),(.031,.0018),(.028,.0042),(.025,.0016),(.022,.0044),(.019,.0014),(.016,.0040),(.012,.0018),(.008,.0042),(-.002,.0042)]; n=len(P); VV=[(x*s,y*s,h) for h in(0,.0021) for x,y in P]; F=[tuple(range(n))[::-1],tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]; me=bpy.data.meshes.new('chave'); me.from_pydata(VV,[],F); o=bpy.data.objects.new('chave',me); bpy.context.collection.objects.link(o); o.location=(p[0],p[1],p[2]+z); o.rotation_euler=(0,0,math.radians(rot)); me.materials.append(m); return o
def molho(p,rot=0,carro=False):
    # chaves na argola; com carro=True tem o controle preto do carro do Ravi
    L=[]; mt=mat('metalchave',(.62,.58,.48),.28,Metallic=1.); mp=mat('prata',(.7,.7,.72),.2,Metallic=1.); bpy.ops.mesh.primitive_torus_add(major_radius=.0125,minor_radius=.0009,major_segments=36,minor_segments=8,location=(p[0],p[1],p[2]+.002),rotation=(.06,0,0)); L.append(bpy.context.object); L[0].data.materials.append(mp)
    c=lambda a,d:(p[0]+d*math.cos(math.radians(a)),p[1]+d*math.sin(math.radians(a)),p[2])
    if carro:
        b=caixa('controle',c(rot,.046),(.062,.034,.013),mat('plasticopreto',(.012,.012,.013),.35),.006,math.radians(rot)); b.location.z+=.0068; L.append(b); 
        for i,x in enumerate((-.012,.004,.018)): q=caixa('bot',(c(rot,.046+x)[0],c(rot,.046+x)[1],p[2]+.0138),(.010,.014,.0014),mat('bot',(.05,.05,.055),.5) if i else mat('botv',(.35,.02,.02),.5),.0006,math.radians(rot)); L.append(q)
        L.append(chave_perfil(mt,c(rot+150,.026),rot+150,.001,1.1))
    else:
        for a,z in((0,.0),(38,.0022),(-31,.0010)): L.append(chave_perfil(mp if a else mt,c(rot+a,.030),rot+a,z))
        q=caixa('tag',c(rot+170,.034),(.036,.020,.003),mat('tag',(.7,.12,.05),.4),.002,math.radians(rot+170)); q.location.z+=.0018; L.append(q)
    e=bpy.data.objects.new('molho',None); bpy.context.collection.objects.link(e); e.location=p; bpy.context.view_layer.update()
    for q in L: q.parent=e; q.matrix_parent_inverse=e.matrix_world.inverted()
    return e
def porta(aberta=0,u=-3,v=5,w=1.03,cor='#2f7f83',lado=-1):
    # folha com almofadas, dobradica em u-lado, macaneta de alavanca dos dois lados
    e=bpy.data.objects.new('porta',None); bpy.context.collection.objects.link(e); m=mat('porta',lin(cor),.42,Coat_Weight=.2); mp=mat('macaneta',(.72,.70,.66),.22,Metallic=1.); L=[caixa('folha',(w/2,0,1.062+F0),(w,.036,2.125),m,.002)]
    for z,h in((.52,.72),(1.52,.92)):
        for s in(1,-1): L.append(caixa('alm',(w/2,s*.0195,z+F0),(w-.30,.010,h),m,.006)); L.append(caixa('alm2',(w/2,s*.025,z+F0),(w-.40,.012,h-.10),m,.009))
    for s in(1,-1):
        L.append(caixa('esp',(w-.07,s*.0205,1.02+F0),(.040,.008,.17),mp,.003)); bpy.ops.mesh.primitive_cylinder_add(radius=.0095,depth=.050,location=(w-.07,s*.040,1.05+F0),rotation=(math.pi/2,0,0),vertices=24); L.append(bpy.context.object); L[-1].data.materials.append(mp); L.append(caixa('alav',(w-.07-.052,s*.062,1.05+F0),(.125,.013,.019),mp,.006,seg=4))
    bpy.context.view_layer.update()
    for q in L: q.parent=e
    e.location=(u-w/2,v,0); e.rotation_euler=(0,0,math.radians(aberta)); return e

def papel_mao(t,c,n,topo,borda=(0,-.085),seed=7,on=.0025):
    # folha presa na pinca: n = do dedo para o polegar; topo = para onde aponta o alto da folha; borda = ponto da folha onde esta a pinca
    n=nz(n); y=nz(np.array(topo,float)-n*(np.array(topo,float)@n)); x=np.cross(y,n); f=papel(t,(0,0,0),0,seed=seed,on=on); M=np.eye(4); M[:3,:3]=np.c_[x,y,n]; M[:3,3]=np.array(c)-x*borda[0]-y*borda[1]-n*.003; f.matrix_world=Matrix(M.tolist()); return f
def cola(o,p,osso):
    # objeto passa a acompanhar o osso, na pose atual
    bpy.context.view_layer.update(); M=o.matrix_world.copy(); o.parent=p.esq; o.parent_type='BONE'; o.parent_bone=osso; bpy.context.view_layer.update(); o.matrix_world=M
