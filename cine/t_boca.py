from cena import *
s=novo(); w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.6,.65,.7,1); w.node_tree.nodes['Background'].inputs[1].default_value=.6
p=Pessoa('branco',z=0); luz('AREA',(-1.0,-1.8,1.9),(0,0,1.62),40,(1,.95,.9),.8)
camera((-.12,-.5,1.62),(0,0,1.62),70); p.cara(jawOpen=.5,mouthSmile=.5,mouthUpperUp=.4,mouthLowerDown=.4); p.aplica(); foto('/tmp/cine_b1.jpg',800,600,24)
p.senta(); p.pes((.13,-.42),(-.13,-.42)); p.mao('Left',(.18,-.42,.80),(-.3,-1,-.05),(0,0,-1),(.5,-.1,.5)); p.mao('Right',(-.18,-.42,.80),(.3,-1,-.05),(0,0,-1),(-.5,-.1,.5),dobra=(35,45,30),polegar=(10,20,20)); p.aplica(); p.cara(); caixa('m',(0,-.65,.74),(1.2,.7,.04),mat('m',(.4,.25,.12)))
camera((-.9,-2.0,1.5),(0,-.2,.8),40); foto('/tmp/cine_b2.jpg',800,600,24)
camera((.5,-1.05,1.25),(.0,-.5,.8),45); foto('/tmp/cine_b3.jpg',800,600,24)
