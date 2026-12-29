from cena import *
s=novo(); w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.45,.55,.7,1); w.node_tree.nodes['Background'].inputs[1].default_value=.5
p=Pessoa(sys.argv[1],z=0); caixa('f',(0,3,1.5),(8,.1,6),mat('f',(.25,.27,.3)))
luz('AREA',(-1.4,-1.8,2.5),(0,0,1.65),60,(1,.93,.84),.8); luz('AREA',(1.8,-1,1.8),(0,0,1.6),12,(.8,.9,1),1.5); luz('AREA',(.8,1.6,2.4),(0,0,1.6),45,(1,.95,.9),.6)
camera((-.35,-1.15,1.68),(0,0,1.65),70,(0,-.05,1.68),4)
p.cara(); p.olha((-.35,-1.15,1.68)); p.aplica(); foto('/tmp/cine_r1.jpg',800,740,40)
p.cara(jawOpen=.45,mouthSmile=.6,browInnerUp=.4,cheekSquint=.4,mouthUpperUp=.25,mouthLowerDown=.3); p.olha((-.35,-1.15,1.68)); p.aplica(); foto('/tmp/cine_r2.jpg',800,740,40)
