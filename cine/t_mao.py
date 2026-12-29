from objetos import *
s=novo(); w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.6,.65,.7,1); w.node_tree.nodes['Background'].inputs[1].default_value=.7
luz('AREA',(-1.0,-1.8,2.2),(0,-.4,.9),50,(1,.95,.9),.8); contas()
p=Pessoa('moreno',z=0); p.senta(incl=14); p.pes((.15,-.40),(-.13,-.30)); caixa('m',(0,-.87,.74),(1.6,.9,.04),mat('m',(.35,.17,.07)))
p.cara(); p.mao('Left',(.17,-.42,.86),(-.45,-1,.25),(-.65,.05,-.75),(.6,-.05,.6)); c,n=p.pinca('Left')
p.mao('Right',(-.20,-.50,.798),(.25,-1,-.02),(.05,0,-1),(-.55,-.1,.5),dobra=(10,14,10),polegar=(0,6,4)); p.aplica(); o=p.dedos_pts('Right'); print({a:b.round(3).tolist() for a,b in o.items() if a[-1]!='j'})
def papel_mao(t,c,n,topo,borda=(-.0,-.085),seed=7):
    # folha presa na pinca: n = do dedo para o polegar; topo = para onde aponta o alto da folha; borda = ponto da folha onde esta a pinca
    n=nz(n); y=nz(np.array(topo,float)-n*(np.array(topo,float)@n)); x=np.cross(y,n); f=papel(t,(0,0,0),0,seed=seed,on=.0025); M=np.eye(4); M[:3,:3]=np.c_[x,y,n]; M[:3,3]=np.array(c)-x*borda[0]-y*borda[1]-n*.003; f.matrix_world=Matrix(M.tolist()); return f
f=papel_mao('c4.png',c,n,(-.5,-.8,.35),(.055,-.075))
print('n',n.round(2),'c',c.round(3))
camera((.45,-1.35,1.35),(.02,-.5,.86),50); foto('/tmp/cine_m1.jpg',900,740,20)
camera((-.55,-1.1,1.15),(.02,-.5,.86),50); foto('/tmp/cine_m2.jpg',900,740,20)
