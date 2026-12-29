from cena import *
s=novo(); w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.6,.65,.7,1); w.node_tree.nodes['Background'].inputs[1].default_value=.7
luz('AREA',(-1.0,-1.8,2.2),(0,0,1.62),50,(1,.95,.9),.8)
P=[Pessoa('branco',x=.4,z=0),Pessoa('moreno',x=-.4,z=0)]
SIM=0
for p in P: p.cara(); p.cabeca((p.base[0][0]+1.2,-1.5,1.3),.9); p.mao('Right',(-.29,-.10,.88),(0,-.3,-1),(1,0,-.1),(-.55,.35,1.1)); p.mao('Left',(.29,-.10,.88),(0,-.3,-1),(-1,0,-.1),(.55,.35,1.1)); p.do_repouso(1,30); p.aplica(31); p.aplica(45)
for q in range(1,46): s.frame_set(q)
camera((0,-2.6,1.6),(0,0,1.38),50); foto('/tmp/cine_p1.jpg',1200,740,20)
camera((.9,-1.0,1.55),(.4,0,1.52),50); foto('/tmp/cine_p2.jpg',900,740,20)
