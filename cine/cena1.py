from objetos import *
Z=F0; MX,MY,MZ=-2.85,13.55,F0+.76+.0045   # mesa
UX=-2.425
def cenario(aberta=0,cad=None):
    s=novo(); casa=malha_jogo('casa',corta=lambda c:(np.hypot(c[:,0]+1.05,c[:,1]-15.5)<.6)|((np.hypot(c[:,0]-MX,c[:,1]-MY)<.24)&(c[:,2]>MZ+.0005)&(c[:,2]<MZ+.3)))
    base=malha_jogo('cadeira'); base.location=(0,0,-90)
    for x,y,r in (cad or [(UX,12.84,180),(UX,14.28,0),(-3.275,12.94,180),(-3.275,14.16,0)]):
        o=base.copy(); bpy.context.collection.objects.link(o); o.location=(x,y,0); o.rotation_euler=(0,0,math.radians(r))
    # janelas: fundo do jogo e luz do ceu
    for n,c,eixo in (('fr',(-3,2.6-9.5),'v'),('tr',(-2.9,16.5+9.5),'v'),('cz',(-9.5-9.5,13.5),'u')):
        H=2*9.5*math.tan(math.radians(30)); W=3*H*1600/740; me=bpy.data.meshes.new('f'); z0=F0+1.5-H/2; z1=z0+H; x,y=c
        if n=='fr': P=[(x+W/2,y,z0),(x-W/2,y,z0),(x-W/2,y,z1),(x+W/2,y,z1)]
        elif n=='tr': P=[(x-W/2,y,z0),(x+W/2,y,z0),(x+W/2,y,z1),(x-W/2,y,z1)]
        else: P=[(x,y-W/2,z0),(x,y+W/2,z0),(x,y+W/2,z1),(x,y-W/2,z1)]
        me.from_pydata(P,[],[(0,1,2,3)]); u=me.uv_layers.new(); [setattr(u.data[i],'uv',q) for i,q in enumerate([(-1,0),(2,0),(2,1),(-1,1)])]; o=bpy.data.objects.new('fundo_'+n,me); bpy.context.collection.objects.link(o); m=bpy.data.materials.new('f'); m.use_nodes=True; N=m.node_tree.nodes; t=N.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(CA+f'ext_{n}.jpg'); t.extension='MIRROR'; e=N.new('ShaderNodeEmission'); e.inputs[1].default_value={'fr':4.5,'tr':2.2,'cz':2.6}[n]; hs=N.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value=.62; hs.inputs['Hue'].default_value=.485; gm=N.new('ShaderNodeGamma'); gm.inputs[1].default_value=.72; m.node_tree.links.new(t.outputs[0],hs.inputs['Color']); m.node_tree.links.new(hs.outputs[0],gm.inputs[0]); m.node_tree.links.new(gm.outputs[0],e.inputs[0]); m.node_tree.links.new(e.outputs[0],N['Material Output'].inputs[0]); me.materials.append(m); o.visible_shadow=False; o.visible_diffuse=False; o.visible_glossy=True
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.5,.62,.85,1); w.node_tree.nodes['Background'].inputs[1].default_value=.25
    ceu=(.80,.90,1.)
    for p,a,wx,hy,e in(((-6.6,4.7,F0+1.62),(-6.6,9,F0+1),1.86,1.35,70),((-2.9,16.35,F0+1.55),(-2.9,12,F0+.9),2.,1.3,95),((-9.35,13.5,F0+1.63),(-5,13.5,F0+1),1.5,1.03,55)):
        o=luz('AREA',p,a,e,ceu,wx,hy); o.visible_camera=False; o.data.spread=math.radians(150)
    if aberta: o=luz('AREA',(-3,4.6,F0+1.05),(-3,9,F0+.8),60,ceu,1.,2.1); o.visible_camera=False
    d=Vector((.145,.953,-.265)); sol=luz('SUN',(0,0,5),Vector((0,0,5))+d,9.,(1,.74,.48)); sol.data.angle=math.radians(.9)
    # luz rebatida
    o=luz('AREA',(-3.6,12.2,F0+2.62),(-3.6,12.2,0),26,(1,.93,.84),3.4,3.6); o.visible_camera=False
    o=luz('AREA',(-5.2,9.6,F0+.5),(-2.6,13.3,F0+1.2),30,(1,.72,.45),1.8); o.visible_camera=False; o.visible_glossy=False
    porta(aberta); 
    for v in(8.85,11.1,14.2):
        e=porta(0,cor='#f4f1ea'); e.location=(-.6,v-.515,0); e.rotation_euler=(0,0,math.pi/2)
    return s
def mesa(contas_=True):
    contas(); 
    if contas_:
        for t,x,y,r,sd in(('c3.png',-2.62,13.30,14,1),('c2.png',-2.33,13.30,-9,2),('c5.png',-2.53,13.45,-24,3),('c1.png',-2.44,13.33,176+6,4)): papel(t,(x,y,MZ+.0030*(sd-1)+.0004),r+(180 if t!='c1.png' else 0),seed=sd,on=.0011)
    caneca((-2.80,13.27,MZ),rot=2.6)
def sentado(p,y,h,frente=0,incl=10,x=UX):
    p.zera(); p.lug(x,y,h); p.senta(incl=incl,frente=frente); p.pes((.15,-.40),(-.13,-.30)); return p
